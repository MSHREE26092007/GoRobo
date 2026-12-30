import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { guardApiRequest } from "@/lib/api-guard"
import { resolveSafeGoogleOrigin } from "@/lib/google-auth"
import { getSupabaseProviders, rememberDestination } from "@/lib/supabase-login"
import { createSupabaseServerClient } from "@/lib/supabase-server"

const input = z.object({
  email: z.string().trim().max(254).email(),
  next: z.string().max(300).optional(),
})

export async function POST(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    prefix: "auth-email", maxRequests: 5, windowMs: 60_000,
  })
  if (blocked) return blocked
  const origin = resolveSafeGoogleOrigin(request)
  if (request.headers.get("origin") !== origin ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return NextResponse.json({ ok: false }, { status: 403 })
  }
  const parsed = input.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 })

  const unavailable = () => NextResponse.json({ ok: false }, { status: 503 })
  if (!(await getSupabaseProviders()).email) return unavailable()
  try {
    const supabase = await createSupabaseServerClient()
    const { error } = await supabase.auth.signInWithOtp({
      email: parsed.data.email,
      options: { emailRedirectTo: origin + "/auth/callback" },
    })
    if (error?.status === 429) return NextResponse.json({ ok: false }, { status: 429 })
    if (error && error.code !== "signup_disabled") return unavailable()
    const response = NextResponse.json({ ok: true })
    rememberDestination(response, parsed.data.next || "/dashboard/orders")
    return response
  } catch {
    return unavailable()
  }
}
