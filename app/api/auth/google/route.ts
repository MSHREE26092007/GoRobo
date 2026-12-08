import crypto from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { guardApiRequest } from "@/lib/api-guard"
import {
  buildGoogleAuthorizeUrl,
  generatePkcePair,
  getEffectiveGoogleAuthSettings,
  getGoogleCallbackUrl,
  resolveSafeGoogleOrigin,
} from "@/lib/google-auth"
import { createSignedEphemeralToken, sanitizeRedirectPath } from "@/lib/security"

export const dynamic = "force-dynamic"

/**
 * Initiates Direct Google OAuth 2.0 Authorization Code + PKCE flow.
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "auth-google-start",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  const origin = resolveSafeGoogleOrigin(req)
  const { searchParams } = new URL(req.url)
  const safeNext = sanitizeRedirectPath(
    searchParams.get("next") || searchParams.get("redirectTo"),
    "/dashboard/orders"
  )

  const { record } = await getEffectiveGoogleAuthSettings()
  if (!record.google_client_id || !record.google_client_secret) {
    return NextResponse.redirect(`${origin}/dashboard/orders?auth_error=google_not_configured`)
  }

  const state = crypto.randomBytes(24).toString("base64url")
  const { codeVerifier, codeChallenge } = generatePkcePair()
  const redirectUri = getGoogleCallbackUrl(req)

  const signedStateToken = createSignedEphemeralToken({
    state,
    codeVerifier,
    redirectUri,
    next: safeNext,
  })

  const authorizeUrl = buildGoogleAuthorizeUrl({
    clientId: record.google_client_id,
    redirectUri,
    state,
    codeChallenge,
  })

  const isProd = process.env.NODE_ENV === "production"
  const res = NextResponse.redirect(authorizeUrl)
  res.cookies.set("gorobo_google_oauth_state", signedStateToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  })
  return res
}
