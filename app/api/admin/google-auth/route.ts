import { NextRequest } from "next/server"
import { isAuthorizedAdminRequest } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import {
  getMaskedGoogleAuthStatus,
  saveGoogleAuthSettings,
} from "@/lib/google-auth"
import { adminGoogleAuthSettingsSchema, formatZodError } from "@/lib/validation"

export const dynamic = "force-dynamic"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

/** GET /api/admin/google-auth — returns masked Google OAuth status for Admin UI. */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-google-auth-get",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked
  if (!(await isAuthorizedAdminRequest(req))) {
    return jsonWithCors(req, { success: false, error: "Unauthorized" }, { status: 401 })
  }

  const status = await getMaskedGoogleAuthStatus(req)
  return jsonWithCors(req, { success: true, status })
}

/** POST /api/admin/google-auth — saves Google OAuth Client ID & Secret in Neon Postgres. */
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-google-auth-post",
    maxRequests: 25,
    windowMs: 60_000,
  })
  if (blocked) return blocked
  if (!(await isAuthorizedAdminRequest(req))) {
    return jsonWithCors(req, { success: false, error: "Unauthorized" }, { status: 401 })
  }

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = adminGoogleAuthSettingsSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const data = parsed.data
    if (data.action === "clear") {
      await saveGoogleAuthSettings({ clear_all: true })
    } else {
      await saveGoogleAuthSettings({
        google_client_id: data.google_client_id,
        google_client_secret: data.google_client_secret,
        clear_client_secret: data.clear_client_secret,
      })
    }

    const status = await getMaskedGoogleAuthStatus(req)
    return jsonWithCors(req, { success: true, status })
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "CLIENT_SECRET_REQUIRED_FOR_NEW_CLIENT_ID") {
      return jsonWithCors(
        req,
        {
          success: false,
          error: "Please enter the matching Client Secret when changing the Google Client ID.",
        },
        { status: 400 }
      )
    }
    console.error("[api/admin/google-auth POST] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to save Google OAuth settings" },
      { status: 500 }
    )
  }
}
