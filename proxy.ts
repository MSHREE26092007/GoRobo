import { NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { isCustomerPage } from "@/lib/customer-routes"
import { hasSupabaseSession, supabaseAuthConfig } from "@/lib/supabase-config"
import { rejectDisallowedOrigin } from "@/lib/cors"

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  // 1. Enforce strict CORS origin allowlist early for cross-origin /api/* calls
  if (pathname.startsWith("/api/")) {
    const blocked = rejectDisallowedOrigin(req)
    if (blocked) return blocked
  }

  let res = NextResponse.next({ request: req })

  // 2. Refresh @supabase/ssr session cookies securely across app navigation when a session cookie exists
  const auth = supabaseAuthConfig()
  if (auth && hasSupabaseSession(req.cookies.getAll()) &&
      !pathname.startsWith("/_next/") && !pathname.startsWith("/api/") &&
      pathname !== "/auth/callback") {
    const isProd = process.env.NODE_ENV === "production"
    try {
      const supabase = createServerClient(auth.url, auth.key, {
        global: {
          fetch: (input, init) => fetch(input, {
            ...init, cache: "no-store", signal: AbortSignal.timeout(4000),
          }),
        },
        cookies: {
          getAll() {
            return req.cookies.getAll()
          },
          setAll(cookiesToSet, headers) {
            cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value))
            const previous = res
            res = NextResponse.next({ request: req })
            previous.cookies.getAll().forEach(cookie => res.cookies.set(cookie))
            for (const key of ["Cache-Control", "Pragma", "Expires"]) {
              const value = headers[key] || previous.headers.get(key)
              if (value) res.headers.set(key, value)
            }
            cookiesToSet.forEach(({ name, value, options }) =>
              res.cookies.set(name, value, {
                ...options,
                httpOnly: true,
                sameSite: "lax",
                secure: isProd,
                path: options?.path || "/",
              })
            )
          },
        },
      })

      // Refresh expiring cookies. Pages and APIs separately verify the user.
      await supabase.auth.getClaims()
    } catch {
      // Allow public pages to render even if Supabase is transiently unreachable
    }
  }

  // 3. Anti-scraping & sensitive route indexing protection
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/") ||
      pathname.startsWith("/auth/") || isCustomerPage(pathname) || pathname === "/login") {
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive")
    res.headers.set("Cache-Control", "private, no-store, max-age=0")
  }

  res.headers.set("X-Content-Type-Options", "nosniff")
  res.headers.set("X-Frame-Options", "DENY")
  return res
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
}
