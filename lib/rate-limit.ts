import { NextRequest } from "next/server"

/**
 * Go RoBo Adaptive In-Memory Rate Limiting Engine
 *
 * Implements sliding-window rate limiting per IP or identifier.
 * Features automatic garbage collection to prevent memory leaks,
 * and standard HTTP 429 response formatting.
 */

interface RateLimitRecord {
  timestamps: number[]
  lockedUntil?: number
}

const rateLimitStore = new Map<string, RateLimitRecord>()

// Periodically purge stale records every 5 minutes
const GC_INTERVAL_MS = 5 * 60 * 1000
let lastGc = Date.now()

function runGarbageCollection() {
  const now = Date.now()
  if (now - lastGc < GC_INTERVAL_MS) return
  lastGc = now

  for (const [key, record] of rateLimitStore.entries()) {
    // Keep only timestamps from the last 15 minutes
    record.timestamps = record.timestamps.filter((ts) => now - ts < 15 * 60 * 1000)
    if (record.timestamps.length === 0 && (!record.lockedUntil || record.lockedUntil < now)) {
      rateLimitStore.delete(key)
    }
  }
}

export interface RateLimitResult {
  success: boolean
  remaining: number
  resetSeconds: number
  error?: string
}

/**
 * Checks and records an action against a rate limit window.
 *
 * @param key Unique key (e.g. `otp:ip:192.168.1.1` or `email:ip:...`)
 * @param maxRequests Maximum requests allowed within windowMs
 * @param windowMs Window duration in milliseconds (e.g. 60000 for 1 minute)
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  runGarbageCollection()
  const now = Date.now()

  let record = rateLimitStore.get(key)
  if (!record) {
    record = { timestamps: [] }
    rateLimitStore.set(key, record)
  }

  // Check if temporarily locked
  if (record.lockedUntil && record.lockedUntil > now) {
    const remainingLockSec = Math.ceil((record.lockedUntil - now) / 1000)
    return {
      success: false,
      remaining: 0,
      resetSeconds: remainingLockSec,
      error: `Too many requests. Please wait ${remainingLockSec} second(s) before trying again.`,
    }
  }

  // Prune timestamps older than windowMs
  record.timestamps = record.timestamps.filter((ts) => now - ts < windowMs)

  if (record.timestamps.length >= maxRequests) {
    const oldest = record.timestamps[0]
    const resetSeconds = Math.ceil((oldest + windowMs - now) / 1000)
    return {
      success: false,
      remaining: 0,
      resetSeconds: Math.max(1, resetSeconds),
      error: `Rate limit exceeded. Maximum ${maxRequests} requests per ${Math.round(
        windowMs / 1000
      )}s. Please try again in ${resetSeconds}s.`,
    }
  }

  record.timestamps.push(now)
  return {
    success: true,
    remaining: maxRequests - record.timestamps.length,
    resetSeconds: Math.ceil(windowMs / 1000),
  }
}

/**
 * Extracts client IP from NextRequest with fallback checks.
 */
export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for")
  if (forwarded) {
    return forwarded.split(",")[0].trim()
  }
  return req.headers.get("x-real-ip") || "127.0.0.1"
}

