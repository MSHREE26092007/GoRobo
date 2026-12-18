import { NextRequest, NextResponse } from "next/server"
import { findOrderByTracking, updateOrder, STATUS_LABELS, STATUS_ORDER, OrderStatus } from "@/lib/orders-db"
import {
  scrapeHyperlocalTracking,
  detectCarrier,
  extractUrlFromText,
  type HyperlocalTrackingResult,
} from "@/lib/hyperlocal-tracking"
import { maskPhone, maskCustomerName } from "@/lib/security"
import { isAuthorizedAdminRequest } from "@/lib/auth-server"
import { sanitizePublicTrackingNumber } from "@/lib/orders-local"

/**
 * Go RoBo Backend Order Tracking API
 *
 * GET  /api/track?code=GRB-XXXX     (or ?query=..., ?phone=..., ?id=..., or direct Porter/Rapido link)
 * POST /api/track                   Body: { code: "GRB-XXXX" }
 *
 * Returns live order tracking status, timeline progress, delivery estimates,
 * carrier information, item breakdown, and support links directly from Supabase,
 * with real-time Porter & Rapido live courier telemetry scraping.
 */

function getDeliveryEstimate(mode?: string): string {
  switch (mode) {
    case "buzz":
      return "⚡ Same-Day Express (2–4 hours in Chennai)"
    case "bolt":
      return "🚀 Ultra-Fast Priority (Next-Day All-India)"
    case "normal":
    default:
      return "📦 Standard Courier (2–4 business days)"
  }
}

function getCarrierUrl(carrier?: string | null, trackingNumber?: string | null): string | null {
  if (!trackingNumber && !carrier) return null
  const num = (trackingNumber || "").trim()
  if (num.startsWith("http://") || num.startsWith("https://")) {
    return num
  }

  const c = (carrier || "").toLowerCase()
  if (c.includes("porter")) {
    return num ? `https://web.porter.in/track?orderId=${encodeURIComponent(num)}` : "https://porter.in"
  }
  if (c.includes("rapido")) {
    return num ? `https://track.rapido.bike/${encodeURIComponent(num)}` : "https://rapido.bike"
  }
  if (c.includes("bluedart")) {
    return `https://www.bluedart.com/tracking?trackNumber=${encodeURIComponent(num)}`
  }
  if (c.includes("dtdc")) {
    return `https://www.dtdc.in/tracking/shipment-tracking.asp?strCntno=${encodeURIComponent(num)}`
  }
  if (c.includes("delhivery")) {
    return `https://www.delhivery.com/track/package/${encodeURIComponent(num)}`
  }
  if (c.includes("india post") || c.includes("speed post")) {
    return `https://www.indiapost.gov.in/_layouts/15/dpt.cept.tracking/trackconsignment.aspx`
  }
  return null
}

