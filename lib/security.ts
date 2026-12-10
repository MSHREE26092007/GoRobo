import crypto from "crypto"
import { canonicalizePhoneIdentity, phonesMatchCanonically } from "./orders-local"
import { NextRequest } from "next/server"

/**
 * Go RoBo Comprehensive Security Core
 *
 * Implements defensive security primitives:
 * - Timing-safe string & token comparison (resilient against length mismatch exceptions)
 * - Centralized admin authorization & cloaking verification
 * - Maker user session signing & verification
 * - Strict SSRF defense & outbound URL allowlisting
 * - Open redirect sanitization
 * - PII masking (phones, emails, customer names)
 */

// Lazy/per-process ephemeral secret fallback prevents hardcoded secret leaks in source
// while keeping build-time static analysis and local Vitest runs functional.
// In production, ADMIN_SECRET_KEY / ADMIN_TOKEN_SECRET / USER_SESSION_SECRET MUST be configured.
const EPHEMERAL_RUNTIME_SECRET = crypto.randomBytes(32).toString("hex")

const ADMIN_SECRET =
  process.env.ADMIN_SECRET_KEY ||
  process.env.ADMIN_PASSWORD ||
  ""

export function getAdminTokenSigningSecret(): string {
  return (
    process.env.ADMIN_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    (process.env.NODE_ENV === "production" ? "" : EPHEMERAL_RUNTIME_SECRET)
  )
}

const USER_SESSION_SECRET =
  process.env.USER_SESSION_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  (process.env.NODE_ENV === "production" ? "" : EPHEMERAL_RUNTIME_SECRET)

/**
 * Issues a signed HMAC-SHA256 administrator session token using the shared signing key.
 */
export function createAdminSessionToken(): string {
  const tokenSecret = getAdminTokenSigningSecret()
  if (!tokenSecret) {
    throw new Error("ADMIN_TOKEN_SECRET or SUPABASE_SERVICE_ROLE_KEY is required")
  }
  const timestamp = Date.now().toString()
  const payload = `gorobo-admin-${timestamp}`
  const hmac = crypto.createHmac("sha256", tokenSecret).update(payload).digest("hex")
  return `${timestamp}.${hmac}`
}

/**
 * Timing-safe string comparison that NEVER throws exceptions
 * on length mismatch. Protects against timing attacks.
 */
export function safeTimingCompare(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false
  const bufA = Buffer.from(a, "utf-8")
  const bufB = Buffer.from(b, "utf-8")
  if (bufA.length !== bufB.length) {
    // Perform dummy comparison to keep constant-time characteristic
    crypto.timingSafeEqual(bufA, bufA)
    return false
  }
  return crypto.timingSafeEqual(bufA, bufB)
}

/**
 * Verifies signed admin session token.
 * Token format: <timestamp>.<hmac-sha256>
 */
export function verifyAdminToken(token?: string | null): boolean {
  const tokenSecret = getAdminTokenSigningSecret()
  if (!tokenSecret || !token || typeof token !== "string") return false
  const parts = token.split(".")
  if (parts.length !== 2) return false
  const [timestamp, signature] = parts
  const age = Date.now() - parseInt(timestamp, 10)
  // Token valid for 7 days
  if (isNaN(age) || age < 0 || age > 7 * 24 * 60 * 60 * 1000) return false

  const expectedPayload = `gorobo-admin-${timestamp}`
  const expectedHmac = crypto.createHmac("sha256", tokenSecret).update(expectedPayload).digest("hex")

  return safeTimingCompare(signature, expectedHmac)
}

/**
 * Verifies whether an incoming HTTP request has admin authorization.
 * Checks:
 * 1. gorobo_admin_session HttpOnly cookie
 * 2. Authorization: Bearer <token>
 * 3. x-admin-key / x-owner-key header
 */
export function verifyAdminRequest(req: NextRequest): boolean {
  // 1. HttpOnly signed admin cookie token
  const cookieToken = req.cookies.get("gorobo_admin_session")?.value
  if (cookieToken && verifyAdminToken(cookieToken)) return true

  // 2. Authorization Bearer header
  const authHeader = req.headers.get("authorization")
  if (authHeader?.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim()
    if (verifyAdminToken(bearer) || (ADMIN_SECRET && safeTimingCompare(bearer, ADMIN_SECRET))) {
      return true
    }
  }

  // 3. Explicit custom admin key header (never query string — prevents URL/Referrer/log leaks)
  const headerKey = req.headers.get("x-admin-key") || req.headers.get("x-owner-key")
  if (headerKey && ADMIN_SECRET && safeTimingCompare(headerKey.trim(), ADMIN_SECRET)) {
    return true
  }

  return false
}

