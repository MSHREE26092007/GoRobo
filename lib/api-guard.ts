import { NextRequest, NextResponse } from "next/server"
import { rejectDisallowedOrigin, getCorsHeaders } from "@/lib/cors"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"

export interface RateLimitPolicy {
  prefix: string
  maxRequests: number
  windowMs: number
}

interface RateLimitOutcome {
  allowed: boolean
  remaining: number
  resetAt: number
}

/**
 * Uses Upstash Redis REST sliding/fixed window when configured via env,
 * automatically falling back to the in-memory limiter when absent or unreachable.
 */
export async function checkDistributedRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<RateLimitOutcome> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN

  if (redisUrl && redisToken) {
    try {
      const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000))
      const bucket = Math.floor(Date.now() / windowMs)
      const redisKey = `rl:${key}:${bucket}`
      const res = await fetch(`${redisUrl.replace(/\/+$/, "")}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${redisToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", redisKey],
          ["EXPIRE", redisKey, windowSeconds, "NX"],
        ]),
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      })
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>
        const count = Number(data?.[0]?.result ?? 1)
        const resetAt = (bucket + 1) * windowMs
        return {
          allowed: count <= maxRequests,
          remaining: Math.max(0, maxRequests - count),
          resetAt,
        }
      }
    } catch {
      // Fall through cleanly to local in-memory limiter
    }
  }

  const rl = checkRateLimit(key, maxRequests, windowMs)
  return {
    allowed: rl.success,
    remaining: rl.remaining,
    resetAt: Date.now() + windowMs,
  }
}

/**
 * Combined CORS origin enforcement + rate limit check for `/api/*` handlers.
 * Returns null if allowed, or an error NextResponse (403 CORS / 429 Too Many Requests).
 */
export async function guardApiRequest(
  req: NextRequest | Request,
  policy: RateLimitPolicy,
  identifier?: string
): Promise<NextResponse | null> {
  const corsError = rejectDisallowedOrigin(req)
  if (corsError) return corsError

  const nextReq =
    req instanceof NextRequest ? req : new NextRequest(req.url, { headers: req.headers })
  const ip = getClientIp(nextReq)
  const key = identifier ? `${policy.prefix}:${identifier}:${ip}` : `${policy.prefix}:${ip}`
  const outcome = await checkDistributedRateLimit(key, policy.maxRequests, policy.windowMs)

  if (!outcome.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((outcome.resetAt - Date.now()) / 1000))
    const headers = {
      ...getCorsHeaders(req),
      "Retry-After": String(retryAfterSec),
      "X-RateLimit-Limit": String(policy.maxRequests),
      "X-RateLimit-Remaining": "0",
      "X-RateLimit-Reset": String(Math.ceil(outcome.resetAt / 1000)),
      "X-Content-Type-Options": "nosniff",
    }
    return NextResponse.json(
      {
        error: "Too many requests. Please slow down and try again shortly.",
        retryAfterSeconds: retryAfterSec,
      },
      { status: 429, headers }
    )
  }

  return null
}
