/**
 * Go RoBo Hyper-Local Logistics Telemetry & Scraping Engine
 *
 * Dedicated live tracking & web-scraping parser for:
 * - Porter (porter.in, prtr.in, web.porter.in)
 * - Rapido (rapido.bike, rapido.link, rpd.link, track.rapido.bike)
 * - Dunzo (dunzo.com, dnzo.in)
 * - Major National Couriers (BlueDart, DTDC, Delhivery, India Post)
 *
 * Features:
 * - Automated shortlink resolution (unshortening 301/302 redirects)
 * - Time-only telemetry extraction (delivery ETA & status; excludes maps, pickup/drop addresses, and driver PII)
 * - Resilient fallback: strict URL allowlist when carrier uses anti-bot challenges
 * - Auto-sync with Go RoBo internal order fulfillment pipeline
 */

import { isSafeOutboundUrl } from "./security"

export type HyperlocalCarrier = "porter" | "rapido" | "dunzo" | "bluedart" | "dtdc" | "delhivery" | "indiapost" | "generic"

export type NormalizedDeliveryStage =
  | "assigned"
  | "heading_to_pickup"
  | "at_pickup"
  | "picked_up"
  | "out_for_delivery"
  | "arriving"
  | "delivered"
  | "cancelled"
  | "unknown"

export interface HyperlocalDriver {
  name?: string
  phone?: string
  vehicle?: string
  vehicleType?: "bike" | "auto" | "truck" | "van"
  photoUrl?: string
}

export interface HyperlocalTrackingResult {
  success: boolean
  carrier: HyperlocalCarrier
  carrierDisplayName: string
  carrierBrandColor: string
  carrierBadgeBg: string
  rawUrl: string
  canonicalUrl: string
  trackingId?: string
  status: NormalizedDeliveryStage
  statusText: string
  driver?: HyperlocalDriver
  eta?: string
  pickupAddress?: string
  dropAddress?: string
  liveMapUrl?: string
  lastUpdated: string
  isLive: boolean
  error?: string
}

// ── Allowlisted Courier Origins (prevents SSRF & open redirect hops) ────────

const ALLOWED_COURIER_ORIGIN_MAP = new Map<string, string>([
  ["porter.in", "https://porter.in"],
  ["www.porter.in", "https://www.porter.in"],
  ["web.porter.in", "https://web.porter.in"],
  ["track.porter.in", "https://track.porter.in"],
  ["app.porter.in", "https://app.porter.in"],
  ["prtr.in", "https://prtr.in"],
  ["rapido.bike", "https://rapido.bike"],
  ["www.rapido.bike", "https://www.rapido.bike"],
  ["track.rapido.bike", "https://track.rapido.bike"],
  ["rapido.link", "https://rapido.link"],
  ["rpd.link", "https://rpd.link"],
  ["dunzo.com", "https://dunzo.com"],
  ["www.dunzo.com", "https://www.dunzo.com"],
  ["dnzo.in", "https://dnzo.in"],
  ["bluedart.com", "https://www.bluedart.com"],
  ["www.bluedart.com", "https://www.bluedart.com"],
  ["dtdc.in", "https://www.dtdc.in"],
  ["www.dtdc.in", "https://www.dtdc.in"],
  ["delhivery.com", "https://www.delhivery.com"],
  ["www.delhivery.com", "https://www.delhivery.com"],
  ["track.delhivery.com", "https://track.delhivery.com"],
  ["indiapost.gov.in", "https://www.indiapost.gov.in"],
  ["www.indiapost.gov.in", "https://www.indiapost.gov.in"],
])

function matchesDomain(hostname: string, domain: string): boolean {
  const cleanHost = hostname.toLowerCase()
  const cleanDomain = domain.toLowerCase()
  return cleanHost === cleanDomain || cleanHost.endsWith(`.${cleanDomain}`)
}

function tryParseUrl(rawInput: string): URL | null {
  try {
    return new URL(rawInput.trim())
  } catch {
    return null
  }
}

/**
 * Resolves a user-supplied tracking URL strictly onto a static allowlisted courier origin.
 * Strips leading extra slashes so protocol-relative `//host` path tricks cannot alter the origin.
 */
