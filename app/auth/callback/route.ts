import { NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { resolveSafeGoogleOrigin } from "@/lib/google-auth"
import { supabaseAuthConfig } from "@/lib/supabase-config"
import { callbackDestination, finishCallback } from "@/lib/supabase-login"
import { syncUserProfileAndMarketing } from "@/lib/supabase-server"

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const code = params.get("code")
  const next = callbackDestination(request)
  const origin = resolveSafeGoogleOrigin(request)
  const fail = (reason: string) => {
    const query = new URLSearchParams({ next, auth_error: reason })
    return finishCallback(NextResponse.redirect(origin + "/login?" + query))
  }
  if (params.has("error")) return fail("oauth_denied")
  if (!code) return fail("missing_code")
  const config = supabaseAuthConfig()
  if (!config) return fail("auth_not_configured")

  const response = NextResponse.redirect(origin + next)
  const secure = process.env.NODE_ENV === "production"
  try {
    const supabase = createServerClient(config.url, config.key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(changes, headers) {
          for (const { name, value, options } of changes) {
            response.cookies.set(name, value, {
              ...options, httpOnly: true, sameSite: "lax", secure, path: "/",
            })
          }
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
        },
      },
    })
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    const user = data.user
    if (error || !data.session || !user?.id || user.is_anonymous || !user.email_confirmed_at) {
      return fail("session_exchange_failed")
    }

    // Preserve the existing Google profile sync. Email login is not a
    // request to subscribe to marketing.
    if (user.app_metadata?.provider === "google") await syncUserProfileAndMarketing(user)
    response.cookies.set("gorobo_user_session", "", {
      httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 0,
    })
    return finishCallback(response)
  } catch {
    return fail("session_exchange_failed")
  }
}
