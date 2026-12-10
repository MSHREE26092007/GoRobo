import { NextRequest } from "next/server"
import { getMarketingSubscribers, subscribeToMarketing } from "@/lib/supabase-server"
import { isZohoCrmConfigured, syncLeadToZohoCrm } from "@/lib/zoho-crm"
import { isAuthorizedAdminRequest } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError, marketingSubscribeSchema } from "@/lib/validation"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

/**
 * GET /api/marketing/subscribers
 * Admin-only listing of marketing opt-in subscribers.
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "marketing-subs-get",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  if (!(await isAuthorizedAdminRequest(req))) {
    return jsonWithCors(
      req,
      { success: false, error: "Unauthorized: Operator authorization required" },
      { status: 401 }
    )
  }

  try {
    const subscribers = await getMarketingSubscribers()
    return jsonWithCors(req, {
      success: true,
      count: subscribers.length,
      subscribers,
    })
  } catch (err: unknown) {
    console.error("[api/marketing/subscribers GET] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to retrieve marketing subscribers" },
      { status: 500 }
    )
  }
}

/**
 * POST /api/marketing/subscribers
 * Rate-limited + Zod-validated marketing opt-in capture.
 */
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "marketing-subs-post",
    maxRequests: 5,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = marketingSubscribeSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const subscriber = await subscribeToMarketing(
      parsed.data.email,
      parsed.data.name || undefined
    )

    if (isZohoCrmConfigured()) {
      await syncLeadToZohoCrm({
        name: parsed.data.name || parsed.data.email.split("@")[0],
        email: parsed.data.email,
        source: "Newsletter / Updates",
        subject: "Go RoBo Marketing Opt-In Subscriber",
      }).catch(() => {})
    }

    return jsonWithCors(
      req,
      {
        success: true,
        subscriber,
        message: "Successfully subscribed to Go RoBo updates",
      },
      { status: 201 }
    )
  } catch (err: unknown) {
    console.error("[api/marketing/subscribers POST] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Subscription processing failed" },
      { status: 500 }
    )
  }
}
