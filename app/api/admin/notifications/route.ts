import { NextRequest } from "next/server"
import {
  buildMaskedNotificationStatus,
  dispatchOrderCameNotifications,
  getEffectiveNotificationSettings,
  getRecentNotificationLogs,
  saveNotificationSettings,
} from "@/lib/notifications"
import { resolveAndVerifySafeOutboundUrl } from "@/lib/security"
import { isAuthorizedAdminRequest } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { adminNotificationSettingsSchema, formatZodError } from "@/lib/validation"

export const dynamic = "force-dynamic"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

function unauthorizedResponse(req: NextRequest) {
  return jsonWithCors(
    req,
    { success: false, error: "Unauthorized: Operator authorization required" },
    { status: 401 }
  )
}

/** GET /api/admin/notifications — returns masked WhatsApp/Agent alert configuration & delivery logs. */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-notifications-get",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked
  if (!(await isAuthorizedAdminRequest(req))) return unauthorizedResponse(req)

  try {
    const [settings, logs] = await Promise.all([
      getEffectiveNotificationSettings(),
      getRecentNotificationLogs(25),
    ])
    return jsonWithCors(req, {
      success: true,
      status: buildMaskedNotificationStatus(settings),
      logs,
    })
  } catch (err: unknown) {
    console.error("[api/admin/notifications GET] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to load notification settings" },
      { status: 500 }
    )
  }
}

/** POST /api/admin/notifications — saves WhatsApp agent settings or triggers a live test order alert. */
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-notifications-post",
    maxRequests: 25,
    windowMs: 60_000,
  })
  if (blocked) return blocked
  if (!(await isAuthorizedAdminRequest(req))) return unauthorizedResponse(req)

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = adminNotificationSettingsSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const body = parsed.data
    if (body.webhook_url && !(await resolveAndVerifySafeOutboundUrl(body.webhook_url, { requireHttps: true }))) {
      return jsonWithCors(
        req,
        { success: false, error: "Invalid webhook URL (must be public HTTPS endpoint)" },
        { status: 400 }
      )
    }

    if (body.action === "save") {
      const updated = await saveNotificationSettings({
        admin_whatsapp_phone: body.admin_whatsapp_phone,
        callmebot_api_key: body.callmebot_api_key,
        twilio_whatsapp_from: body.twilio_whatsapp_from,
        twilio_content_sid: body.twilio_content_sid,
        meta_phone_number_id: body.meta_phone_number_id,
        meta_access_token: body.meta_access_token,
        meta_template_name: body.meta_template_name,
        meta_template_language: body.meta_template_language,
        webhook_url: body.webhook_url,
        twilio_sms_enabled: body.twilio_sms_enabled,
        email_enabled: body.email_enabled,
        clear_callmebot_key: body.clear_callmebot_key,
        clear_meta_token: body.clear_meta_token,
        clear_webhook_url: body.clear_webhook_url,
      })
      const logs = await getRecentNotificationLogs(25)
      return jsonWithCors(req, {
        success: true,
        status: buildMaskedNotificationStatus(updated),
        logs,
      })
    }

    // action === "test"
    const results = await dispatchOrderCameNotifications({
      id: "test-alert-" + Date.now().toString(36),
      tracking_number: "GRB-TEST1",
      customer_name: "Test Customer (Harshan Demo)",
      phone: "8248231897",
      delivery_mode: "buzz",
      items: [
        {
          itemId: "GRB-1753",
          name: "ESP32 CAM WiFi Module Programmer board",
          quantity: 1,
          price: 199,
        },
        {
          itemId: "GRB-4554",
          name: "TowerPro SG90 180 Servo Motor Ideal for Arduino, Robots & DIY Projects",
          quantity: 1,
          price: 189,
        },
      ],
      subtotal: 388,
      total: 388,
      doorstep_address: "Chennai Lab Test Alert",
    })
    const [settings, logs] = await Promise.all([
      getEffectiveNotificationSettings(),
      getRecentNotificationLogs(25),
    ])

    return jsonWithCors(req, {
      success: true,
      results,
      status: buildMaskedNotificationStatus(settings),
      logs,
    })
  } catch (err: unknown) {
    console.error("[api/admin/notifications POST] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to process notification request" },
      { status: 500 }
    )
  }
}
