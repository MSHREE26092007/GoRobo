import { NextRequest, NextResponse } from "next/server"
import { findOrderByTracking, STATUS_LABELS, STATUS_ORDER, OrderStatus } from "@/lib/orders-db"
import { deliveryETA, publicCode } from "@/lib/private-delivery"
import { maskPhone, maskCustomerName } from "@/lib/security"
import { isAuthorizedAdminRequest } from "@/lib/auth-server"

async function handleTrack(query: string) {
  const clean = query.trim()
  if (!/^[a-z0-9+() -]{1,120}$/i.test(clean)) {
    return NextResponse.json({ success: false, error: "Enter a Go RoBo order code or phone number." }, { status: 400 })
  }
  const order = await findOrderByTracking(clean)
  if (!order) return NextResponse.json({ success: false, error: "Order not found." }, { status: 404 })
  const status = order.status as OrderStatus
  const statusIndex = STATUS_ORDER.indexOf(status)
  const isCancelled = status === "cancelled"
  const code = publicCode(order)
  const url = order.carrier_tracking_url
  const eta = url && !isCancelled && status !== "delivered" ? await deliveryETA(url) : null
  const trackingResponse = {
    id: order.id,
    tracking_number: code,
    customer_name: maskCustomerName(order.customer_name),
    phone: maskPhone(order.phone),
    status: order.status,
    status_label: STATUS_LABELS[status] || order.status,
    status_index: isCancelled ? -1 : statusIndex,
    total_steps: STATUS_ORDER.length,
    is_completed: status === "delivered",
    is_cancelled: isCancelled,
    delivery_mode: order.delivery_mode,
    delivery_estimate: isCancelled ? "Cancelled" : status === "delivered" ? "Delivered"
      : url ? (eta ? "Estimated delivery: " + eta : "ETA unavailable") : "ETA unavailable",
    items: (order.items || []).map((it: any) => ({
      itemId: it.itemId,
      name: it.name || "Electronic Component",
      quantity: Number(it.quantity) || 1,
      unit_price: Number(it.price) || 0,
      total_price: (Number(it.price) || 0) * (Number(it.quantity) || 1),
    })),
    subtotal: order.subtotal,
    created_at: order.created_at,
    whatsapp_support_url: "https://wa.me/919150474495?text=" + encodeURIComponent(
      "Hello Go RoBo! Please update me about order " + (code || order.id)
    ),
  }
  return NextResponse.json({ success: true, tracking: trackingResponse }, { headers: { "Cache-Control": "private, no-store" } })
}


export async function GET(req: NextRequest) {
  try {
    const { guardApiRequest } = await import("@/lib/api-guard")
    const blocked = await guardApiRequest(req, {
      prefix: "track-get",
      maxRequests: 40,
      windowMs: 60_000,
    })
    if (blocked) return blocked

    const url = new URL(req.url)
    const code = (
      url.searchParams.get("code") ||
      url.searchParams.get("tracking") ||
      url.searchParams.get("tracking_number") ||
      url.searchParams.get("query") ||
      url.searchParams.get("q") ||
      url.searchParams.get("phone") ||
      url.searchParams.get("id") ||
      ""
    ).slice(0, 120)

    return await handleTrack(code)
  } catch (err: any) {
    console.error("[api/track GET] Error:", err)
    return NextResponse.json(
      { success: false, error: "Failed to process tracking request" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const { guardApiRequest } = await import("@/lib/api-guard")
    const blocked = await guardApiRequest(req, {
      prefix: "track-post",
      maxRequests: 40,
      windowMs: 60_000,
    })
    if (blocked) return blocked

    const body = await req.json().catch(() => ({}))

    if (body.url || body.link || body.action === "scrape") {
      if (!(await isAuthorizedAdminRequest(req))) {
        return NextResponse.json(
          { success: false, error: "Unauthorized: Operator authorization required" },
          { status: 401 }
        )
      }
      const eta = await deliveryETA(String(body.url || body.link || ""))
      return NextResponse.json({success:true, tracking:{eta: eta || "ETA unavailable"}})
    }

    const code = String(
      body.code || body.tracking || body.tracking_number || body.query || body.phone || body.orderId || body.id || ""
    ).slice(0, 120)

    return await handleTrack(code)
  } catch (err: any) {
    console.error("[api/track POST] Error:", err)
    return NextResponse.json(
      { success: false, error: "Failed to process tracking request" },
      { status: 500 }
    )
  }
}
