import { publicCode, customerOrder } from "@/lib/private-delivery"
import {notifyDevices} from "@/lib/support-push"
import { NextRequest } from "next/server"
import {
  fetchAllOrders,
  fetchOrdersForUser,
  insertOrder,
  OrderStorageUnavailableError,
  updateOrder,
  findOrderByTracking,
  checkSupabaseStatus,
  syncLocalOrdersToCloud,
  type OrderStatus,
  type Order,
} from "@/lib/orders-db"
import { maskCustomerName, maskPhone, isSafeOutboundUrl } from "@/lib/security"
import { normalizeTrackingUrlInput } from "@/lib/orders-local"
import { buildAllowlistedCourierUrl, scrapeHyperlocalTracking } from "@/lib/hyperlocal-tracking"
import { getAuthenticatedSession, isAuthorizedAdminRequest, isOrderOwnedBySession } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import {
  adminUpdateOrderSchema,
  createOrderSchema,
  formatZodError,
  orderStatusEnum,
} from "@/lib/validation"
import { computeAuthoritativeOrderPricing } from "@/lib/order-pricing"
import { isZohoCrmConfigured, syncOrderToZohoCrm } from "@/lib/zoho-crm"
import { dispatchOrderCameNotifications } from "@/lib/notifications"
import { scheduleAfterResponse } from "@/lib/background-task"
import { z } from "zod"

export const dynamic = "force-dynamic"

const patchOrderWithIdSchema = adminUpdateOrderSchema.extend({
  id: z.string().trim().min(1).max(120),
})