/**
 * Creates signed session token for phone-verified makers.
 */
export function createUserSessionToken(phone: string, userId?: string): string {
  if (!USER_SESSION_SECRET) {
    throw new Error("USER_SESSION_SECRET is not configured")
  }
  const timestamp = Date.now().toString()
  const payload = `usr:${phone}:${userId || ""}:${timestamp}`
  const hmac = crypto.createHmac("sha256", USER_SESSION_SECRET).update(payload).digest("hex")
  return `${timestamp}.${Buffer.from(payload).toString("base64url")}.${hmac}`
}

export interface VerifiedUserSessionPayload {
  phone: string
  userId: string
  issuedAt: number
  email?: string
  name?: string
  provider?: "phone_otp" | "google"
}

/**
 * Creates signed session token for Google OAuth verified customers.
 */
export function createOAuthUserSessionToken(input: {
  userId: string
  email: string
  name?: string
  provider?: "google"
}): string {
  if (!USER_SESSION_SECRET) {
    throw new Error("USER_SESSION_SECRET is not configured")
  }
  const timestamp = Date.now().toString()
  const payloadObj = {
    uid: input.userId,
    email: input.email.toLowerCase(),
    name: (input.name || "").slice(0, 120),
    provider: input.provider || "google",
    ts: timestamp,
  }
  const payload = `gusr:${JSON.stringify(payloadObj)}`
  const hmac = crypto.createHmac("sha256", USER_SESSION_SECRET).update(payload).digest("hex")
  return `${timestamp}.${Buffer.from(payload).toString("base64url")}.${hmac}`
}

/**
 * Creates a short-lived HMAC-signed token (e.g. PKCE OAuth state cookie).
 */
export function createSignedEphemeralToken(data: Record<string, unknown>): string {
  if (!USER_SESSION_SECRET) {
    throw new Error("USER_SESSION_SECRET is not configured")
  }
  const timestamp = Date.now().toString()
  const payload = `eph:${timestamp}:${JSON.stringify(data)}`
  const hmac = crypto.createHmac("sha256", USER_SESSION_SECRET).update(payload).digest("hex")
  return `${timestamp}.${Buffer.from(payload).toString("base64url")}.${hmac}`
}

/**
 * Verifies a short-lived HMAC-signed token and checks maxAgeMs expiration.
 */
export function parseSignedEphemeralToken<T = Record<string, unknown>>(
  token?: string | null,
  maxAgeMs = 10 * 60 * 1000
): T | null {
  if (!token || typeof token !== "string" || !USER_SESSION_SECRET) return null
  const parts = token.split(".")
  if (parts.length !== 3) return null
  const [timestamp, b64Payload, signature] = parts
  const issuedAt = parseInt(timestamp, 10)
  const age = Date.now() - issuedAt
  if (isNaN(age) || age < 0 || age > maxAgeMs) return null

  let payload = ""
  try {
    payload = Buffer.from(b64Payload, "base64url").toString("utf-8")
  } catch {
    return null
  }

  const expectedHmac = crypto.createHmac("sha256", USER_SESSION_SECRET).update(payload).digest("hex")
  if (!safeTimingCompare(signature, expectedHmac)) return null

  const prefix = `eph:${timestamp}:`
  if (!payload.startsWith(prefix)) return null
  try {
    return JSON.parse(payload.slice(prefix.length)) as T
  } catch {
    return null
  }
}

/**
 * Parses and cryptographically verifies a phone-verified or OAuth maker session token.
 */
