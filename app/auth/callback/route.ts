import { NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { sanitizeRedirectPath } from "@/lib/security"
import { syncUserProfileAndMarketing } from "@/lib/supabase-server"

function resolveSafeAppOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL
  if (configured && configured.startsWith("https://")) {
    try {
      return new URL(configured).origin
    } catch {
      // fall through
    }
  }

  const isProd = process.env.NODE_ENV === "production"
  const requestOrigin = new URL(request.url).origin

  if (isProd) {
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
    if (forwardedHost === "gorobo.vercel.app" || forwardedHost === "go-robo.vercel.app") {
      return `https://${forwardedHost}`
    }
    return "https://gorobo.vercel.app"
  }

  return requestOrigin
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")
  const errorParam = searchParams.get("error")
  const safeNext = sanitizeRedirectPath(
    searchParams.get("next") || searchParams.get("redirectTo"),
    "/dashboard"
  )
  const origin = resolveSafeAppOrigin(request)

  if (errorParam) {
    return NextResponse.redirect(`${origin}/?auth_error=oauth_denied`)
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/?auth_error=missing_code`)
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    ""

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.redirect(`${origin}/?auth_error=auth_not_configured`)
  }

  const isProd = process.env.NODE_ENV === "production"
  const response = NextResponse.redirect(`${origin}${safeNext}`)

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            sameSite: "lax",
            secure: isProd,
            path: options?.path || "/",
          })
        })
      },
    },
  })

  try {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (error || !data?.user) {
      return NextResponse.redirect(`${origin}/?auth_error=session_exchange_failed`)
    }

    // Sync profile safely server-side (without mutating role to admin)
    await syncUserProfileAndMarketing(data.user)

    // Clear any stale custom Google/OTP session cookie so Supabase owns the active session
    response.cookies.set("gorobo_user_session", "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      path: "/",
      maxAge: 0,
    })

    return response
  } catch (err) {
    console.error("[Auth Callback] Exchange exception:", err)
    return NextResponse.redirect(`${origin}/?auth_error=callback_exception`)
  }
}
