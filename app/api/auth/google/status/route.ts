import { NextRequest } from "next/server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { getEffectiveGoogleAuthSettings, getGoogleCallbackUrl } from "@/lib/google-auth"
import { getSupabaseProviders } from "@/lib/supabase-login"

export const dynamic = "force-dynamic"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, OPTIONS")
}

/**
 * Reports whether Direct Google OAuth 2.0 or Supabase Google fallback is available.
 * Never exposes any client secret.
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "auth-google-status",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  const [{ record }, supa] = await Promise.all([
    getEffectiveGoogleAuthSettings(),
    getSupabaseProviders(),
  ])

  const directGoogleConfigured = Boolean(record.google_client_id && record.google_client_secret)
  const supabaseReachable = supa.google

  return jsonWithCors(
    req,
    {
      directGoogleConfigured,
      supabaseReachable,
      available: directGoogleConfigured || supabaseReachable,
      redirectUri: getGoogleCallbackUrl(req),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
    "GET, OPTIONS"
  )
}
