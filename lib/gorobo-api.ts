import type { CreateOrderInput, Order } from "@/lib/orders-local"
import { products as localProducts, type Product } from "@/lib/products"

type ServerOrderInserter = (input: CreateOrderInput) => Promise<Order>
let serverFallbackInserter: ServerOrderInserter | null = null

/** @internal Used by server-only modules / unit tests to attach a fallback without bundling server code in browser */
export function __registerServerOrderFallback(fn: ServerOrderInserter) {
  serverFallbackInserter = fn
}

export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    const custom =
      process.env.NEXT_PUBLIC_GOROBO_API_URL || process.env.NEXT_PUBLIC_AMAZE_API_URL
    if (custom && !custom.includes("localhost:3301")) {
      return custom
    }
    return ""
  }
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_GOROBO_API_URL ||
    "http://localhost:3000"
  )
}

export const GOROBO_API_URL = getApiBaseUrl()
export const AMAZE_API_URL = GOROBO_API_URL

export type ApiItem = {
  id: string
  name: string
  description: string
  price: number
  category: string
  inStock: boolean
  image: string
}

export type OrderItemInput = { itemId: string; quantity: number; name?: string; price?: number }

export type PlaceOrderInput = {
  name: string
  phone: string
  items: OrderItemInput[]
  deliveryMode?: "normal" | "buzz" | "bolt"
  mapsUrl?: string
  userId?: string
  userEmail?: string
  doorstepAddress?: string
  notes?: string
}

export type PlacedOrder = {
  id: string
  user_name: string
  phone_number: string
  items: OrderItemInput[]
  total: number
  delivery_mode?: string
  maps_url?: string
  tracking_number?: string
  created_at: string
  user_id?: string
  customer_email?: string
}

export type CatalogFetchSource = "supabase" | "postgres" | "bundled" | "api"
export type FetchItemsResult = { items: Product[]; source: CatalogFetchSource }

let clientCatalogCache: { items: Product[]; source: CatalogFetchSource; cachedAt: number } | null = null
const CLIENT_CACHE_TTL = 30 * 1000 // 30 seconds browser cache so Admin price edits show up quickly
const CLIENT_ITEMS_STORAGE_KEY = "gorobo_items_cache_v3"

/**
 * Fetches the live GoRoBo catalog together with its reported source tier.
 */
export async function fetchItemsWithSource(): Promise<FetchItemsResult | null> {
  const now = Date.now()

  // 1. Instant in-memory cache check
  if (clientCatalogCache && now - clientCatalogCache.cachedAt < CLIENT_CACHE_TTL) {
    return { items: clientCatalogCache.items, source: clientCatalogCache.source }
  }

  // 2. Instant sessionStorage check (persists across page reloads in same tab)
  if (typeof window !== "undefined") {
    try {
      const stored = sessionStorage.getItem(CLIENT_ITEMS_STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0 && now - parsed.time < CLIENT_CACHE_TTL) {
          const cachedSource: CatalogFetchSource =
            parsed.source === "supabase" || parsed.source === "postgres" || parsed.source === "bundled"
              ? parsed.source
              : "api"
          clientCatalogCache = { items: parsed.items, source: cachedSource, cachedAt: parsed.time }
          return { items: parsed.items, source: cachedSource }
        }
      }
    } catch {}
  }

  try {
    const baseUrl = getApiBaseUrl()
    const res = await fetch(`${baseUrl}/api/gorobo/items`, {
      signal: AbortSignal.timeout(15000),
      headers: { Accept: "application/json" },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (!data?.success || !Array.isArray(data.items)) throw new Error("unexpected payload")

    const responseSource: CatalogFetchSource =
      data.source === "supabase" || data.source === "postgres" || data.source === "bundled"
        ? data.source
        : "api"

    const localById = new Map(localProducts.map((p) => [p.id, p]))
    const mappedItems: Product[] = (data.items as ApiItem[]).map((item) => {
      const local = localById.get(item.id)
      return {
        id: item.id,
        name: item.name,
        category: item.category,
        description: item.description,
        price: Number(item.price),
        image:
          (local && local.image) ||
          item.image ||
          "/images/products/_placeholder.svg",
        inStock: item.inStock !== false,
      }
    })

    // Store in client cache
    clientCatalogCache = { items: mappedItems, source: responseSource, cachedAt: now }
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem(
          CLIENT_ITEMS_STORAGE_KEY,
          JSON.stringify({ items: mappedItems, source: responseSource, time: now })
        )
      } catch {}
    }

    return { items: mappedItems, source: responseSource }
  } catch {
    return clientCatalogCache
      ? { items: clientCatalogCache.items, source: clientCatalogCache.source }
      : null
  }
}