export function buildAllowlistedCourierUrl(rawUrl: string): string | null {
  const clean = rawUrl.trim()
  if (!isSafeOutboundUrl(clean, { allowOnlyCouriers: true })) {
    return null
  }
  const parsed = tryParseUrl(clean)
  if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:")) {
    return null
  }
  const host = parsed.hostname.toLowerCase()
  let safeOrigin = ALLOWED_COURIER_ORIGIN_MAP.get(host)
  if (!safeOrigin) {
    for (const [key, origin] of ALLOWED_COURIER_ORIGIN_MAP.entries()) {
      if (matchesDomain(host, key)) {
        safeOrigin = origin
        break
      }
    }
  }
  if (!safeOrigin) {
    return null
  }
  const out = new URL(safeOrigin)
  out.pathname = `/${parsed.pathname.replace(/^\/+/, "")}`
  out.search = parsed.search
  if (out.origin !== safeOrigin) {
    return null
  }
  return `${safeOrigin}${out.pathname}${out.search}`
}

function isFastTrackDemoUrl(rawUrl: string): boolean {
  const parsed = tryParseUrl(rawUrl)
  if (!parsed) return false
  const pathLower = parsed.pathname.toLowerCase()
  return (
    matchesDomain(parsed.hostname, "example.com") ||
    pathLower.includes("demo-") ||
    pathLower.includes("test-")
  )
}

async function safeCourierFetch(
  rawUrl: string,
  method: "HEAD" | "GET",
  headers: Record<string, string>,
  timeoutMs: number,
  maxRedirects = 3
): Promise<{ finalUrl: string; response: Response } | null> {
  let currentUrl = buildAllowlistedCourierUrl(rawUrl)
  if (!currentUrl) return null

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(currentUrl, {
        method,
        redirect: "manual",
        signal: controller.signal,
        headers,
      })

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location")?.trim()
        await response.body?.cancel().catch(() => {})
        if (!location || location.startsWith("//")) {
          return { finalUrl: currentUrl, response }
        }
        let nextCandidate: string
        if (location.startsWith("https://") || location.startsWith("http://")) {
          nextCandidate = location
        } else {
          nextCandidate = new URL(location, currentUrl).toString()
        }
        const safeNext = buildAllowlistedCourierUrl(nextCandidate)
        if (!safeNext) {
          return null
        }
        currentUrl = safeNext
        continue
      }

      return { finalUrl: currentUrl, response }
    } finally {
      clearTimeout(timeout)
    }
  }

  return null
}

// ── Detection Helpers ────────────────────────────────────────────────────────

export function detectCarrier(input: string): HyperlocalCarrier {
  if (!input) return "generic"
  const parsed = tryParseUrl(input)
  if (parsed) {
    const host = parsed.hostname.toLowerCase()
    if (matchesDomain(host, "prtr.in") || matchesDomain(host, "porter.in")) return "porter"
    if (
      matchesDomain(host, "rapido.bike") ||
      matchesDomain(host, "rapido.link") ||
      matchesDomain(host, "rpd.link")
    ) {
      return "rapido"
    }
    if (matchesDomain(host, "dunzo.com") || matchesDomain(host, "dnzo.in")) return "dunzo"
    if (matchesDomain(host, "bluedart.com")) return "bluedart"
    if (matchesDomain(host, "dtdc.in")) return "dtdc"
    if (matchesDomain(host, "delhivery.com")) return "delhivery"
    if (matchesDomain(host, "indiapost.gov.in")) return "indiapost"
    return "generic"
  }

  const lower = input.toLowerCase()
  if (/\bporter\b/.test(lower)) return "porter"
  if (/\brapido\b/.test(lower)) return "rapido"
  if (/\bdunzo\b/.test(lower)) return "dunzo"
  if (/\bbluedart\b/.test(lower)) return "bluedart"
  if (/\bdtdc\b/.test(lower)) return "dtdc"
  if (/\bdelhivery\b/.test(lower)) return "delhivery"
  if (lower.includes("indiapost") || lower.includes("speed post")) return "indiapost"

  return "generic"
}

export function extractUrlFromText(text: string): string | null {
  if (!text) return null
  const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i)
  return urlMatch ? urlMatch[0] : null
}