export function parseVerifiedUserSessionToken(token?: string | null): VerifiedUserSessionPayload | null {
  if (!token || typeof token !== "string" || !USER_SESSION_SECRET) return null
  const parts = token.split(".")
  if (parts.length !== 3) return null
  const [timestamp, b64Payload, signature] = parts
  const issuedAt = parseInt(timestamp, 10)
  const age = Date.now() - issuedAt
  // User session valid for 30 days
  if (isNaN(age) || age < 0 || age > 30 * 24 * 60 * 60 * 1000) return null

  let payload = ""
  try {
    payload = Buffer.from(b64Payload, "base64url").toString("utf-8")
  } catch {
    return null
  }

  const expectedHmac = crypto.createHmac("sha256", USER_SESSION_SECRET).update(payload).digest("hex")
  if (!safeTimingCompare(signature, expectedHmac)) return null

  if (payload.startsWith("gusr:")) {
    try {
      const parsed = JSON.parse(payload.slice(5)) as {
        uid?: string
        email?: string
        name?: string
        provider?: "google"
        ts?: string
      }
      if (!parsed.uid || !parsed.email || parsed.ts !== timestamp) return null
      return {
        phone: "",
        userId: parsed.uid,
        email: parsed.email,
        name: parsed.name || undefined,
        provider: parsed.provider || "google",
        issuedAt,
      }
    } catch {
      return null
    }
  }

  if (!payload.startsWith("usr:")) return null
  const segments = payload.split(":")
  const phone = segments[1] || ""
  const userId = segments[2] || ""
  const signedTsRaw = segments[3] || ""
  if (!phone || !signedTsRaw || signedTsRaw !== timestamp) return null

  return { phone, userId, issuedAt, provider: "phone_otp" }
}

export { canonicalizePhoneIdentity, phonesMatchCanonically } from "./orders-local"

/**
 * Verifies signed session token for phone-verified makers.
 */
export function verifyUserSessionToken(token?: string | null, expectedPhone?: string): boolean {
  const parsed = parseVerifiedUserSessionToken(token)
  if (!parsed) return false

  if (expectedPhone && !phonesMatchCanonically(parsed.phone, expectedPhone)) {
    return false
  }

  return true
}

/**
 * SSRF Prevention: Validates destination URLs against private IP ranges,
 * cloud metadata endpoints, loopback, and local network schemes.
 */
const PRIVATE_IP_PATTERNS = [
  /^localhost$/i,
  /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/, // 127.0.0.0/8
  /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,  // 10.0.0.0/8
  /^192\.168\.\d{1,3}\.\d{1,3}$/,     // 192.168.0.0/16
  /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/, // 172.16.0.0/12
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}$/, // 100.64.0.0/10 (CGNAT)
  /^169\.254\.\d{1,3}\.\d{1,3}$/,    // Link-local / Cloud metadata (AWS/GCP/Azure)
  /^0\.0\.0\.0$/,
  /^\[::\]$/,
  /^\[::1\]$/,
  /^\[::ffff:/i,
  /^\[f[cd][0-9a-f]{2}:/i,            // IPv6 Unique Local
  /^\[fe[89ab][0-9a-f]:/i,           // IPv6 Link-local
]

function isPublicIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n))
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false
  }
  const [a, b, c] = parts
  if (a === 0 || a === 10 || a === 127) return false
  if (a === 169 && b === 254) return false
  if (a === 172 && b >= 16 && b <= 31) return false
  if (a === 192 && b === 168) return false
  if (a === 100 && b >= 64 && b <= 127) return false
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false
  if (a === 198 && (b === 18 || b === 19)) return false
  if (a === 198 && b === 51 && c === 100) return false
  if (a === 203 && b === 0 && c === 113) return false
  if (a >= 224) return false
  return true
}

