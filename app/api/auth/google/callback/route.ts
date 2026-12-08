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

  const redirectWithError = (reason: string) => {
    const res = NextResponse.redirect(`${origin}/dashboard/orders?auth_error=${encodeURIComponent(reason)}`)
    res.cookies.set("gorobo_google_oauth_state", "", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    })
    return res
  }

  const { searchParams } = new URL(req.url)
  const errorParam = searchParams.get("error")
  if (errorParam) {
    return redirectWithError("oauth_denied")
  }

  const code = searchParams.get("code") || ""
  const state = searchParams.get("state") || ""
  if (!code || !state) {
    return redirectWithError("missing_code")
  }

  const stateCookie = req.cookies.get("gorobo_google_oauth_state")?.value
  const parsedState = parseSignedEphemeralToken<GoogleOAuthStatePayload>(stateCookie, 10 * 60 * 1000)
  if (!parsedState || !parsedState.state || !parsedState.codeVerifier || !parsedState.redirectUri) {
    return redirectWithError("invalid_oauth_state")
  }

  if (!safeTimingCompare(state, parsedState.state)) {
    return redirectWithError("state_mismatch")
  }

  const { record } = await getEffectiveGoogleAuthSettings()
  if (!record.google_client_id || !record.google_client_secret) {
    return redirectWithError("google_not_configured")
  }

  try {
    const googleUser = await exchangeGoogleCodeForUser({
      code,
      codeVerifier: parsedState.codeVerifier,
      redirectUri: parsedState.redirectUri,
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

    const safeNext = sanitizeRedirectPath(parsedState.next, "/dashboard/orders")
    const res = NextResponse.redirect(`${origin}${safeNext}`)
    res.cookies.set("gorobo_google_oauth_state", "", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    })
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
    return redirectWithError("google_exchange_failed")
  }
}
