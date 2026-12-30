import { type NextRequest, type NextResponse } from "next/server"
import { customerDestination } from "./customer-routes"
import { supabaseAuthConfig } from "./supabase-config"

const returnCookie = "gorobo_auth_return"

// Keep the order reference out of email links and third-party OAuth URLs.
// The PKCE verifier and the return path both belong to the initiating browser.
export function rememberDestination(response: NextResponse, next: string) {
  response.headers.set("Cache-Control", "private, no-store")
  response.cookies.set(returnCookie, customerDestination(next), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    path: "/auth/callback", maxAge: 3600,
  })
}

export function callbackDestination(request: NextRequest) {
  return customerDestination(request.cookies.get(returnCookie)?.value || request.nextUrl.searchParams.get("next"))
}

export function finishCallback(response: NextResponse) {
  response.headers.set("Cache-Control", "private, no-store")
  response.headers.set("Referrer-Policy", "no-referrer")
  response.cookies.set(returnCookie, "", { path: "/auth/callback", maxAge: 0 })
  return response
}

// A healthy project can still have a provider turned off.
export async function getSupabaseProviders() {
  const config = supabaseAuthConfig()
  if (config) {
    try {
      const response = await fetch(config.url + "/auth/v1/settings", {
        headers: { apikey: config.key },
        signal: AbortSignal.timeout(2500),
        cache: "no-store",
        redirect: "error",
      })
      if (response.ok) {
        const { external } = await response.json()
        return {
          google: external?.google === true,
          email: external?.email === true && process.env.SUPABASE_EMAIL_SIGN_IN_ENABLED === "true",
        }
      }
    } catch {
      // Direct Google and phone sign-in remain independent of Supabase.
    }
  }
  return { google: false, email: false }
}
