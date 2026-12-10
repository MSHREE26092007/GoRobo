import { getLiveProducts } from "@/lib/products-db"
import { products as staticProducts, type Product } from "@/lib/products"
import type { OrderItem } from "@/lib/orders-local"

export interface RawRequestedOrderItem {
  itemId?: string
  id?: string
  sku?: string
  name?: string
  quantity?: number
  qty?: number
}

export interface AuthoritativePricingResult {
  ok: true
  items: OrderItem[]
  subtotal: number
  deliveryFee: number
  discountAmount: number
  total: number
  unitCount: number
}

export interface AuthoritativePricingError {
  ok: false
  status: number
  error: string
}

/**
 * Resolves and prices every order line item exclusively from the authoritative
 * catalog (`products` table in Supabase or verified static catalog fallback).
 * Any client-supplied price, discount, or total is completely ignored.
 */
export async function computeAuthoritativeOrderPricing(
  rawItems: RawRequestedOrderItem[]
): Promise<AuthoritativePricingResult | AuthoritativePricingError> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, status: 400, error: "Order must contain at least one item" }
  }

  let catalog: Product[] = staticProducts
  try {
    const live = await getLiveProducts()
    if (live.items && live.items.length > 0) {
      catalog = live.items
    }
  } catch {
    catalog = staticProducts
  }

  const byId = new Map<string, Product>()
  const bySku = new Map<string, Product>()
  const byNormalizedName = new Map<string, Product>()

  for (const prod of catalog) {
    if (prod.id) byId.set(prod.id.toLowerCase(), prod)
    const maybeSku = (prod as Product & { sku?: string }).sku
    if (maybeSku) bySku.set(maybeSku.toLowerCase(), prod)
    if (prod.name) byNormalizedName.set(prod.name.trim().toLowerCase(), prod)
  }

  for (const prod of staticProducts) {
    const liveByName = prod.name ? byNormalizedName.get(prod.name.trim().toLowerCase()) : undefined
    const resolved = liveByName || prod
    if (prod.id && !byId.has(prod.id.toLowerCase())) byId.set(prod.id.toLowerCase(), resolved)
    if (prod.name && !byNormalizedName.has(prod.name.trim().toLowerCase())) {
      byNormalizedName.set(prod.name.trim().toLowerCase(), resolved)
    }
  }

  const verifiedItems: OrderItem[] = []
  let subtotalPaise = 0
  let unitCount = 0

  for (const raw of rawItems) {
    const qtyRaw = Number(raw.quantity ?? raw.qty ?? 1)
    if (!Number.isInteger(qtyRaw) || qtyRaw < 1 || qtyRaw > 500) {
      return {
        ok: false,
        status: 400,
        error: "Invalid item quantity (must be an integer between 1 and 500)",
      }
    }

    const candidateId = (raw.itemId || raw.id || "").trim().toLowerCase()
    const candidateSku = (raw.sku || "").trim().toLowerCase()
    const candidateName = (raw.name || "").trim().toLowerCase()

    const matched =
      (candidateId ? byId.get(candidateId) || bySku.get(candidateId) : undefined) ||
      (candidateSku ? bySku.get(candidateSku) || byId.get(candidateSku) : undefined) ||
      (candidateName ? byNormalizedName.get(candidateName) : undefined)

    if (!matched) {
      return {
        ok: false,
        status: 400,
        error: `Unknown or unavailable catalog item: ${raw.itemId || raw.sku || raw.name || "unknown"}`,
      }
    }

    if (matched.inStock === false) {
      return {
        ok: false,
        status: 409,
        error: `Item currently out of stock: ${matched.name}`,
      }
    }

    const unitPaise = Math.round(Number(matched.price) * 100)
    if (!Number.isFinite(unitPaise) || unitPaise < 0) {
      return {
        ok: false,
        status: 500,
        error: `Catalog pricing error for item: ${matched.name}`,
      }
    }

    const unitPrice = unitPaise / 100
    subtotalPaise += unitPaise * qtyRaw
    unitCount += qtyRaw

    verifiedItems.push({
      itemId: matched.id,
      name: matched.name,
      quantity: qtyRaw,
      price: unitPrice,
    })
  }

  const subtotal = subtotalPaise / 100
  const deliveryFee = 0
  const discountAmount = 0
  const total = subtotal + deliveryFee - discountAmount

  return {
    ok: true,
    items: verifiedItems,
    subtotal,
    deliveryFee,
    discountAmount,
    total,
    unitCount,
  }
}
