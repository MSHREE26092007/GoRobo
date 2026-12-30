import { NextRequest, NextResponse } from "next/server"
import { guardApiRequest } from "@/lib/api-guard"
import {
  exchangeGoogleCodeForUser,
  getEffectiveGoogleAuthSettings,
  resolveSafeGoogleOrigin,
  upsertGoogleUserInNeon,
} from "@/lib/google-auth"
import {
  createOAuthUserSessionToken,
  parseSignedEphemeralToken,
  safeTimingCompare,
  sanitizeRedirectPath,
} from "@/lib/security"

export const dynamic = "force-dynamic"

interface GoogleOAuthStatePayload {
  state: string
  codeVerifier: string
  redirectUri: string
  next: string
}

/**
 * Handles Google OAuth 2.0 callback, exchanges code + PKCE verifier,
 * persists user into Neon `public.users`, and issues httpOnly session cookie.
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "auth-google-callback",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  const origin = resolveSafeGoogleOrigin(req)
  const isProd = process.env.NODE_ENV === "production"

  const clearStateCookie = (res: NextResponse) => {
    res.cookies.set("gorobo_google_oauth_state", "", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    })
  }

  const redirectWithError = (reason: string, shouldClearState: boolean) => {
    const res = NextResponse.redirect(
      parsedState?.next === "/admin"
        ? `${origin}/admin/login?problem=google`
        : `${origin}/login?auth_error=${encodeURIComponent(reason)}`
    )
    if (shouldClearState) {
      clearStateCookie(res)
    }
    return res
  }

  const { searchParams } = new URL(req.url)
  const errorParam = searchParams.get("error")
  const code = searchParams.get("code") || ""
  const state = searchParams.get("state") || ""

  // Admin sign-ins use this registered Google redirect, but only the admin
  // origin holds the PKCE verifier and can exchange the one-time code.
  if (/^admin\.[A-Za-z0-9_-]{43}$/.test(state)) {
    const target = new URL("https://gorobo-admin.vercel.app/api/admin/google/callback")
    target.searchParams.set("state", state)
    if (code && !errorParam) target.searchParams.set("code", code)
    const redirect = NextResponse.redirect(target)
    redirect.headers.set("Cache-Control", "no-store")
    redirect.headers.set("Referrer-Policy", "no-referrer")
    return redirect
  }

  const stateCookie = req.cookies.get("gorobo_google_oauth_state")?.value
  const parsedState = parseSignedEphemeralToken<GoogleOAuthStatePayload>(stateCookie, 10 * 60 * 1000)
  const cookieValid = Boolean(
    parsedState && parsedState.state && parsedState.codeVerifier && parsedState.redirectUri
  )
  const ownsCookie = Boolean(
    cookieValid && state && safeTimingCompare(state, parsedState!.state)
  )

  if (errorParam) {
    // Only clear state cookie if it is invalid/expired or actually belongs to this callback attempt
    return redirectWithError("oauth_denied", !cookieValid || ownsCookie)
  }

  if (!code || !state) {
    return redirectWithError("missing_code", !cookieValid || ownsCookie)
  }

  if (!cookieValid) {
    return redirectWithError("invalid_oauth_state", Boolean(stateCookie))
  }

  if (!ownsCookie) {
    // Preserve newer sign-in state cookie if an older tab finished out of order
    return redirectWithError("state_mismatch", false)
  }

  const { record } = await getEffectiveGoogleAuthSettings()
  if (!record.google_client_id || !record.google_client_secret) {
    return redirectWithError("google_not_configured", true)
  }

  try {
    const googleUser = await exchangeGoogleCodeForUser({
      code,
      codeVerifier: parsedState!.codeVerifier,
      redirectUri: parsedState!.redirectUri,
      clientId: record.google_client_id,
      clientSecret: record.google_client_secret,
    })

    const savedUser = await upsertGoogleUserInNeon(googleUser)

    const sessionToken = createOAuthUserSessionToken({
      userId: savedUser.id,
      email: savedUser.email || googleUser.email,
      name: savedUser.name || googleUser.name,
      provider: "google",
    })

    const safeNext = sanitizeRedirectPath(parsedState!.next, "/dashboard/orders")
    const res = NextResponse.redirect(`${origin}${safeNext}`)
    clearStateCookie(res)
    // Clear any stale Supabase auth cookies so the newly completed Google sign-in owns the session
    for (const cookie of req.cookies.getAll()) {
      if (cookie.name.startsWith("sb-")) {
        res.cookies.set(cookie.name, "", {
          httpOnly: true,
          secure: isProd,
          sameSite: "lax",
          path: "/",
          maxAge: 0,
        })
      }
    }
    res.cookies.set("gorobo_user_session", sessionToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    })
    return res
  } catch (err) {
    console.error("[api/auth/google/callback] Exchange failed:", err)
    const reason =
      err instanceof Error && err.message === "EMAIL_BOUND_TO_OTHER_ACCOUNT"
        ? "email_account_conflict"
        : "google_exchange_failed"
    return redirectWithError(reason, true)
  }
}
