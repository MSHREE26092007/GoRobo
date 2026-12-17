import {notifyDevices} from "@/lib/support-push"
import { NextRequest } from "next/server"
import { insertOrder, fetchAllOrders, OrderStorageUnavailableError } from "@/lib/orders-db"
import { dispatchOrderCameNotifications } from "@/lib/notifications"
import { isZohoCrmConfigured, syncOrderToZohoCrm } from "@/lib/zoho-crm"
import { scheduleAfterResponse } from "@/lib/background-task"
import { isSafeOutboundUrl } from "@/lib/security"
import { getAuthenticatedSession, isAuthorizedAdminRequest } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { createOrderSchema, formatZodError } from "@/lib/validation"
import { computeAuthoritativeOrderPricing } from "@/lib/order-pricing"

export const dynamic = "force-dynamic"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "gorobo-orders-create",
    maxRequests: 15,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = createOrderSchema.safeParse(rawBody)

    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const data = parsed.data
    const customerName = (data.name || data.customerName || data.customer_name || "").trim()
    const rawPhone = (data.phone || data.customer_phone || data.mobile || "").trim()
    const cleanDigits = rawPhone.replace(/[\s\-()]/g, "").replace(/^(?:\+?91|0)(?=\d{10}$)/, "")

    if (!customerName || customerName.length < 2) {
      return jsonWithCors(
        req,
        { success: false, error: "Customer name is required." },
        { status: 400 }
      )
    }

    if (!/^[+]?\d{7,15}$/.test(cleanDigits)) {
      return jsonWithCors(
        req,
        { success: false, error: "Valid phone number is required." },
        { status: 400 }
      )
    }

    // Recalculate ALL item unit prices & totals server-side from authoritative catalog
    const pricing = await computeAuthoritativeOrderPricing(data.items)
    if (!pricing.ok) {
      return jsonWithCors(
        req,
        { success: false, error: pricing.error },
        { status: pricing.status }
      )
    }

    const session = await getAuthenticatedSession(req)
    const verifiedUserId =
      session.authenticated && session.userId && session.userId !== "admin"
        ? session.userId
        : null

    const safeEmail =
      session.email ||
      (typeof data.userEmail === "string" && data.userEmail) ||
      (typeof data.customer_email === "string" && data.customer_email) ||
      (typeof data.email === "string" && data.email) ||
      null

    const deliveryMode = data.deliveryMode || data.delivery_mode || "normal"
    const rawMapsUrl = (data.mapsUrl || data.maps_url || "").trim()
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
        : data.doorstepAddress || data.doorstep_address || data.address || (typeof data.shipping_address === "string" ? data.shipping_address : null)

    const placed = await insertOrder({
      customer_name: customerName,
      phone: cleanDigits,
      delivery_mode: deliveryMode,
      items: pricing.items,
      subtotal: pricing.subtotal,
      maps_url: safeMapsUrl,
      user_id: verifiedUserId,
      customer_email: safeEmail,
      doorstep_address: addressString || null,
      notes: data.notes || null,
      status: "pending",
      payment_status: "pending",
    })

    const formattedItems = pricing.items.map((it) => ({
      name: it.name || it.itemId,
      quantity: it.quantity,
      price: it.price || 0,
    }))

    scheduleAfterResponse("gorobo-order-post", async () => {
      await Promise.allSettled([
        notifyDevices("New Go RoBo order"),
        dispatchOrderCameNotifications({
          id: placed.id,
          tracking_number: placed.tracking_number,
          customer_name: placed.customer_name,
          customer_email: safeEmail || undefined,
          phone: placed.phone,
          delivery_mode: placed.delivery_mode,
          items: pricing.items,
          subtotal: pricing.subtotal,
          total: pricing.total,
          doorstep_address: addressString || null,
          maps_url: safeMapsUrl || null,
        }),
        isZohoCrmConfigured() ? syncOrderToZohoCrm(placed) : Promise.resolve(),
      ])
    })

    return jsonWithCors(
      req,
      {
        success: true,
        order: {
          id: placed.id,
          user_name: placed.customer_name,
          phone_number: placed.phone,
          items: formattedItems,
          subtotal: pricing.subtotal,
          discount: pricing.discountAmount,
          delivery_fee: pricing.deliveryFee,
          total: pricing.total,
          delivery_mode: placed.delivery_mode,
          maps_url: placed.maps_url,
          tracking_number: placed.tracking_number,
          status: placed.status,
          payment_status: placed.payment_status || "pending",
          created_at: placed.created_at,
          user_id: placed.user_id,
          customer_email: placed.customer_email,
        },
      },
      { status: 201 }
    )
  } catch (err: unknown) {
    console.error("[gorobo/orders] Error creating order:", err)
    if (err instanceof OrderStorageUnavailableError) {
      return jsonWithCors(req, { success: false, error: err.message }, { status: 503 })
    }
    return jsonWithCors(
      req,
      { success: false, error: "Failed to process order" },
      { status: 500 }
    )
  }
}

export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "gorobo-orders-list",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    if (!(await isAuthorizedAdminRequest(req))) {
      return jsonWithCors(
        req,
        { success: false, error: "Unauthorized: Operator authorization required to inspect orders" },
        { status: 401 }
      )
    }

    const orders = await fetchAllOrders()
    return jsonWithCors(req, {
      success: true,
      count: orders.length,
      orders,
    })
  } catch (err: unknown) {
    console.error("[gorobo/orders] Error listing orders:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to fetch orders" },
      { status: 500 }
    )
  }
}
