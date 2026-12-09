import { NextRequest } from "next/server"
import { z } from "zod"
import { getAuthenticatedSession } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { getSupabaseAdmin, isSupabaseCloudConfigured } from "@/lib/supabase-server"
import { formatZodError } from "@/lib/validation"

const saveProfileSchema = z.object({
  action: z.literal("save_profile"),
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().regex(/^[+]?[\d\s\-().]{7,20}$/).optional(),
})

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

/**
 * Legacy compatibility auth route — strictly enforces server-side verified sessions
 * and removes all unauthenticated demo sessions or privilege escalation paths.
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "legacy-auth-get",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  const session = await getAuthenticatedSession(req)
  if (!session.authenticated) {
    return jsonWithCors(req, { authenticated: false, user: null }, { status: 401 })
  }

  return jsonWithCors(req, {
    authenticated: true,
    user: {
      id: session.userId,
      name: session.name,
      email: session.email,
      role: session.role,
    },
  })
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "legacy-auth-post",
    maxRequests: 20,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  const session = await getAuthenticatedSession(req)
  if (!session.authenticated || !session.userId || session.userId === "admin") {
    return jsonWithCors(
      req,
      { error: "Authentication required" },
      { status: 401 }
    )
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return jsonWithCors(req, { error: "Invalid JSON payload" }, { status: 400 })
  }

  const parsed = saveProfileSchema.safeParse(body)
  if (!parsed.success) {
    return jsonWithCors(req, { error: formatZodError(parsed.error) }, { status: 400 })
  }

  if (isSupabaseCloudConfigured()) {
    try {
      const admin = getSupabaseAdmin()
      const updates: Record<string, string> = {
        updated_at: new Date().toISOString(),
      }
      if (parsed.data.name) updates.name = parsed.data.name
      if (parsed.data.phone) updates.phone = parsed.data.phone

      await admin.from("users").update(updates).eq("id", session.userId)
    } catch {
      return jsonWithCors(req, { error: "Failed to update profile" }, { status: 500 })
    }
  }

  return jsonWithCors(req, { ok: true })
}
