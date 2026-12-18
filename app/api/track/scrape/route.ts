import { NextRequest } from "next/server"
import { scrapeHyperlocalTracking } from "@/lib/hyperlocal-tracking"
import { findOrderByTracking, updateOrder } from "@/lib/orders-db"
import { resolveAndVerifySafeOutboundUrl } from "@/lib/security"
import { isAuthorizedAdminRequest } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError, trackScrapePostSchema } from "@/lib/validation"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

/**
 * Go-RoBo Hyper-Local Telemetry Scraper API
 * GET  /api/track/scrape?url=... (admin-only SSRF-guarded courier inspection)
 * POST /api/track/scrape         (admin-only courier tracking sync)
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "track-scrape-get",
    maxRequests: 20,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const urlParam = (req.nextUrl.searchParams.get("url") || req.nextUrl.searchParams.get("link") || "").trim()
    if (!urlParam) {
      return jsonWithCors(
        req,
        { success: false, error: "Please provide a valid courier tracking URL." },
        { status: 400 }
      )
    }

    // Strict SSRF defense (including DNS resolution check) even before auth check
    if (!(await resolveAndVerifySafeOutboundUrl(urlParam))) {
      return jsonWithCors(
        req,
        {
          success: false,
          tracking: { success: false, error: "Blocked unsafe URL target" },
          error: "Blocked unsafe URL target",
        },
        { status: 400 }
      )
    }

    if (!(await isAuthorizedAdminRequest(req))) {
      return jsonWithCors(
        req,
        { success: false, error: "Unauthorized: Operator authorization required for courier telemetry" },
        { status: 401 }
      )
    }

    const tracking = await scrapeHyperlocalTracking(urlParam)
    return jsonWithCors(req, { success: true, tracking })
  } catch (err: unknown) {
    console.error("[api/track/scrape GET] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to scrape tracking telemetry" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "track-scrape-post",
    maxRequests: 20,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    if (!(await isAuthorizedAdminRequest(req))) {
      return jsonWithCors(
        req,
        { success: false, error: "Unauthorized: Administrator authorization required" },
        { status: 401 }
      )
    }

    const rawBody = await req.json().catch(() => null)
    const parsed = trackScrapePostSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const { url: rawUrl, orderId } = parsed.data
    if (!(await resolveAndVerifySafeOutboundUrl(rawUrl))) {
      return jsonWithCors(
        req,
        { success: false, error: "Blocked unsafe courier URL" },
        { status: 400 }
      )
    }

    const tracking = await scrapeHyperlocalTracking(rawUrl)

    if (orderId && tracking.success) {
      const order = await findOrderByTracking(orderId)
      if (order) {
        const patch: {
          carrier?: string
          carrier_tracking_url?: string
          estimated_delivery?: string
          status?: "shipped" | "delivered"
        } = {
          carrier: tracking.carrierDisplayName,
          carrier_tracking_url: tracking.canonicalUrl,
          ...(tracking.eta ? { estimated_delivery: tracking.eta } : {}),
        }

        if (tracking.status === "delivered" && order.status !== "delivered") {
          patch.status = "delivered"
        } else if (
          order.status === "pending" ||
          order.status === "confirmed" ||
          order.status === "processing"
        ) {
          patch.status = "shipped"
        }

        await updateOrder(order.id, patch).catch(console.warn)
      }
    }

    return jsonWithCors(req, {
      success: true,
      tracking,
      syncedWithOrder: Boolean(orderId),
    })
  } catch (err: unknown) {
    console.error("[api/track/scrape POST] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to scrape tracking telemetry" },
      { status: 500 }
    )
  }
}
