import fs from "fs"
import path from "path"
import { getSupabaseAdmin, isSupabaseReachable, markSupabaseUnavailable } from "./supabase-server"
import { plainText } from "./plain-text"
import { ownPicture } from "./product-picture"
import { products as bundledProducts, type Product } from "./products"
import {
  isPostgresConfigured,
  pgCheckProductsStatus,
  pgFetchAllProducts,
  pgFindProduct,
  pgGetProductsCatalogMeta,
  pgUpdateProduct,
} from "./postgres-db"

export interface DbProduct {
  id: string
  name: string
  category: string
  description?: string | null
  base_price?: number | null
  price: number
  image?: string | null
  in_stock?: boolean | null
  created_at?: string
  updated_at?: string
}

export function mapDbProductToProduct(row: any): Product {
  const name = plainText(String(row.name || ""))
  const category = String(row.category || "General")
  return {
    id: String(row.id),
    name,
    category,
    description: plainText(String(row.description || "")),
    price: Number(row.price) || 0,
    image: ownPicture({ name, category, image: row.image }),
    inStock: row.in_stock !== false,
    ...(row.model_3d_url && { model_3d_url: String(row.model_3d_url) }),
  }
}

/**
 * Checks if the public.products table exists in Supabase.
 */
export async function checkProductsTableStatus(): Promise<{
  connected: boolean
  tableExists: boolean
  count?: number
  error?: string
}> {
  if (isPostgresConfigured()) {
    const pgStatus = await pgCheckProductsStatus()
    if (pgStatus.connected && pgStatus.tableExists) {
      return pgStatus
    }
  }
  try {
    const client = getSupabaseAdmin()
    const { count, error } = await client
      .from("products")
      .select("id", { count: "exact", head: true })

    if (error) {
      if (
        error.code === "PGRST205" ||
        error.message?.includes("does not exist") ||
        error.message?.includes("schema cache")
      ) {
        return {
          connected: true,
          tableExists: false,
          error: "The 'products' table has not been created in Supabase yet.",
        }
      }
      return { connected: false, tableExists: false, error: error.message }
    }

    return { connected: true, tableExists: true, count: count ?? 0 }
  } catch (err: any) {
    return { connected: false, tableExists: false, error: err?.message || String(err) }
  }
}

// ── Ultra-Fast Multi-Tier Product Cache ─────────────────────────────────────
const CACHE_DIR = path.join(process.cwd(), "data")
const CACHE_FILE = path.join(CACHE_DIR, "products_cache.json")
const REVALIDATE_INTERVAL_MS = 30 * 1000 // 30s background / meta refresh

interface ProductCacheState {
  items: Product[]
  cachedAt: number
  version?: string
}

let cachedLiveProducts: ProductCacheState | null = null
let isRevalidating = false

function saveDiskCache(items: Product[]): void {
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true })
    }
    fs.writeFileSync(
      CACHE_FILE,
      JSON.stringify({ items, cachedAt: Date.now() }),
      "utf-8"
    )
  } catch {}
}

export function invalidateLiveProductsCache(): void {
  cachedLiveProducts = null
  try {
    if (fs.existsSync(CACHE_FILE)) {
      fs.unlinkSync(CACHE_FILE)
    }
  } catch {}
}

let supabaseCatalogUnavailableUntil = 0
const SUPABASE_UNAVAILABLE_COOLDOWN_MS = 60_000

/**
 * Background asynchronous fetcher from Supabase using parallel range queries.
 */
async function fetchSupabaseCatalogParallel(): Promise<Product[] | null> {
  if (Date.now() < supabaseCatalogUnavailableUntil) {
    return null
  }

  try {
    const health = await isSupabaseReachable()
    if (!health.reachable) {
      supabaseCatalogUnavailableUntil = Date.now() + SUPABASE_UNAVAILABLE_COOLDOWN_MS
      return null
    }

    const client = getSupabaseAdmin()

    // 1. Get total count
    const { count, error: countErr } = await client
      .from("products")
      .select("id", { count: "exact", head: true })

    if (countErr) {
      supabaseCatalogUnavailableUntil = Date.now() + SUPABASE_UNAVAILABLE_COOLDOWN_MS
      console.warn("[products-db] Supabase count query failed:", countErr.message)
      return null
    }

    if (!count || count <= 0) {
      return null
    }

    supabaseCatalogUnavailableUntil = 0
    const PAGE_SIZE = 1000
    const pages = Math.ceil(count / PAGE_SIZE)

    // 2. Fetch pages in parallel for 5x faster network response
    const pagePromises = Array.from({ length: pages }, (_, i) => {
      const from = i * PAGE_SIZE
      return client
        .from("products")
        .select("*")
        .range(from, from + PAGE_SIZE - 1)
        .order("category", { ascending: true })
    })

    const results = await Promise.all(pagePromises)
    if (results.some((res) => Boolean(res.error))) {
      const firstErr = results.find((res) => Boolean(res.error))?.error
      supabaseCatalogUnavailableUntil = Date.now() + SUPABASE_UNAVAILABLE_COOLDOWN_MS
      markSupabaseUnavailable(firstErr?.message || "Partial catalog pagination failure")
      console.warn("[products-db] Rejecting incomplete paginated Supabase catalog fetch:", firstErr?.message)
      return null
    }

    const allRows: any[] = []
    for (const res of results) {
      if (res.data && res.data.length > 0) {
        allRows.push(...res.data)
      }
    }

    if (allRows.length > 0) {
      const mapped = allRows.map(mapDbProductToProduct)
      cachedLiveProducts = {
        items: mapped,
        cachedAt: Date.now(),
      }
      saveDiskCache(mapped)
      return mapped
    }
  } catch (err) {
    supabaseCatalogUnavailableUntil = Date.now() + SUPABASE_UNAVAILABLE_COOLDOWN_MS
    markSupabaseUnavailable(err instanceof Error ? err.message : String(err))
    console.warn("[products-db] Supabase parallel fetch failed:", err)
  }
  return null
}

