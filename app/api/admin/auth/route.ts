import { NextRequest } from "next/server"
import crypto from "crypto"
import { safeTimingCompare, verifyAdminToken } from "@/lib/security"
import { getClientIp } from "@/lib/rate-limit"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { z } from "zod"
import { formatZodError } from "@/lib/validation"

/**
 * Go-RoBo Internal Admin Authentication Gateway
 * POST /api/admin/auth
 *
 * Enforces server-only ADMIN_SECRET_KEY / ADMIN_TOKEN_SECRET with brute-force lockouts,
 * CORS restriction, Zod validation, and httpOnly/secure/sameSite="lax" session cookies.
 */
const COOKIE_NAME = "gorobo_admin_session"

const EPHEMERAL_ADMIN_TOKEN_SECRET = crypto.randomBytes(32).toString("hex")

function getAdminSecret(): string {
  return process.env.ADMIN_SECRET_KEY || process.env.ADMIN_PASSWORD || ""
}

function getTokenSecret(): string {
  return (
    process.env.ADMIN_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    (process.env.NODE_ENV === "production" ? "" : EPHEMERAL_ADMIN_TOKEN_SECRET)
  )
}

interface RateLimitEntry {
  attempts: number
  lockedUntil: number
}
const rateLimits = new Map<string, RateLimitEntry>()

const adminAuthBodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("verify"),
  }),
  z.object({
    action: z.literal("logout"),
  }),
  z.object({
    action: z.literal("login"),
    password: z.string().trim().min(4).max(256),
  }),
])

function generateSessionToken(): string {
  const tokenSecret = getTokenSecret()
  if (!tokenSecret) {
    throw new Error("ADMIN_TOKEN_SECRET or SUPABASE_SERVICE_ROLE_KEY is required")
  }
  const timestamp = Date.now().toString()
  const payload = `gorobo-admin-${timestamp}`
  const hmac = crypto.createHmac("sha256", tokenSecret).update(payload).digest("hex")
  return `${timestamp}.${hmac}`
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "POST, OPTIONS")
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-auth",
    maxRequests: 25,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const ip = getClientIp(req)
    const now = Date.now()

    const rawBody = await req.json().catch(() => null)
    const parsed = adminAuthBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const body = parsed.data

    // 1. VERIFY EXISTING SESSION
    if (body.action === "verify") {
      const cookieToken = req.cookies.get(COOKIE_NAME)?.value
      const authHeader = req.headers.get("authorization")?.replace("Bearer ", "").trim()
      const token = cookieToken || authHeader

      if (token && verifyAdminToken(token)) {
        return jsonWithCors(
          req,
          { success: true, authenticated: true },
          { headers: { "Cache-Control": "no-store, max-age=0" } }
        )
      }
      return jsonWithCors(
        req,
        { success: false, authenticated: false },
        { status: 401, headers: { "Cache-Control": "no-store, max-age=0" } }
      )
    }

    // 2. LOGOUT
    if (body.action === "logout") {
      const res = jsonWithCors(req, { success: true, message: "Logged out safely" })
      res.cookies.set(COOKIE_NAME, "", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      })
      return res
    }

    // 3. LOGIN & PASSWORD CHECK
    const adminSecret = getAdminSecret()
    if (!adminSecret) {
      return jsonWithCors(
        req,
        { success: false, error: "Admin authentication is not configured on the server." },
        { status: 503 }
      )
    }

    const rl = rateLimits.get(ip)
    if (rl && rl.lockedUntil > now) {
      const remainingMinutes = Math.ceil((rl.lockedUntil - now) / 60000)
      return jsonWithCors(
        req,
        {
          success: false,
          error: `Too many failed authorization attempts. Please wait ${remainingMinutes} minute(s).`,
        },
        { status: 429 }
      )
    }

    const isMatch = safeTimingCompare(body.password, adminSecret)
    if (!isMatch) {
      const entry = rl || { attempts: 0, lockedUntil: 0 }
      entry.attempts += 1
      if (entry.attempts >= 5) {
        entry.lockedUntil = now + 15 * 60 * 1000
      }
      rateLimits.set(ip, entry)

      return jsonWithCors(
        req,
        {
          success: false,
          error: "Invalid operator secret key or password.",
        },
        { status: 401 }
      )
    }

    rateLimits.delete(ip)
    const token = generateSessionToken()

    const res = jsonWithCors(
      req,
      {
        success: true,
        authenticated: true,
        message: "Operator authorization confirmed.",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    )

    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    })

    return res
  } catch {
    return jsonWithCors(
      req,
      { success: false, error: "Authentication service error" },
      { status: 500 }
    )
  }
}
