import { NextRequest } from "next/server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { isSupabaseReachable } from "@/lib/supabase-server"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, OPTIONS")
}

/**
 * Reports whether configured Supabase Cloud auth is reachable before triggering
 * a full-page browser OAuth redirect (preventing DNS NXDOMAIN crashes when paused).
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "auth-supabase-status",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  const status = await isSupabaseReachable()
  return jsonWithCors(
    req,
    status,
    { headers: { "Cache-Control": "no-store, max-age=0" } },
    "GET, OPTIONS"
  )
}