async function handleTrack(searchQuery: string, req?: NextRequest) {
  if (!searchQuery || !searchQuery.trim()) {
    return NextResponse.json(
      { success: false, error: "Please provide a valid tracking number, order ID, phone number, or Porter/Rapido link." },
      { status: 400 }
    )
  }

  const clean = searchQuery.trim()

  // 1. Direct Hyper-Local Link Detection (e.g. user pasted https://prtr.in/... or https://rapido.link/...)
  const directCarrier = detectCarrier(clean)
  if (clean.startsWith("http://") || clean.startsWith("https://") || directCarrier === "porter" || directCarrier === "rapido" || directCarrier === "dunzo") {
    try {
      const liveTelemetry = await scrapeHyperlocalTracking(clean)
      if (liveTelemetry.success) {
        return NextResponse.json({
          success: true,
          tracking: {
            id: liveTelemetry.trackingId || "LIVE-DISPATCH",
            tracking_number: liveTelemetry.trackingId || "LIVE-RADAR",
            customer_name: "Customer Consignment",
            phone: "+91 91504 74495",
            status: liveTelemetry.status === "delivered" ? "delivered" : "out_for_delivery",
            status_label: liveTelemetry.statusText,
            status_index: liveTelemetry.status === "delivered" ? 5 : 4,
            total_steps: STATUS_ORDER.length,
            is_completed: liveTelemetry.status === "delivered",
            is_cancelled: liveTelemetry.status === "cancelled",
            delivery_mode: "buzz",
            estimated_delivery: liveTelemetry.eta || null,
            estimated_delivery_updated_at: liveTelemetry.eta ? liveTelemetry.lastUpdated : null,
            delivery_estimate: liveTelemetry.eta || null,
            carrier: "Go RoBo Express Dispatch",
            carrier_tracking_url: null,
            notes: "Direct hyperlocal dispatch in transit",
            maps_url: null,
            items: [],
            subtotal: 0,
            created_at: liveTelemetry.lastUpdated,
            whatsapp_support_url: `https://wa.me/919150474495?text=${encodeURIComponent(
              `Hello Go RoBo! I am checking live tracking for my order.`
            )}`,
            hyperlocal_tracking: {
              success: true,
              carrier: "generic" as const,
              carrierDisplayName: "Go RoBo Express Dispatch",
              carrierBrandColor: "#10b981",
              carrierBadgeBg: "bg-emerald-950/80 border-emerald-400/40 text-emerald-300",
              status: liveTelemetry.status,
              statusText: liveTelemetry.statusText,
              eta: liveTelemetry.eta,
              lastUpdated: liveTelemetry.lastUpdated,
              isLive: liveTelemetry.isLive,
              rawUrl: undefined,
              canonicalUrl: undefined,
              trackingId: undefined,
            },
          },
        })
      }
    } catch (err) {
      console.warn("[api/track] Direct hyper-local tracking notice:", err)
    }
  }

  // 2. Normal Order Database Lookup
  const order = await findOrderByTracking(clean)

  if (!order) {
    return NextResponse.json(
      {
        success: false,
        error: `No order found for "${clean}". Please verify your tracking code (e.g. GRB-XXXX), mobile number, or courier link.`,
      },
      { status: 404 }
    )
  }

  const status = order.status as OrderStatus
  const statusIndex = STATUS_ORDER.indexOf(status)
  const isCancelled = status === "cancelled"
  let carrierUrl = getCarrierUrl(order.carrier, order.tracking_number)

  // 3. Check for embedded Hyper-Local link (Porter / Rapido / Dunzo) in order data
  let liveTelemetry: HyperlocalTrackingResult | null = null
  const possibleTrackingUrl =
    (order as any).carrier_tracking_url ||
    extractUrlFromText(order.tracking_number || "") ||
    extractUrlFromText(order.carrier || "") ||
    extractUrlFromText(order.notes || "") ||
    extractUrlFromText(order.maps_url || "")

  if (possibleTrackingUrl && (possibleTrackingUrl.includes("prtr.in") || possibleTrackingUrl.includes("porter.in") || possibleTrackingUrl.includes("rapido.") || possibleTrackingUrl.includes("rpd.link") || possibleTrackingUrl.includes("dunzo."))) {
    try {
      liveTelemetry = await scrapeHyperlocalTracking(possibleTrackingUrl)
      if (liveTelemetry.success) {
        carrierUrl = liveTelemetry.canonicalUrl
      }
    } catch (err) {
      console.warn("[api/track] Order hyper-local telemetry notice:", err)
    }
  }

  const isAdmin = req ? await isAuthorizedAdminRequest(req) : false

  // Sanitize telemetry for customer view:
  // Strictly hide raw Porter links, driver phone/vehicle plate/driver GPS coords, and supplier pickup location.
  // Only the ETA time, status workflow, and sanitized status text are provided to the customer.
  const sanitizedTelemetry = liveTelemetry ? {
    success: true,
    carrier: "generic" as const,
    carrierDisplayName: "Go RoBo Express Dispatch",
    carrierBrandColor: "#10b981",
    carrierBadgeBg: "bg-emerald-950/80 border-emerald-400/40 text-emerald-300",
    status: liveTelemetry.status,
    statusText: liveTelemetry.status === "delivered"
      ? "Delivered to Doorstep"
      : liveTelemetry.status === "out_for_delivery" || liveTelemetry.status === "arriving"
      ? "Rider En Route on Direct Corridor"
      : liveTelemetry.status === "at_pickup" || liveTelemetry.status === "picked_up"
      ? "Package Collected & Departing Hub"
      : liveTelemetry.status === "assigned" || liveTelemetry.status === "heading_to_pickup"
      ? "Assigning Hyperlocal Rider"
      : liveTelemetry.statusText || "Processing Dispatch",
    eta: liveTelemetry.eta || undefined,
    lastUpdated: liveTelemetry.lastUpdated,
    isLive: liveTelemetry.isLive,
    // Admin-only fields strictly omitted for customer privacy (never exposes maps, from/to locations, or driver PII):
    rawUrl: isAdmin ? liveTelemetry.rawUrl : undefined,
    canonicalUrl: isAdmin ? liveTelemetry.canonicalUrl : undefined,
    trackingId: isAdmin ? liveTelemetry.trackingId : undefined,
  } : null

  const resolvedEstimatedDelivery = order.estimated_delivery || liveTelemetry?.eta || null

  const trackingResponse = {
    id: order.id,
    tracking_number: isAdmin
      ? order.tracking_number
      : sanitizePublicTrackingNumber(order.tracking_number, order.id),
    customer_name: isAdmin ? order.customer_name : maskCustomerName(order.customer_name),
    phone: isAdmin ? order.phone : maskPhone(order.phone),
    status: order.status,
    status_label: STATUS_LABELS[status] || order.status,
    status_index: isCancelled ? -1 : statusIndex,
    total_steps: STATUS_ORDER.length,
    is_completed: status === "delivered",
    is_cancelled: isCancelled,
    delivery_mode: order.delivery_mode,
    estimated_delivery: resolvedEstimatedDelivery,
    estimated_delivery_updated_at:
      order.estimated_delivery_updated_at || (liveTelemetry?.eta ? liveTelemetry.lastUpdated : null),
    delivery_estimate: resolvedEstimatedDelivery,
    delivery_mode_label: getDeliveryEstimate(order.delivery_mode),
    carrier: "Go RoBo Express Dispatch",
    carrier_tracking_url: isAdmin ? carrierUrl : null,
    notes: isAdmin ? order.notes : null,
    maps_url: isAdmin ? order.maps_url : null,
    items: (order.items || []).map((it: any) => ({
      itemId: it.itemId,
      name: it.name || "Electronic Component",
      quantity: Number(it.quantity) || 1,
      unit_price: Number(it.price) || 0,
      total_price: (Number(it.price) || 0) * (Number(it.quantity) || 1),
    })),
    subtotal: order.subtotal,
    address: isAdmin ? order.doorstep_address || (order as any).address || null : null,
    created_at: order.created_at,
    whatsapp_support_url: `https://wa.me/919150474495?text=${encodeURIComponent(
      `Hello Go RoBo! I would like an update on my Order #${order.tracking_number || order.id.slice(0, 8)} (${
        isAdmin ? order.customer_name : maskCustomerName(order.customer_name)
      })`
    )}`,
    hyperlocal_tracking: sanitizedTelemetry,
  }

  return NextResponse.json({
    success: true,
    tracking: trackingResponse,
  })
}