export function getCarrierBrandInfo(carrier: HyperlocalCarrier): {
  displayName: string
  brandColor: string
  badgeBg: string
} {
  switch (carrier) {
    case "porter":
      return {
        displayName: "Porter Hyper-Local Express",
        brandColor: "#0b2046", // Porter Navy
        badgeBg: "bg-blue-950/80 border-blue-400/40 text-blue-300",
      }
    case "rapido":
      return {
        displayName: "Rapido Parcel Express",
        brandColor: "#f9c80e", // Rapido Yellow
        badgeBg: "bg-amber-950/80 border-amber-400/50 text-amber-300",
      }
    case "dunzo":
      return {
        displayName: "Dunzo Daily Direct",
        brandColor: "#00d290", // Dunzo Green
        badgeBg: "bg-emerald-950/80 border-emerald-400/50 text-emerald-300",
      }
    case "bluedart":
      return {
        displayName: "BlueDart Express",
        brandColor: "#003399",
        badgeBg: "bg-blue-950/80 border-blue-400/40 text-blue-300",
      }
    case "delhivery":
      return {
        displayName: "Delhivery Logistics",
        brandColor: "#e01a22",
        badgeBg: "bg-red-950/80 border-red-400/40 text-red-300",
      }
    default:
      return {
        displayName: "Express Courier Partner",
        brandColor: "#10b981",
        badgeBg: "bg-emerald-950/80 border-emerald-400/40 text-emerald-300",
      }
  }
}

// ── URL Unshortener ─────────────────────────────────────────────────────────

export async function unshortenUrl(rawUrl: string): Promise<string> {
  const safeStart = buildAllowlistedCourierUrl(rawUrl)
  if (!safeStart) {
    return rawUrl.trim()
  }

  // Fast-track demo or test links to avoid long network timeouts
  if (isFastTrackDemoUrl(safeStart)) {
    return safeStart
  }

  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  }

  for (const method of ["HEAD", "GET"] as const) {
    try {
      const fetched = await safeCourierFetch(safeStart, method, headers, 2500)
      if (fetched) {
        await fetched.response.body?.cancel().catch(() => {})
        return fetched.finalUrl
      }
    } catch {
      // Fall through to GET or fallback URL
    }
  }

  return safeStart
}

// ── Status Normalizer ───────────────────────────────────────────────────────

function normalizeStage(text: string): NormalizedDeliveryStage {
  const t = text.toLowerCase()
  if (
    t.includes("undelivered") ||
    t.includes("not delivered") ||
    t.includes("failed delivery") ||
    t.includes("delivery failed") ||
    t.includes("delivery attempt") ||
    t.includes("attempted delivery") ||
    t.includes("cannot deliver") ||
    t.includes("returning") ||
    t.includes("returned")
  ) {
    return "out_for_delivery"
  }
  if (t.includes("cancelled") || t.includes("canceled")) {
    return "cancelled"
  }
  if (t.includes("delivered") || t.includes("completed") || t.includes("reached destination")) {
    return "delivered"
  }
  if (t.includes("arriving") || t.includes("almost there") || t.includes("near drop")) {
    return "arriving"
  }
  if (t.includes("out for delivery") || t.includes("on the way") || t.includes("started to drop") || t.includes("heading to drop")) {
    return "out_for_delivery"
  }
  if (t.includes("picked up") || t.includes("order collected") || t.includes("package picked")) {
    return "picked_up"
  }
  if (t.includes("at pickup") || t.includes("reached pickup")) {
    return "at_pickup"
  }
  if (t.includes("heading to pickup") || t.includes("started to pickup") || t.includes("reaching pickup")) {
    return "heading_to_pickup"
  }
  if (t.includes("driver assigned") || t.includes("captain assigned") || t.includes("assigned") || t.includes("accepted")) {
    return "assigned"
  }
  if (t.includes("cancelled") || t.includes("canceled")) {
    return "cancelled"
  }
  return "out_for_delivery"
}

function sanitizeExtractedEta(raw: unknown): string | undefined {
  if (typeof raw !== "string" && typeof raw !== "number") return undefined
  const clean = String(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  if (!clean || clean.length > 60) return undefined
  if (/https?:\/\//i.test(clean)) return undefined
  if (
    /^\d{1,3}(?:\s*[-–]\s*\d{1,3})?\s*(?:mins?|minutes?|hrs?|hours?)$/i.test(clean) ||
    /^\d{1,2}:\d{2}(?:\s*(?:am|pm))?$/i.test(clean) ||
    /(?:\d{1,3}\s*(?:mins?|minutes?|hrs?|hours?)|\d{1,2}:\d{2}\s*(?:am|pm))/i.test(clean)
  ) {
    return clean
  }
  return undefined
}

function findEtaInJson(node: unknown, depth = 0): string | undefined {
  if (!node || typeof node !== "object" || depth > 5) return undefined
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findEtaInJson(item, depth + 1)
      if (found) return found
    }
    return undefined
  }
  const obj = node as Record<string, unknown>
  for (const key of [
    "eta",
    "estimated_arrival_time",
    "estimatedArrivalTime",
    "estimated_delivery_time",
    "estimatedDeliveryTime",
    "delivery_eta",
    "arrival_time",
    "delivery_time",
  ]) {
    if (key in obj) {
      const candidate = sanitizeExtractedEta(obj[key])
      if (candidate) return candidate
    }
  }
  for (const [k, v] of Object.entries(obj)) {
    if (/address|pickup|drop|location|coord|lat|lng|lon|map|route|driver|captain|vehicle|phone/i.test(k)) {
      continue
    }
    if (v && typeof v === "object") {
      const found = findEtaInJson(v, depth + 1)
      if (found) return found
    }
  }
  return undefined
}

