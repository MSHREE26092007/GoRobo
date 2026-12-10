import { NextRequest } from "next/server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError, reverseGeocodeSchema } from "@/lib/validation"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, OPTIONS")
}

/**
 * Server-side reverse-geocoding proxy so browsers never directly connect to
 * third-party OpenStreetMap Nominatim endpoints (keeps strict CSP `connect-src`).
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "geocode-reverse",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  const { searchParams } = new URL(req.url)
  const parsed = reverseGeocodeSchema.safeParse({
    lat: searchParams.get("lat"),
    lng: searchParams.get("lng"),
  })

  if (!parsed.success) {
    return jsonWithCors(
      req,
      { error: formatZodError(parsed.error) },
      { status: 400 }
    )
  }

  const { lat, lng } = parsed.data

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      String(lat)
    )}&lon=${encodeURIComponent(String(lng))}&zoom=18&addressdetails=1`

    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Go-RoBo/1.0 (+https://gorobo.vercel.app)",
      },
      cache: "no-store",
    })

    if (!res.ok) {
      return jsonWithCors(
        req,
        { error: "Upstream geocoding unavailable" },
        { status: 502 }
      )
    }

    const data = await res.json()
    return jsonWithCors(req, {
      display_name: typeof data?.display_name === "string" ? data.display_name : "",
      address: data?.address || {},
    })
  } catch {
    return jsonWithCors(
      req,
      { error: "Failed to resolve coordinates" },
      { status: 502 }
    )
  }
}
