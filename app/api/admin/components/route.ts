import { NextRequest } from "next/server"
import fs from "fs"
import path from "path"
import { getSupabaseAdmin } from "@/lib/supabase-server"
import { products as bundledProducts } from "@/lib/products"
import { invalidateLiveProductsCache } from "@/lib/products-db"
import {
  isPostgresConfigured,
  pgQueryAdminComponents,
  pgUpdateProduct,
} from "@/lib/postgres-db"
import { verifyAdminRequest } from "@/lib/security"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { adminComponentPatchSchema, formatZodError } from "@/lib/validation"

export const dynamic = "force-dynamic"

const CACHE_FILE = path.join(process.cwd(), "data", "products_cache.json")

interface ComponentItem {
  id: string
  name: string
  category: string
  description?: string
  price: number
  base_price?: number
  margin?: number
  image?: string
  inStock: boolean
}

function loadCachedComponents(): ComponentItem[] {
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CACHE_FILE, "utf-8"))
      if (parsed && Array.isArray(parsed.items)) {
        return parsed.items
      }
    }
  } catch {}
  return []
}

function saveCachedComponents(items: ComponentItem[]) {
  try {
    const dir = path.dirname(CACHE_FILE)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(CACHE_FILE, JSON.stringify({ items, cachedAt: Date.now() }), "utf-8")
  } catch {}
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, PATCH, OPTIONS")
}

/**
 * GET /api/admin/components (Admin-only component inventory management)
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-components-get",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  if (!verifyAdminRequest(req)) {
    return jsonWithCors(
      req,
      { success: false, error: "Unauthorized: Operator authorization required" },
      { status: 401 }
    )
  }

  try {
    const { searchParams } = new URL(req.url)
    const search = (searchParams.get("search") || "").trim().toLowerCase().slice(0, 120)
    const category = (searchParams.get("category") || "all").trim().slice(0, 80)
    const inStock = (searchParams.get("inStock") || "all").trim()
    const sortBy = (searchParams.get("sortBy") || "name-asc").trim()
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1)
    const limit = Math.max(1, Math.min(200, parseInt(searchParams.get("limit") || "50", 10) || 50))

    if (isPostgresConfigured()) {
      try {
        const result = await pgQueryAdminComponents({
          search,
          category,
          inStock,
          sortBy,
          page,
          limit,
        })
        if (result.totalAvailable > 0) {
          return jsonWithCors(req, {
            success: true,
            source: "postgres",
            ...result,
            page,
            limit,
          })
        }
      } catch (pgErr) {
        console.warn("[admin/components] Neon Postgres GET warning:", pgErr)
      }
    }

    let items = loadCachedComponents()

    if (items.length === 0) {
      try {
        const client = getSupabaseAdmin()
        const { data } = await client
          .from("gorobo_items")
          .select("id, name, category, description, price, base_price, margin, image, in_stock")
          .order("id", { ascending: true })
          .limit(10000)

        if (data && data.length > 0) {
          items = data.map((r: Record<string, unknown>) => ({
            id: String(r.id),
            name: String(r.name || ""),
            category: String(r.category || "General"),
            description: String(r.description || ""),
            price: Number(r.price) || 0,
            base_price: Number(r.base_price) || 0,
            margin: Number(r.margin) || 0,
            image: typeof r.image === "string" && r.image ? r.image : "/images/products/_placeholder.svg",
            inStock: r.in_stock !== false,
          }))
          saveCachedComponents(items)
        }
      } catch (err) {
        console.warn("[admin/components] Supabase fetch fallback error:", err)
      }
    }

    if (items.length === 0) {
      items = bundledProducts.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        description: p.description,
        price: p.price,
        base_price: p.price,
        margin: 0,
        image: p.image || "/images/products/_placeholder.svg",
        inStock: p.inStock !== false,
      }))
    }

    const categoriesSet = new Set<string>()
    items.forEach((it) => {
      if (it.category) categoriesSet.add(it.category)
    })
    const categories = Array.from(categoriesSet).sort()

    let filtered = items
    if (category && category !== "all") {
      filtered = filtered.filter((it) => it.category.toLowerCase() === category.toLowerCase())
    }
    if (inStock === "true") {
      filtered = filtered.filter((it) => it.inStock === true)
    } else if (inStock === "false") {
      filtered = filtered.filter((it) => it.inStock === false)
    }
    if (search) {
      filtered = filtered.filter(
        (it) =>
          it.name.toLowerCase().includes(search) ||
          it.id.toLowerCase().includes(search) ||
          (it.description && it.description.toLowerCase().includes(search))
      )
    }

    if (sortBy === "price-asc") {
      filtered = [...filtered].sort((a, b) => a.price - b.price || a.name.localeCompare(b.name))
    } else if (sortBy === "price-desc") {
      filtered = [...filtered].sort((a, b) => b.price - a.price || a.name.localeCompare(b.name))
    } else {
      filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name))
    }

    const totalCount = filtered.length
    const totalPages = Math.ceil(totalCount / limit)
    const startIndex = (page - 1) * limit
    const paginatedItems = filtered.slice(startIndex, startIndex + limit)

    return jsonWithCors(req, {
      success: true,
      totalCount,
      totalPages,
      page,
      limit,
      categories,
      totalAvailable: items.length,
      inStockTotal: items.filter((i) => i.inStock).length,
      items: paginatedItems,
    })
  } catch (err: unknown) {
    console.error("[admin/components] GET error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to retrieve components" },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/admin/components (Admin-only component pricing & stock mutation)
 */