function triggerBackgroundRevalidation(): void {
  if (isRevalidating) return
  isRevalidating = true
  fetchSupabaseCatalogParallel()
    .catch(() => {})
    .finally(() => {
      isRevalidating = false
    })
}

/**
 * Fetches all active products from shared Neon Postgres (`public.products`),
 * falling back cleanly to Supabase, cache, or bundled catalog.
 */
export async function getLiveProducts(): Promise<{
  items: Product[]
  source: "postgres" | "supabase" | "bundled"
}> {
  const now = Date.now()

  if (isPostgresConfigured()) {
    try {
      const meta = await pgGetProductsCatalogMeta()
      if (meta && meta.count === 0) {
        cachedLiveProducts = null
        return {
          items: [],
          source: "postgres",
        }
      }
      if (meta && meta.count > 0) {
        if (
          cachedLiveProducts &&
          cachedLiveProducts.items.length > 0 &&
          cachedLiveProducts.version === meta.version
        ) {
          return {
            items: cachedLiveProducts.items,
            source: "postgres",
          }
        }
        const pgItems = await pgFetchAllProducts()
        if (pgItems.length > 0) {
          cachedLiveProducts = {
            items: pgItems,
            cachedAt: now,
            version: meta.version,
          }
          saveDiskCache(pgItems)
          return {
            items: pgItems,
            source: "postgres",
          }
        }
      }
    } catch (err) {
      console.warn("[products-db] Neon Postgres catalog fetch warning:", err)
    }
  }

  // 1. Check in-memory cache
  if (cachedLiveProducts && cachedLiveProducts.items.length > 0) {
    if (now - cachedLiveProducts.cachedAt > REVALIDATE_INTERVAL_MS) {
      triggerBackgroundRevalidation()
    }
    return {
      items: cachedLiveProducts.items,
      source: "supabase",
    }
  }

  // 2. Check disk cache if in-memory was empty
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CACHE_FILE, "utf-8"))
      if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
        cachedLiveProducts = {
          items: parsed.items,
          cachedAt: parsed.cachedAt || now,
        }
        if (now - cachedLiveProducts.cachedAt > REVALIDATE_INTERVAL_MS) {
          triggerBackgroundRevalidation()
        }
        return {
          items: parsed.items,
          source: "supabase",
        }
      }
    }
  } catch {}

  // 3. First-time fetch directly from Supabase
  const liveItems = await fetchSupabaseCatalogParallel()
  if (liveItems && liveItems.length > 0) {
    return {
      items: liveItems,
      source: "supabase",
    }
  }

  // 4. Fallback to bundled catalog
  return {
    items: bundledProducts,
    source: "bundled",
  }
}

/**
 * Look up a single product by ID or name with live Neon Postgres / Supabase check first.
 */
export async function findProduct(query: string): Promise<Product | null> {
  if (isPostgresConfigured()) {
    try {
      const pgMatch = await pgFindProduct(query)
      if (pgMatch) return pgMatch
    } catch {
      // fall through
    }
  }

  const norm = query.trim().toLowerCase()
  try {
    const client = getSupabaseAdmin()
    const { data, error } = await client
      .from("products")
      .select("*")
      .or(`id.eq.${query},name.ilike.%${query}%`)
      .limit(1)
      .maybeSingle()

    if (!error && data) {
      return mapDbProductToProduct(data)
    }
  } catch {
    // fallback below
  }

  // Fallback to local bundled list
  const found =
    bundledProducts.find((p: any) => p.id === query) ||
    bundledProducts.find((p: any) => p.name.toLowerCase() === norm)
  return found || null
}

/**
 * Updates a product's price or stock status in Neon Postgres / Supabase.
 * Uses server Postgres client or Supabase service role client for administrative updates.
 */
export async function updateProduct(
  id: string,
  fields: { price?: number; inStock?: boolean; name?: string; description?: string }
): Promise<{ success: boolean; error?: string }> {
  if (isPostgresConfigured()) {
    try {
      const updated = await pgUpdateProduct(id, fields)
      if (updated) {
        invalidateLiveProductsCache()
        return { success: true }
      }
    } catch (err: any) {
      return { success: false, error: err?.message || String(err) }
    }
  }

  try {
    const admin = getSupabaseAdmin()
    const payload: any = {}
    if (fields.price !== undefined) payload.price = fields.price
    if (fields.inStock !== undefined) payload.in_stock = fields.inStock
    if (fields.name !== undefined) payload.name = fields.name
    if (fields.description !== undefined) payload.description = fields.description

    const { error } = await admin.from("products").update(payload).eq("id", id)
    if (error) return { success: false, error: error.message }
    invalidateLiveProductsCache()
    return { success: true }
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) }
  }
}
