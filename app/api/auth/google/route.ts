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
import { createSignedEphemeralToken } from "@/lib/security"
import { createSupabaseServerClient } from "@/lib/supabase-server"
import { getSupabaseProviders, rememberDestination } from "@/lib/supabase-login"
import { customerDestination } from "@/lib/customer-routes"

export const dynamic = "force-dynamic"

function getRequestOrigin(req: NextRequest): string {
  try {
    const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase()
    const fwdProto = (req.headers.get("x-forwarded-proto") || "https").split(",")[0]?.trim()
    if (fwdHost) {
      const proto = fwdProto === "http" && fwdHost.startsWith("localhost") ? "http" : "https"
      return `${proto}://${fwdHost}`
    }
    return new URL(req.url).origin
  } catch {
    return ""
  }
}

/**
 * Preserve existing direct Google account IDs. Use Supabase PKCE where direct OAuth is unset.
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
  const next = searchParams.get("next") || searchParams.get("redirectTo")
  const safeNext = next === "/admin" ? next : customerDestination(next)

  const redirectUri = getGoogleCallbackUrl(req)
  const callbackOrigin = new URL(redirectUri).origin
  const incomingOrigin = getRequestOrigin(req)

  // Ensure the host-only state cookie is always set on the exact host that will receive Google's callback.
  if (incomingOrigin && incomingOrigin !== callbackOrigin) {
    return NextResponse.redirect(
      `${callbackOrigin}/api/auth/google?next=${encodeURIComponent(safeNext)}`
    )
  }

  const { record } = await getEffectiveGoogleAuthSettings()
  const directGoogle = Boolean(record.google_client_id && record.google_client_secret)
  // Supabase is for customers only, so staff go back to where the password works.
  if (!directGoogle && safeNext === "/admin") {
    return NextResponse.redirect(origin + "/admin/login?problem=google-off")
  }
  if (!directGoogle && (await getSupabaseProviders()).google) {
    try {
      const supabase = await createSupabaseServerClient()
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackOrigin + "/auth/callback",
          queryParams: { prompt: "select_account" },
        },
      })
      if (!error && data.url) {
        const response = NextResponse.redirect(data.url)
        rememberDestination(response, safeNext)
        return response
      }
    } catch {
      // Keep the login screen available if the provider cannot start PKCE.
    }
  }

  if (!directGoogle) {
    const query = new URLSearchParams({ next: safeNext, auth_error: "google_not_configured" })
    return NextResponse.redirect(origin + "/login?" + query)
  }

  const state = crypto.randomBytes(24).toString("base64url")
  const { codeVerifier, codeChallenge } = generatePkcePair()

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