export async function GET(req: NextRequest) {
  try {
    const { resolveAndVerifySafeOutboundUrl } = await import("@/lib/security")
    const { guardApiRequest } = await import("@/lib/api-guard")
    const blocked = await guardApiRequest(req, {
      prefix: "track-get",
      maxRequests: 40,
      windowMs: 60_000,
    })
    if (blocked) return blocked

    const url = new URL(req.url)
    const targetUrl = url.searchParams.get("url") || url.searchParams.get("link")
    if (targetUrl) {
      if (!(await resolveAndVerifySafeOutboundUrl(targetUrl))) {
        return NextResponse.json({ success: false, error: "Blocked unsafe URL target" }, { status: 400 })
      }
      if (!(await isAuthorizedAdminRequest(req))) {
        return NextResponse.json(
          { success: false, error: "Unauthorized: Operator authorization required" },
          { status: 401 }
        )
      }
      const tracking = await scrapeHyperlocalTracking(targetUrl)
      return NextResponse.json({ success: true, tracking })
    }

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

    return await handleTrack(code, req)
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
    const { isSafeOutboundUrl } = await import("@/lib/security")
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
      const targetUrl = String(body.url || body.link || "").trim()
      if (!targetUrl || !isSafeOutboundUrl(targetUrl)) {
        return NextResponse.json({ success: false, error: "Invalid or unsafe courier URL" }, { status: 400 })
      }
      const tracking = await scrapeHyperlocalTracking(targetUrl)
      if (body.orderId && tracking.success) {
        const order = await findOrderByTracking(String(body.orderId))
        if (order) {
          const patch: {
            carrier?: string
            carrier_tracking_url?: string
            estimated_delivery?: string
            status?: "delivered"
          } = {
            carrier: tracking.carrierDisplayName,
            carrier_tracking_url: tracking.canonicalUrl,
            ...(tracking.eta ? { estimated_delivery: tracking.eta } : {}),
          }
          if (tracking.status === "delivered" && order.status !== "delivered") {
            patch.status = "delivered"
          }
          await updateOrder(order.id, patch).catch(console.warn)
        }
      }
      return NextResponse.json({ success: true, tracking })
    }

    const code = String(
      body.code || body.tracking || body.tracking_number || body.query || body.phone || body.orderId || body.id || ""
    ).slice(0, 120)

    return await handleTrack(code, req)
  } catch (err: any) {
    console.error("[api/track POST] Error:", err)
    return NextResponse.json(
      { success: false, error: "Failed to process tracking request" },
      { status: 500 }
    )
  }
}