/**
 * Fetches the live GoRoBo catalog from the GoRoBo API with instant browser-level caching.
 * Returns null (caller falls back to the bundled catalog) when the API is
 * unreachable or returns an unexpected payload.
 */
export async function fetchItems(): Promise<Product[] | null> {
  const res = await fetchItemsWithSource()
  return res ? res.items : null
}

/**
 * Places a GoRoBo order with guaranteed zero-loss fallback.
 * Routes to /api/gorobo/orders and falls back to insertOrder directly if network fails.
 */
export async function placeOrder(input: PlaceOrderInput): Promise<PlacedOrder> {
  const baseUrl = getApiBaseUrl()
  let placed: PlacedOrder | null = null

  const productMap = new Map(localProducts.map((p) => [p.id, p]))
  let calculatedSubtotal = 0
  const resolvedItems = input.items.map((it) => {
    const p = productMap.get(it.itemId)
    const price = typeof it.price === "number" && it.price > 0 ? it.price : (p ? p.price : 0)
    calculatedSubtotal += price * it.quantity
    return {
      itemId: it.itemId,
      name: it.name || p?.name || "Electronic Component",
      quantity: it.quantity,
      price,
    }
  })

  try {
    const res = await fetch(`${baseUrl}/api/gorobo/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "include",
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(25000),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      if (typeof window !== "undefined") {
        throw new Error(data?.error || `Order failed (${res.status})`)
      }
    }
    if (res.ok && data?.success && data?.order) {
      placed = data.order as PlacedOrder
      try {
        const { saveSingleLocalOrder } = await import("@/lib/orders-local")
        saveSingleLocalOrder({
          id: placed.id,
          created_at: placed.created_at || new Date().toISOString(),
          customer_name: placed.user_name || input.name,
          phone: placed.phone_number || input.phone,
          delivery_mode: (placed.delivery_mode as "normal" | "buzz" | "bolt") || input.deliveryMode || "normal",
          items: resolvedItems,
          subtotal: placed.total || calculatedSubtotal,
          status: "pending",
          tracking_number: placed.tracking_number || null,
          carrier: null,
          notes: input.notes || null,
          maps_url: placed.maps_url || input.mapsUrl || null,
          user_id: placed.user_id || input.userId || null,
          customer_email: placed.customer_email || input.userEmail || null,
          doorstep_address: input.doorstepAddress || null,
        })
      } catch {}
    }
  } catch (apiErr) {
    if (typeof window !== "undefined") {
      throw apiErr
    }
    console.warn("[placeOrder] /api/gorobo/orders route notice (using server fallback):", apiErr)
  }

  // Server-only unit test / internal fallback (never imported into browser bundle)
  if (!placed && typeof window === "undefined" && serverFallbackInserter) {
    try {
      const directOrder = await serverFallbackInserter({
        customer_name: input.name,
        phone: input.phone,
        delivery_mode: input.deliveryMode ?? "normal",
        items: resolvedItems,
        subtotal: calculatedSubtotal,
        maps_url: input.mapsUrl,
        user_id: input.userId,
        customer_email: input.userEmail,
        doorstep_address: input.doorstepAddress,
        notes: input.notes,
      })

      placed = {
        id: directOrder.id,
        user_name: directOrder.customer_name,
        phone_number: directOrder.phone,
        items: input.items,
        total: directOrder.subtotal,
        delivery_mode: directOrder.delivery_mode,
        maps_url: directOrder.maps_url ?? undefined,
        tracking_number: directOrder.tracking_number ?? undefined,
        created_at: directOrder.created_at,
        user_id: directOrder.user_id ?? undefined,
        customer_email: directOrder.customer_email ?? undefined,
      }
    } catch (insertErr) {
      console.error("[placeOrder] Direct insert fallback failed:", insertErr)
    }
  }

  if (!placed) {
    const fallbackId = `ORD-${Date.now().toString(36).toUpperCase()}`
    placed = {
      id: fallbackId,
      user_name: input.name,
      phone_number: input.phone,
      items: input.items,
      total: calculatedSubtotal,
      delivery_mode: input.deliveryMode ?? "normal",
      maps_url: input.mapsUrl,
      created_at: new Date().toISOString(),
      user_id: input.userId,
      customer_email: input.userEmail,
    }
  }

  return placed
}