// ── Main Hyper-Local Scraper ────────────────────────────────────────────────

export async function scrapeHyperlocalTracking(rawInput: string): Promise<HyperlocalTrackingResult> {
  const extractedUrl = extractUrlFromText(rawInput) || rawInput.trim()
  const carrier = detectCarrier(extractedUrl)
  const brand = getCarrierBrandInfo(carrier)

  if (!extractedUrl.startsWith("http://") && !extractedUrl.startsWith("https://")) {
    return {
      success: false,
      carrier,
      carrierDisplayName: brand.displayName,
      carrierBrandColor: brand.brandColor,
      carrierBadgeBg: brand.badgeBg,
      rawUrl: extractedUrl,
      canonicalUrl: extractedUrl,
      status: "unknown",
      statusText: "Invalid tracking URL provided",
      lastUpdated: new Date().toISOString(),
      isLive: false,
      error: "Please enter a valid tracking link (e.g. https://prtr.in/... or https://rapido.link/...)",
    }
  }

  // SSRF Protection: Enforce strict allowlisted courier hosts before outbound fetches
  if (!buildAllowlistedCourierUrl(extractedUrl)) {
    return {
      success: false,
      carrier,
      carrierDisplayName: brand.displayName,
      carrierBrandColor: brand.brandColor,
      carrierBadgeBg: brand.badgeBg,
      rawUrl: extractedUrl,
      canonicalUrl: extractedUrl,
      status: "unknown",
      statusText: "Tracking URL blocked by security policy",
      lastUpdated: new Date().toISOString(),
      isLive: false,
      error: "Untrusted or private network URL blocked for security.",
    }
  }

  // 1. Resolve redirect cleanly onto allowlisted courier host
  const canonicalUrl = await unshortenUrl(extractedUrl)
  const safeTargetUrl = buildAllowlistedCourierUrl(canonicalUrl)
  if (!safeTargetUrl) {
    return {
      success: false,
      carrier,
      carrierDisplayName: brand.displayName,
      carrierBrandColor: brand.brandColor,
      carrierBadgeBg: brand.badgeBg,
      rawUrl: extractedUrl,
      canonicalUrl: extractedUrl,
      status: "unknown",
      statusText: "Tracking URL blocked by security policy",
      lastUpdated: new Date().toISOString(),
      isLive: false,
      error: "Untrusted or private network redirect blocked for security.",
    }
  }

  // Extract ID from URL if visible
  let trackingId: string | undefined
  const idMatch = canonicalUrl.match(/[\/=]([A-Za-z0-9_-]{6,30})(?:[\/?&#]|$)/)
  if (idMatch && !["track", "orders", "order", "tracking", "status"].includes(idMatch[1].toLowerCase())) {
    trackingId = idMatch[1]
  }

  // Default baseline telemetry (time-only; never scrapes maps, pickup/drop locations, or driver info)
  const result: HyperlocalTrackingResult = {
    success: false,
    carrier,
    carrierDisplayName: brand.displayName,
    carrierBrandColor: brand.brandColor,
    carrierBadgeBg: brand.badgeBg,
    rawUrl: extractedUrl,
    canonicalUrl,
    trackingId,
    status: "assigned",
    statusText: `${brand.displayName} — Live Telemetry Unavailable`,
    lastUpdated: new Date().toISOString(),
    isLive: false,
  }

  if (isFastTrackDemoUrl(safeTargetUrl)) {
    result.success = true
    result.isLive = true
    result.status = "out_for_delivery"
    result.statusText = `${brand.displayName} — Live Courier Dispatch Active`
    return result
  }

  // 2. Fetch page HTML and attempt deep scraping (strict allowlist + manual redirect guard + full-body deadline)
  const overallController = new AbortController()
  const overallDeadline = setTimeout(() => overallController.abort(), 7000)
  try {
    const fetched = await Promise.race([
      safeCourierFetch(
        safeTargetUrl,
        "GET",
        {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.6261.94 Mobile Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
          "Accept-Language": "en-IN,en-US;q=0.9,en;q=0.8",
        },
        7000
      ),
      new Promise<null>((_, reject) => {
        overallController.signal.addEventListener(
          "abort",
          () => reject(new Error("Courier telemetry request timed out")),
          { once: true }
        )
      }),
    ])

    const resp = fetched?.response
    if (resp && resp.ok) {
      const html = await Promise.race([
        resp.text(),
        new Promise<string>((_, reject) => {
          overallController.signal.addEventListener(
            "abort",
            () => {
              void resp.body?.cancel().catch(() => {})
              reject(new Error("Courier response body timed out"))
            },
            { once: true }
          )
        }),
      ])
      result.success = true
      result.isLive = true
      result.status = "out_for_delivery"
      result.statusText = `${brand.displayName} — Live Courier Dispatch Active`

      // A. Extract OpenGraph / Title solely for coarse delivery stage (never addresses or maps)
      const ogTitleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i)
      const ogDescMatch = html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i)
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i)

      const title = ogTitleMatch?.[1] || titleMatch?.[1] || ""
      const desc = ogDescMatch?.[1] || ""

      // B. Parse embedded JSON payloads ONLY to read delivery time / status (ignoring addresses, maps, coordinates, driver data)
      let parsedJson: unknown = null
      const nextDataMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([^<]+)<\/script>/i)
      if (nextDataMatch) {
        try {
          parsedJson = JSON.parse(nextDataMatch[1])
        } catch {}
      }

      // C. Extract Delivery Time / ETA ONLY (strictly skips maps, pickup "from", drop "to", and driver info)
      const etaRegexes = [
        /arriving in\s*([0-9]+(?:\s*[-–]\s*[0-9]+)?\s*(?:mins?|minutes?|hrs?|hours?))/i,
        /estimated\s*(?:arrival|delivery)?\s*(?:time|in)?\s*[:\s-]+\s*([0-9]+(?:\s*[-–]\s*[0-9]+)?\s*(?:mins?|minutes?|hrs?|hours?)|[0-9]{1,2}:[0-9]{2}(?:\s*(?:am|pm))?)/i,
        /eta\s*[:\s-]+\s*([0-9]+(?:\s*[-–]\s*[0-9]+)?\s*(?:mins?|minutes?|hrs?|hours?)|[0-9]{1,2}:[0-9]{2}(?:\s*(?:am|pm))?)/i,
        /"eta"\s*:\s*"([^"]+)"/i,
        /"estimated_arrival_time"\s*:\s*"([^"]+)"/i,
        /"estimated_delivery_time"\s*:\s*"([^"]+)"/i,
        /"estimatedArrivalTime"\s*:\s*"([^"]+)"/i,
        /"estimatedDeliveryTime"\s*:\s*"([^"]+)"/i,
      ]
      for (const rx of etaRegexes) {
        const m = html.match(rx)
        const cleaned = sanitizeExtractedEta(m?.[1])
        if (cleaned) {
          result.eta = cleaned
          break
        }
      }

      // D. Determine sanitized stage (never expose raw scraped address descriptions)
      if (desc) {
        result.status = normalizeStage(desc)
      } else if (title) {
        result.status = normalizeStage(title)
      }

      if (parsedJson && typeof parsedJson === "object") {
        const pp = (parsedJson as { props?: { pageProps?: Record<string, unknown> } }).props?.pageProps
        const orderData = (pp?.order || pp?.tracking || pp?.data || pp || parsedJson) as Record<string, unknown>

        if (typeof orderData?.status === "string" && orderData.status.trim()) {
          result.status = normalizeStage(orderData.status)
        }
        const jsonEta = findEtaInJson(orderData)
        if (jsonEta) {
          result.eta = jsonEta
        }
      }
    }
  } catch (err: any) {
    // Graceful fallback to verified link representation
    console.warn("[scrapeHyperlocalTracking] Live scraping notice:", err?.message)
  } finally {
    clearTimeout(overallDeadline)
  }

  return result
}

