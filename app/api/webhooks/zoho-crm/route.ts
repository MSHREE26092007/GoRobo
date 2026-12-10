import { NextRequest } from "next/server"
import { z } from "zod"
import { findOrderByTracking, updateOrder, type OrderStatus } from "@/lib/orders-db"
import { isSafeOutboundUrl, safeTimingCompare } from "@/lib/security"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError, orderStatusEnum } from "@/lib/validation"

const zohoWebhookSchema = z.object({
  orderId: z.string().trim().max(120).optional(),
  trackingNumber: z.string().trim().max(120).optional(),
  dealName: z.string().trim().max(200).optional(),
  status: orderStatusEnum.optional(),
  stage: z.string().trim().max(80).optional(),
  carrier: z.string().trim().max(120).optional(),
  carrierTrackingUrl: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional(),
})

function mapZohoStageToOrderStatus(stage?: string): OrderStatus | undefined {
  if (!stage) return undefined
  const lower = stage.toLowerCase()
  if (lower.includes("closed won")) return "delivered"
  if (lower.includes("closed lost")) return "cancelled"
  if (lower.includes("negotiation") || lower.includes("review")) return "shipped"
  if (lower.includes("proposal") || lower.includes("quote")) return "confirmed"
  if (lower.includes("qualification")) return "pending"
  return undefined
}

function extractTrackingFromDealName(dealName?: string): string {
  if (!dealName) return ""
  const match = dealName.match(/(GRB-[A-Z0-9-]+)/i)
  return match ? match[1] : ""
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "POST, OPTIONS")
}

/**
 * Inbound Zoho CRM Webhook (Deluge / Workflow notification endpoint).
 * Requires header `x-zoho-webhook-secret` matching `ZOHO_WEBHOOK_SECRET`.
 */
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "zoho-webhook",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  const expectedSecret = process.env.ZOHO_WEBHOOK_SECRET?.trim() || ""
  if (!expectedSecret) {
    return jsonWithCors(
      req,
      { success: false, error: "ZOHO_WEBHOOK_SECRET is not configured" },
      { status: 503 }
    )
  }

  const providedSecret = req.headers.get("x-zoho-webhook-secret")?.trim() || ""
  if (!providedSecret || !safeTimingCompare(providedSecret, expectedSecret)) {
    return jsonWithCors(req, { success: false, error: "Unauthorized webhook signature" }, { status: 401 })
  }

  const rawBody = await req.json().catch(() => null)
  const parsed = zohoWebhookSchema.safeParse(rawBody)
  if (!parsed.success) {
    return jsonWithCors(
      req,
      { success: false, error: formatZodError(parsed.error) },
      { status: 400 }
    )
  }

  const body = parsed.data
  if (body.carrierTrackingUrl && !isSafeOutboundUrl(body.carrierTrackingUrl)) {
    return jsonWithCors(req, { success: false, error: "Invalid carrierTrackingUrl" }, { status: 400 })
  }

  const lookup =
    body.orderId || body.trackingNumber || extractTrackingFromDealName(body.dealName)
  if (!lookup) {
    return jsonWithCors(
      req,
      { success: false, error: "orderId, trackingNumber, or dealName containing GRB code is required" },
      { status: 400 }
    )
  }

  const existing = await findOrderByTracking(lookup)
  if (!existing) {
    return jsonWithCors(req, { success: false, error: "Matching Go RoBo order not found" }, { status: 404 })
  }

  const nextStatus = (body.status as OrderStatus | undefined) || mapZohoStageToOrderStatus(body.stage)

  const statusRank: Record<OrderStatus, number> = {
    pending: 1,
    confirmed: 2,
    processing: 3,
    shipped: 4,
    out_for_delivery: 5,
    delivered: 6,
    cancelled: 6,
  }

  let effectiveStatus: OrderStatus | undefined = nextStatus
  if (nextStatus && existing.status) {
    if (existing.status === "delivered" && nextStatus !== "delivered") {
      // Never allow an older or out-of-order Zoho webhook to downgrade a delivered order
      effectiveStatus = undefined
    } else if (nextStatus === existing.status) {
      effectiveStatus = undefined
    } else if (
      nextStatus !== "cancelled" &&
      existing.status !== "cancelled" &&
      statusRank[nextStatus] < statusRank[existing.status]
    ) {
      // Stale status earlier than current progress -> do not regress
      effectiveStatus = undefined
    }
  }

  const updatePatch: Parameters<typeof updateOrder>[1] = {}
  if (effectiveStatus !== undefined) updatePatch.status = effectiveStatus
  if (body.carrier !== undefined) updatePatch.carrier = body.carrier
  if (body.carrierTrackingUrl !== undefined) updatePatch.carrier_tracking_url = body.carrierTrackingUrl
  if (body.notes !== undefined) updatePatch.notes = body.notes

  if (Object.keys(updatePatch).length === 0) {
    return jsonWithCors(req, {
      success: true,
      ignored: Boolean(nextStatus && existing.status !== nextStatus),
      orderId: existing.id,
      trackingNumber: existing.tracking_number,
      status: existing.status,
    })
  }

  const updated = await updateOrder(existing.id, updatePatch)

  if (!updated) {
    return jsonWithCors(req, { success: false, error: "Order update failed" }, { status: 500 })
  }

  return jsonWithCors(req, {
    success: true,
    orderId: updated.id,
    trackingNumber: updated.tracking_number,
    status: updated.status,
  })
}