function redactOrderForPublicTracking(order: Order) {
  return {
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
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, PATCH, OPTIONS")
}

export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "orders-get",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const { searchParams } = new URL(req.url)
    const mine = searchParams.get("scope") === "mine"
    const isAdmin = !mine && await isAuthorizedAdminRequest(req)
    const session = isAdmin ? null : await getAuthenticatedSession(req)
    const query = (searchParams.get("q") || searchParams.get("tracking") || "").trim().slice(0, 120)
    const statusParam = searchParams.get("status")
    const actionParam = searchParams.get("action")

    if (actionParam === "db-status") {
      if (!isAdmin) {
        return jsonWithCors(req, { success: false, error: "Unauthorized" }, { status: 401 })
      }
      const dbStatus = await checkSupabaseStatus()
      return jsonWithCors(req, { success: true, dbStatus })
    }

    if (query) {
      const match = await findOrderByTracking(
        query,
        isAdmin ? {} : { allowPhone: false, allowPrefix: false }
      )
      if (!match) {
        return jsonWithCors(
          req,
          { success: false, error: "Order not found" },
          { status: 404 }
        )
      }

      if (isAdmin || (session && isOrderOwnedBySession(session, match))) {
        return jsonWithCors(req, { success: true, order: isAdmin ? match : customerOrder(match) })
      }

      // Unauthenticated lookup by exact ID/tracking returns masked PII only
      return jsonWithCors(req, {
        success: true,
        order: redactOrderForPublicTracking(match),
      })
    }

    // Listing orders MUST derive scope strictly from server authentication (prevents IDOR)
    if (!isAdmin && !session?.authenticated) {
      return jsonWithCors(
        req,
        { success: false, error: "Unauthorized: Sign in or administrator credentials required" },
        { status: 401 }
      )
    }

    let orders: Order[]
    if (isAdmin) {
      orders = await fetchAllOrders()
    } else {
      orders = await fetchOrdersForUser({
        userId: session?.userId || undefined,
        phone: session?.verifiedPhone ?? undefined,
        email: session?.verifiedEmail ?? undefined,
      })
    }

    if (statusParam) {
      const validStatus = orderStatusEnum.safeParse(statusParam)
      if (!validStatus.success) {
        return jsonWithCors(req, { success: false, error: "Invalid status filter" }, { status: 400 })
      }
      orders = orders.filter((o) => o.status === (validStatus.data as OrderStatus))
    }

    return jsonWithCors(req, {
      success: true,
      ...(mine && { owner: session?.userId }),
      count: orders.length,
      orders: isAdmin ? orders : orders.map(customerOrder),
    }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (err: unknown) {
    console.error("[api/orders GET] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to fetch orders" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "orders-post",
    maxRequests: 20,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const rawBody = await req.json().catch(() => null)
    const isAdmin = await isAuthorizedAdminRequest(req)

    if (rawBody && typeof rawBody === "object" && "action" in rawBody && (rawBody as { action?: string }).action === "sync-cloud") {
      if (!isAdmin) {
        return jsonWithCors(req, { success: false, error: "Unauthorized" }, { status: 401 })
      }
      const syncResult = await syncLocalOrdersToCloud()
      return jsonWithCors(req, { success: true, ...syncResult })
    }

    const parsed = createOrderSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const data = parsed.data
    const customerName = (data.customer_name || data.customerName || data.name || "").trim()
    const rawPhone = (data.phone || data.customer_phone || data.mobile || "").trim()
    const cleanPhone = rawPhone.replace(/[\s\-()]/g, "").replace(/^(?:\+?91|0)(?=\d{10}$)/, "")

    if (!customerName || customerName.length < 2) {
      return jsonWithCors(
        req,
        { success: false, error: "customer_name is required" },
        { status: 400 }
      )
    }
    if (!/^[+]?\d{7,15}$/.test(cleanPhone)) {
      return jsonWithCors(
        req,
        { success: false, error: "Valid phone number is required" },
        { status: 400 }
      )
    }

    const pricing = await computeAuthoritativeOrderPricing(data.items)
    if (!pricing.ok) {
      return jsonWithCors(
        req,
        { success: false, error: pricing.error },
        { status: pricing.status }
      )
    }

    const session = isAdmin ? null : await getAuthenticatedSession(req)
    const verifiedUserId =
      session?.authenticated && session.userId && session.userId !== "admin"
        ? session.userId
        : null

    const safeEmail =
      session?.email ||
      (typeof data.customer_email === "string" && data.customer_email) ||
      (typeof data.userEmail === "string" && data.userEmail) ||
      (typeof data.email === "string" && data.email) ||
      null

    const rawMapsUrl = (data.maps_url || data.mapsUrl || "").trim()
    const safeMapsUrl = rawMapsUrl && isSafeOutboundUrl(rawMapsUrl) ? rawMapsUrl : undefined

    const addressString =
      typeof data.shipping_address === "object" && data.shipping_address
        ? [
            data.shipping_address.addressLine1,
            data.shipping_address.addressLine2,
            data.shipping_address.city,
            data.shipping_address.state,
            data.shipping_address.pincode,
          ]
            .filter(Boolean)
            .join(", ")
        : data.doorstep_address || data.doorstepAddress || data.address || (typeof data.shipping_address === "string" ? data.shipping_address : undefined)

    const order = await insertOrder({
      customer_name: customerName,
      phone: cleanPhone,
      items: pricing.items,
      subtotal: pricing.subtotal,
      delivery_mode: data.delivery_mode || data.deliveryMode || "normal",
      maps_url: safeMapsUrl,
      user_id: verifiedUserId,
      customer_email: safeEmail,
      doorstep_address: addressString || undefined,
      notes: data.notes || undefined,
      status: "pending",
      payment_status: "pending",
    })

    scheduleAfterResponse("orders-notify-and-zoho", async () => {
      await Promise.allSettled([
        notifyDevices("New Go RoBo order"),
        dispatchOrderCameNotifications({
          id: order.id,
          tracking_number: publicCode(order),
          customer_name: order.customer_name,
          customer_email: safeEmail || undefined,
          phone: order.phone,
          delivery_mode: order.delivery_mode,
          items: pricing.items,
          subtotal: pricing.subtotal,
          total: pricing.total,
          doorstep_address: addressString || null,
          maps_url: safeMapsUrl || null,
        }),
        isZohoCrmConfigured() ? syncOrderToZohoCrm(order) : Promise.resolve(),
      ])
    })

    return jsonWithCors(
      req,
      {
        success: true,
        order,
        pricing: {
          subtotal: pricing.subtotal,
          discount: pricing.discountAmount,
          deliveryFee: pricing.deliveryFee,
          total: pricing.total,
        },
      },
      { status: 201 }
    )
  } catch (err: unknown) {
    console.error("[api/orders POST] Error:", err)
    if (err instanceof OrderStorageUnavailableError) {
      return jsonWithCors(req, { success: false, error: err.message }, { status: 503 })
    }
    return jsonWithCors(
      req,
      { success: false, error: "Failed to create order" },
      { status: 500 }
    )
  }
}

export async function PATCH(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "orders-patch",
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

    const rawBody = await req.json().catch(() => null)
    const parsed = patchOrderWithIdSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const {
      id,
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
        { success: false, error: "Invalid courier tracking URL. Please paste a full https:// link." },
        { status: 400 }
      )
    }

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
    console.error("[api/orders PATCH] Error:", err)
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
