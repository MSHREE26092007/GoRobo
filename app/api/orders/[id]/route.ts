import { publicCode, customerOrder } from "@/lib/private-delivery"
import { NextRequest } from "next/server"
import {
  findOrderByTracking,
  updateOrder,
  deleteOrder,
  OrderStorageUnavailableError,
  type OrderStatus,
} from "@/lib/orders-db"
import { maskCustomerName, maskPhone, isSafeOutboundUrl } from "@/lib/security"
import { normalizeTrackingUrlInput } from "@/lib/orders-local"
import { buildAllowlistedCourierUrl, scrapeHyperlocalTracking } from "@/lib/hyperlocal-tracking"
import { getAuthenticatedSession, isAuthorizedAdminRequest, isOrderOwnedBySession } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { adminUpdateOrderSchema, formatZodError } from "@/lib/validation"
import { isZohoCrmConfigured, syncOrderToZohoCrm } from "@/lib/zoho-crm"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, PATCH, DELETE, OPTIONS")
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const blocked = await guardApiRequest(req, {
    prefix: "orders-id-get",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const { id } = await params
    const cleanId = String(id || "").trim().slice(0, 120)
    if (!cleanId) {
      return jsonWithCors(req, { success: false, error: "Invalid order ID" }, { status: 400 })
    }

    const isAdmin = await isAuthorizedAdminRequest(req)
    const order = await findOrderByTracking(
      cleanId,
      isAdmin ? {} : { allowPhone: false, allowPrefix: false }
    )
    if (!order) {
      return jsonWithCors(
        req,
        { success: false, error: "Order not found" },
        { status: 404 }
      )
    }

    if (isAdmin) {
      return jsonWithCors(req, { success: true, order })
    }

    const session = await getAuthenticatedSession(req)
    const isOwner = isOrderOwnedBySession(session, order)

    if (isOwner) {
      return jsonWithCors(req, { success: true, order: customerOrder(order) })
    }

    // Unauthenticated callers get sanitized, PII-redacted order status only
    return jsonWithCors(req, {
      success: true,
      order: {
        id: order.id,
        created_at: order.created_at,
        customer_name: maskCustomerName(order.customer_name),
        phone: maskPhone(order.phone),
        delivery_mode: order.delivery_mode,
        items: order.items,
        subtotal: order.subtotal,
        status: order.status,
        tracking_number: publicCode(order),
        carrier: "Go RoBo",
        delivered_at: order.delivered_at || null,
      },
    })
  } catch (err: unknown) {
    console.error("[api/orders/[id] GET] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to fetch order" },
      { status: 500 }
    )
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const blocked = await guardApiRequest(req, {
    prefix: "orders-id-patch",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    if (!(await isAuthorizedAdminRequest(req))) {
      return jsonWithCors(
        req,
        { success: false, error: "Unauthorized: Administrator authorization required to modify orders" },
        { status: 401 }
      )
    }

    const { id } = await params
    const rawBody = await req.json().catch(() => null)
    const parsed = adminUpdateOrderSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const {
      status,
      payment_status,
      tracking_number,
      tracking_id,
      carrier,
      courier_name,
      carrier_tracking_url,
      courier_url,
      estimated_delivery,
      notes,
      admin_notes,
    } = parsed.data
    const nextTrackingNumber = tracking_number !== undefined ? tracking_number : tracking_id
    const nextCarrier = carrier !== undefined ? carrier : courier_name
    const rawTrackingUrl = carrier_tracking_url !== undefined ? carrier_tracking_url : courier_url
    const nextTrackingUrl = rawTrackingUrl !== undefined ? normalizeTrackingUrlInput(rawTrackingUrl) : undefined
    const nextNotes = notes !== undefined ? notes : admin_notes
    let nextEstimatedDelivery = estimated_delivery

    if (nextTrackingUrl && !isSafeOutboundUrl(nextTrackingUrl)) {
      return jsonWithCors(
        req,
        { success: false, error: "Invalid courier URL. Please paste a full https:// link (e.g. https://prtr.in/...)." },
        { status: 400 }
      )
    }

    // If admin saved a Porter/courier link without manually filling an ETA, scrape delivery time only
    if (
      nextTrackingUrl &&
      buildAllowlistedCourierUrl(nextTrackingUrl) &&
      (nextEstimatedDelivery === undefined || nextEstimatedDelivery === null || nextEstimatedDelivery === "")
    ) {
      const scraped = await Promise.race([
        scrapeHyperlocalTracking(nextTrackingUrl).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
      ])
      if (scraped?.eta) {
        nextEstimatedDelivery = scraped.eta
      }
    }

    const updated = await updateOrder(id, {
      status: status as OrderStatus | undefined,
      payment_status,
      ...(nextTrackingNumber !== undefined ? { tracking_number: nextTrackingNumber } : {}),
      ...(nextCarrier !== undefined ? { carrier: nextCarrier } : {}),
      ...(nextTrackingUrl !== undefined ? { carrier_tracking_url: nextTrackingUrl } : {}),
      ...(nextEstimatedDelivery !== undefined ? { estimated_delivery: nextEstimatedDelivery } : {}),
      ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
    })

    if (!updated) {
      return jsonWithCors(
        req,
        { success: false, error: "Order not found or update failed" },
        { status: 404 }
      )
    }

    if (isZohoCrmConfigured()) {
      await syncOrderToZohoCrm(updated).catch(() => {})
    }

    return jsonWithCors(req, { success: true, order: updated })
  } catch (err: unknown) {
    console.error("[api/orders/[id] PATCH] Error:", err)
    if (err instanceof OrderStorageUnavailableError) {
      return jsonWithCors(req, { success: false, error: err.message }, { status: 503 })
    }
    return jsonWithCors(
      req,
      { success: false, error: "Failed to update order" },
      { status: 500 }
    )
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const blocked = await guardApiRequest(req, {
    prefix: "orders-id-delete",
    maxRequests: 20,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    if (!(await isAuthorizedAdminRequest(req))) {
      return jsonWithCors(
        req,
        { success: false, error: "Unauthorized: Administrator authorization required to delete orders" },
        { status: 401 }
      )
    }

    const { id } = await params
    const ok = await deleteOrder(id)
    if (!ok) {
      return jsonWithCors(req, { success: false, error: "Order not found or deletion failed" }, { status: 404 })
    }
    return jsonWithCors(req, { success: true, message: "Order removed" })
  } catch (err: unknown) {
    console.error("[api/orders/[id] DELETE] Error:", err)
    if (err instanceof OrderStorageUnavailableError) {
      return jsonWithCors(req, { success: false, error: err.message }, { status: 503 })
    }
    return jsonWithCors(
      req,
      { success: false, error: "Failed to delete order" },
      { status: 500 }
    )
  }
}
