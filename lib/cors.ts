import { NextRequest, NextResponse } from "next/server"

const PRODUCTION_ALLOWED_ORIGINS = new Set<string>([
  "https://go-robo.vercel.app",
  "https://gorobo.vercel.app",
  "https://gorobo-admin.vercel.app",
  "https://gorobo.in",
  "https://www.gorobo.in",
])

const DEV_ALLOWED_ORIGINS = new Set<string>([
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3001",
  "http://localhost:3005",
  "http://127.0.0.1:3005",
])

function normalizeOrigin(raw?: string | null): string | null {
  if (!raw) return null
  try {
    const parsed = new URL(raw.trim())
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null
    return `${parsed.protocol}//${parsed.host}`.toLowerCase()
  } catch {
    return null
  }
}

export function getAllowedOrigins(): Set<string> {
  const allowed = new Set<string>(PRODUCTION_ALLOWED_ORIGINS)

  for (const envVal of [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_ADMIN_APP_URL,
  ]) {
    const configuredUrl = normalizeOrigin(envVal)
    if (configuredUrl && configuredUrl.startsWith("https://")) {
      allowed.add(configuredUrl)
    }
  }

  if (process.env.NODE_ENV !== "production") {
    for (const origin of DEV_ALLOWED_ORIGINS) {
      allowed.add(origin)
    }
  }

  return allowed
}

export function isOriginAllowed(origin: string | null | undefined, req?: NextRequest | Request): boolean {
  if (!origin) return true // Same-origin navigations or direct non-browser calls omit Origin
  const normalized = normalizeOrigin(origin)
  if (!normalized) return false

  if (getAllowedOrigins().has(normalized)) {
    return true
  }

  // Allow exact same-origin requests against the request's verified URL or host in production too
  if (req) {
    try {
      const reqUrl = new URL(req.url)
      const selfOrigin = `${reqUrl.protocol}//${reqUrl.host}`.toLowerCase()
      if (normalized === selfOrigin) return true

      const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
      const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https"
      const hostHeader = req.headers.get("host")?.trim()
      for (const h of [forwardedHost, hostHeader]) {
        if (h && normalized === `${forwardedProto}://${h}`.toLowerCase()) {
          return true
        }
      }
    } catch {
      // ignore invalid req.url
    }
  }

  return false
}

export function getCorsHeaders(
  req?: NextRequest | Request | null,
  methods = "GET, POST, PATCH, DELETE, OPTIONS"
): Record<string, string> {
  const originHeader = req?.headers.get("origin")
  const normalizedOrigin = normalizeOrigin(originHeader)
  const allowed = getAllowedOrigins()

  const headers: Record<string, string> = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With, X-Admin-Key",
    "Access-Control-Max-Age": "86400",
  }

  if (normalizedOrigin && allowed.has(normalizedOrigin)) {
    headers["Access-Control-Allow-Origin"] = normalizedOrigin
    headers["Access-Control-Allow-Credentials"] = "true"
  } else if (process.env.NODE_ENV !== "production" && normalizedOrigin && isOriginAllowed(normalizedOrigin, req || undefined)) {
    headers["Access-Control-Allow-Origin"] = normalizedOrigin
    headers["Access-Control-Allow-Credentials"] = "true"
  }

  return headers
}

/**
 * Enforce origin allowlist on cross-origin browser requests (`Origin` header present).
 * Returns a 403 NextResponse if the caller's Origin is untrusted; returns null when allowed.
 */
export function rejectDisallowedOrigin(
  req: NextRequest | Request,
  methods = "GET, POST, PATCH, DELETE, OPTIONS"
): NextResponse | null {
  const origin = req.headers.get("origin")
  if (!origin) return null

  if (!isOriginAllowed(origin, req)) {
    return NextResponse.json(
      { error: "CORS origin forbidden" },
      {
        status: 403,
        headers: {
          Vary: "Origin",
          "X-Content-Type-Options": "nosniff",
        },
      }
    )
  }

  void methods
  return null
}

/**
 * Standard OPTIONS preflight responder for `/api/*` routes.
 */
export function handleCorsPreflight(
  req: NextRequest | Request,
  methods = "GET, POST, PATCH, DELETE, OPTIONS"
): NextResponse {
  const blocked = rejectDisallowedOrigin(req, methods)
  if (blocked) return blocked

  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req, methods),
  })
}

export function jsonWithCors(
  req: NextRequest | Request,
  body: unknown,
  init: ResponseInit = {},
  methods = "GET, POST, PATCH, DELETE, OPTIONS"
): NextResponse {
  const corsHeaders = getCorsHeaders(req, methods)
  const mergedHeaders = new Headers(init.headers)
  for (const [k, v] of Object.entries(corsHeaders)) {
    mergedHeaders.set(k, v)
  }
  mergedHeaders.set("X-Content-Type-Options", "nosniff")
  return NextResponse.json(body, { ...init, headers: mergedHeaders })
}