export function isPublicIpAddress(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0]
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(clean)) {
    return isPublicIpv4(clean)
  }
  if (clean === "::" || clean === "::1") return false
  const mappedV4 = clean.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/)
  if (mappedV4) return isPublicIpv4(mappedV4[1])
  const mappedHex = clean.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16)
    const lo = parseInt(mappedHex[2], 16)
    const dotted = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`
    return isPublicIpv4(dotted)
  }
  if (/^(?:fc|fd)[0-9a-f]{0,2}:/i.test(clean)) return false
  if (/^fe[89ab][0-9a-f]?:/i.test(clean)) return false
  if (/^ff[0-9a-f]{2}:/i.test(clean)) return false
  if (/^fec0:/i.test(clean)) return false
  if (/^2001:0?db8:/i.test(clean)) return false
  return clean.includes(":")
}

const ALLOWED_COURIER_HOSTS = [
  /(?:^|\.)porter\.in$/i,
  /(?:^|\.)prtr\.in$/i,
  /(?:^|\.)rapido\.bike$/i,
  /(?:^|\.)rapido\.link$/i,
  /(?:^|\.)rpd\.link$/i,
  /(?:^|\.)dunzo\.com$/i,
  /(?:^|\.)dnzo\.in$/i,
  /(?:^|\.)bluedart\.com$/i,
  /(?:^|\.)dtdc\.in$/i,
  /(?:^|\.)delhivery\.com$/i,
  /(?:^|\.)indiapost\.gov\.in$/i,
]

export function isSafeOutboundUrl(
  rawUrl: string,
  options?: { allowOnlyCouriers?: boolean; requireHttps?: boolean }
): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false
  const trimmed = rawUrl.trim()

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return false
  }

  // Only allow http and https protocols (or strict https when required)
  if (options?.requireHttps) {
    if (parsed.protocol !== "https:") return false
  } else if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return false
  }

  const hostname = parsed.hostname.toLowerCase()

  // Check if hostname matches any forbidden private/internal IP patterns
  for (const pattern of PRIVATE_IP_PATTERNS) {
    if (pattern.test(hostname)) return false
  }

  // Prevent cloud metadata hostnames
  if (hostname.includes("metadata.google.internal") || hostname.includes("169.254")) {
    return false
  }

  // If strict courier mode is requested (e.g. for logistics scraping)
  if (options?.allowOnlyCouriers) {
    const isAllowedCourier = ALLOWED_COURIER_HOSTS.some((pattern) => pattern.test(hostname))
    if (!isAllowedCourier) return false
  }

  return true
}

/**
 * Resolves DNS records for an outbound URL host and rejects private/loopback/link-local targets
 * (prevents DNS-rebinding SSRF where an external domain resolves to an internal IP).
 */
export async function resolveAndVerifySafeOutboundUrl(
  rawUrl: string,
  options?: { allowOnlyCouriers?: boolean; requireHttps?: boolean }
): Promise<boolean> {
  if (!isSafeOutboundUrl(rawUrl, options)) return false
  try {
    const parsed = new URL(rawUrl.trim())
    const host = parsed.hostname.replace(/^\[|\]$/g, "")
    const net = await import("net")
    if (net.isIP(host)) {
      return isPublicIpAddress(host)
    }
    const dns = await import("dns/promises")
    const resolved = await dns.lookup(host, { all: true })
    if (!resolved || resolved.length === 0) return false
    return resolved.every((entry) => isPublicIpAddress(entry.address))
  } catch {
    return false
  }
}

/**
 * Open Redirect Prevention: Sanitizes redirect URLs so users cannot
 * be bounced to external phishing sites.
 */
export function sanitizeRedirectPath(rawPath?: string | null, fallback = "/dashboard"): string {
  if (!rawPath || typeof rawPath !== "string") return fallback
  const trimmed = rawPath.trim()

  // Reject control characters, newlines, backslashes, and explicit scheme indicators
  if (!trimmed || /[\r\n\t\0\\]/.test(trimmed)) return fallback
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback
  if (trimmed.includes("://")) return fallback

  // Decode percent-encoding once to catch obfuscated '//', '/\', or scheme payloads
  let decoded = trimmed
  try {
    decoded = decodeURIComponent(trimmed)
  } catch {
    return fallback
  }
  if (/[\r\n\t\0\\]/.test(decoded) || !decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes("://")) {
    return fallback
  }

  // Final URL origin verification against dummy internal base
  try {
    const parsed = new URL(trimmed, "https://gorobo.vercel.app")
    if (parsed.origin !== "https://gorobo.vercel.app") return fallback
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) return fallback
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallback
  }
}

/**
 * PII Masking: Masks phone numbers for public tracking and telemetry.
 * Example: '9150474495' -> '+91 91504 •••••'
 */
export function maskPhone(phone?: string | null): string {
  if (!phone || typeof phone !== "string") return "••••••••••"
  const digits = phone.replace(/\D/g, "")
  if (digits.length < 10) return "••••••••••"
  const clean = digits.slice(-10)
  return `+91 ${clean.slice(0, 5)} •••••`
}

/**
 * PII Masking: Masks customer names for public tracking.
 * Example: 'Rohan Sharma' -> 'R*** S***'
 */
export function maskCustomerName(name?: string | null): string {
  if (!name || typeof name !== "string") return "Valued Maker"
  const parts = name.trim().split(/\s+/)
  return parts
    .map((p) => (p.length > 1 ? `${p[0]}***` : p))
    .join(" ")
}

