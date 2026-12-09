import { NextRequest } from "next/server"
import { getLiveProducts } from "@/lib/products-db"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, OPTIONS")
}

/**
 * Go-RoBo Live Catalog Items API
 * GET /api/gorobo/items
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "gorobo-items",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const { items, source } = await getLiveProducts()

    return jsonWithCors(
      req,
      {
        success: true,
        count: items.length,
        source,
        items,
      },
      {
        headers: {
          "Cache-Control":
            source === "postgres" || source === "supabase"
              ? "public, s-maxage=10, stale-while-revalidate=30"
              : "public, s-maxage=300, stale-while-revalidate=600",
          "X-Catalog-Source": source,
        },
      },
      "GET, OPTIONS"
    )
  } catch (err: unknown) {
    console.error("[gorobo/items] Failed to fetch items:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to retrieve catalog items" },
      { status: 500 },
      "GET, OPTIONS"
    )
  }
}
