import { NextRequest, NextResponse } from "next/server"
import { findOrderByTracking, updateOrder, STATUS_LABELS, STATUS_ORDER, OrderStatus } from "@/lib/orders-db"
import { deliveryETA, publicCode } from "@/lib/private-delivery"
import { buildAllowlistedCourierUrl, scrapeHyperlocalTracking } from "@/lib/hyperlocal-tracking"
import { normalizeTrackingUrlInput } from "@/lib/orders-local"
import { isSafeOutboundUrl, maskPhone, maskCustomerName } from "@/lib/security"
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

  let directEta: string | null = null
  let scraped: Awaited<ReturnType<typeof scrapeHyperlocalTracking>> | null = null
  if (url && !isCancelled && status !== "delivered") {
    const [etaRes, scrapeRes] = await Promise.all([
      deliveryETA(url).catch(() => null),
      Promise.race([
        scrapeHyperlocalTracking(url).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
      ]),
    ])
    directEta = etaRes
    scraped = scrapeRes
  }

  const liveEta = directEta || scraped?.eta || null
  const resolvedEstimatedDelivery =
    isCancelled || status === "delivered" ? null : liveEta || order.estimated_delivery || null
  const resolvedEstimatedUpdatedAt = resolvedEstimatedDelivery
    ? order.estimated_delivery_updated_at || (liveEta ? new Date().toISOString() : null)
    : null
  const deliveryEstimateLabel = isCancelled
    ? "Cancelled"
    : status === "delivered"
    ? "Delivered"
    : resolvedEstimatedDelivery
    ? resolvedEstimatedDelivery.startsWith("Estimated delivery:")
      ? resolvedEstimatedDelivery
      : `Estimated delivery: ${resolvedEstimatedDelivery}`
    : "ETA unavailable"

  const sanitizedTelemetry =
    resolvedEstimatedDelivery || scraped?.isLive
      ? {
          success: true,
          carrier: "generic" as const,
          carrierDisplayName: "Go RoBo Express Dispatch",
          carrierBrandColor: "#10b981",
          carrierBadgeBg: "bg-emerald-950/80 border-emerald-400/40 text-emerald-300",
          status:
            scraped?.status ||
            (status === "delivered"
              ? "delivered"
              : status === "out_for_delivery"
              ? "out_for_delivery"
              : "assigned"),
          statusText:
            status === "delivered"
              ? "Delivered to Doorstep"
              : status === "out_for_delivery"
              ? "Rider En Route on Direct Corridor"
              : "Active Dispatch",
          eta: resolvedEstimatedDelivery || undefined,
          lastUpdated: resolvedEstimatedUpdatedAt || scraped?.lastUpdated || new Date().toISOString(),
          isLive: Boolean(liveEta || resolvedEstimatedDelivery),
        }
      : null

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
    estimated_delivery: resolvedEstimatedDelivery,
    estimated_delivery_updated_at: resolvedEstimatedUpdatedAt,
    delivery_estimate: deliveryEstimateLabel,
    carrier: "Go RoBo",
    carrier_tracking_url: null,
    notes: null,
    maps_url: null,
    hyperlocal_tracking: sanitizedTelemetry,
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
      const targetUrl = normalizeTrackingUrlInput(String(body.url || body.link || ""))
      if (!targetUrl || !isSafeOutboundUrl(targetUrl, { allowOnlyCouriers: true }) || !buildAllowlistedCourierUrl(targetUrl)) {
        return NextResponse.json({ success: false, error: "Invalid or unsafe courier URL" }, { status: 400 })
      }
      const [directEta, scraped] = await Promise.all([
        deliveryETA(targetUrl).catch(() => null),
        scrapeHyperlocalTracking(targetUrl).catch(() => null),
      ])
      const eta = directEta || scraped?.eta || null
      if (body.orderId && (eta || scraped?.success)) {
        const order = await findOrderByTracking(String(body.orderId))
        if (order) {
          const patch: {
            carrier?: string
            carrier_tracking_url?: string
            estimated_delivery?: string
            status?: "delivered"
          } = {
            carrier: scraped?.carrierDisplayName || "Porter Hyper-Local Express",
            carrier_tracking_url: scraped?.canonicalUrl || targetUrl,
            ...(eta ? { estimated_delivery: eta } : {}),
          }
          if (scraped?.status === "delivered" && order.status !== "delivered") {
            patch.status = "delivered"
          }
          await updateOrder(order.id, patch).catch(console.warn)
        }
      }
      return NextResponse.json({
        success: true,
        tracking: {
          eta: eta || "ETA unavailable",
          carrierDisplayName: scraped?.carrierDisplayName || "Go RoBo Express Dispatch",
          status: scraped?.status || "unknown",
          statusText: scraped?.statusText || "Courier link verified (time-only mode)",
          isLive: Boolean(eta) || Boolean(scraped?.isLive),
          lastUpdated: scraped?.lastUpdated || new Date().toISOString(),
        },
      })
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