export async function PATCH(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-components-patch",
    maxRequests: 40,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  if (!verifyAdminRequest(req)) {
    return jsonWithCors(
      req,
      { success: false, error: "Unauthorized: Operator authorization required" },
      { status: 401 }
    )
  }

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = adminComponentPatchSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const body = parsed.data
    const targetId = String(body.id || body.sku || "").trim()
    const finalInStock =
      typeof body.inStock === "boolean"
        ? body.inStock
        : typeof body.in_stock === "boolean"
          ? body.in_stock
          : undefined

    const goroboPayload: Record<string, unknown> = { updated_at: new Date().toISOString() }
    const productPayload: Record<string, unknown> = { updated_at: new Date().toISOString() }

    if (body.price !== undefined) {
      const numPrice = Math.max(1, Number(body.price))
      goroboPayload.price = numPrice
      productPayload.price = numPrice
    }
    if (body.base_price !== undefined) {
      goroboPayload.base_price = Math.max(0, Number(body.base_price))
    }
    if (body.margin !== undefined) {
      goroboPayload.margin = Math.max(0, Number(body.margin))
    }
    if (finalInStock !== undefined) {
      goroboPayload.in_stock = finalInStock
      productPayload.in_stock = finalInStock
    }
    if (body.name !== undefined && body.name !== null) {
      goroboPayload.name = body.name
      productPayload.name = body.name
    }
    if (body.category !== undefined && body.category !== null) {
      goroboPayload.category = body.category
      productPayload.category = body.category
    }
    if (body.description !== undefined && body.description !== null) {
      goroboPayload.description = body.description
      productPayload.description = body.description
    }

    let pgUpdatedItem: ComponentItem | null = null
    if (isPostgresConfigured()) {
      try {
        pgUpdatedItem = await pgUpdateProduct(targetId, {
          price: typeof goroboPayload.price === "number" ? goroboPayload.price : undefined,
          base_price: typeof goroboPayload.base_price === "number" ? goroboPayload.base_price : undefined,
          margin: typeof goroboPayload.margin === "number" ? goroboPayload.margin : undefined,
          inStock: finalInStock,
          name: body.name,
          category: body.category,
          description: body.description,
        })
      } catch (pgErr) {
        console.warn("[admin/components] Neon Postgres PATCH warning:", pgErr)
      }
    }

    if (!pgUpdatedItem) {
      try {
        const admin = getSupabaseAdmin()
        await admin.from("gorobo_items").update(goroboPayload).eq("id", targetId)
        await admin.from("products").update(productPayload).eq("id", targetId)
      } catch (dbErr) {
        console.warn("[admin/components] Supabase update warning:", dbErr)
      }
    }

    const cachedItems = loadCachedComponents()
    const itemIndex = cachedItems.findIndex((it) => it.id === targetId)
    let updatedItem: ComponentItem | null = pgUpdatedItem

    if (itemIndex >= 0) {
      cachedItems[itemIndex] = {
        ...cachedItems[itemIndex],
        price:
          typeof goroboPayload.price === "number"
            ? goroboPayload.price
            : cachedItems[itemIndex].price,
        base_price:
          typeof goroboPayload.base_price === "number"
            ? goroboPayload.base_price
            : cachedItems[itemIndex].base_price,
        margin:
          typeof goroboPayload.margin === "number"
            ? goroboPayload.margin
            : cachedItems[itemIndex].margin,
        inStock: finalInStock !== undefined ? finalInStock : cachedItems[itemIndex].inStock,
        name:
          typeof goroboPayload.name === "string"
            ? goroboPayload.name
            : cachedItems[itemIndex].name,
        category:
          typeof goroboPayload.category === "string"
            ? goroboPayload.category
            : cachedItems[itemIndex].category,
        description:
          typeof goroboPayload.description === "string"
            ? goroboPayload.description
            : cachedItems[itemIndex].description,
      }
      if (!updatedItem) updatedItem = cachedItems[itemIndex]
      saveCachedComponents(cachedItems)
    }

    invalidateLiveProductsCache()

    return jsonWithCors(req, {
      success: true,
      message: "Component price & stock updated successfully.",
      item: updatedItem || { id: targetId, ...goroboPayload, inStock: finalInStock },
    })
  } catch (err: unknown) {
    console.error("[admin/components] PATCH error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to update component" },
      { status: 500 }
    )
  }
}
