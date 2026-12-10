import type { Order, OrderItem } from "@/lib/orders-local"

export type CustomerSource = "custom" | "historical" | "live" | "merged"

export type ClearableCustomerField =
  | "custom_name"
  | "email"
  | "maps_url"
  | "doorstep_address"
  | "notes"

export interface CustomerStoredRecord {
  id: string
  name: string
  custom_name?: string | null
  phone: string
  email?: string | null
  maps_url?: string | null
  doorstep_address?: string | null
  notes?: string | null
  cleared_fields?: ClearableCustomerField[]
  source: CustomerSource
  historical_orders?: Order[]
  created_at: string
  updated_at: string
}

export interface CustomerRecord extends CustomerStoredRecord {
  orders: Order[]
  order_count: number
  buzz_order_count: number
  total_spent: number
  last_order_at: string | null
}

const SYNTHETIC_TEST_CUSTOMERS = new Set([
  "fast fallback tester",
  "shree loggedin maker",
  "cart checkout customer",
  "delivery invoice tester",
  "status test user",
  "test maker user",
  "shree live tester",
  "live verification order",
  "live neon verification",
  "live browser test",
])

/**
 * Normalizes a phone string for matching/keys: strips `+91`/`0` for 10-digit Indian numbers
 * while preserving explicit international country codes (e.g. `+1415...` vs `+91415...`).
 */
export function normalizePhoneDigits(phone?: string | null): string {
  const cleaned = String(phone || "")
    .trim()
    .replace(/[\s\-()]/g, "")
    .replace(/^(?:\+?91|0)(?=\d{10}$)/, "")
  return cleaned.replace(/\D/g, "")
}

/** Checks whether a customer name belongs to an automated checkout/verification fixture. */
export function isSyntheticTestCustomerName(name?: string | null): boolean {
  const normalized = String(name || "").trim().toLowerCase()
  return SYNTHETIC_TEST_CUSTOMERS.has(normalized)
}

/** Builds a canonical deduplication key shared between customer records and orders. */
export function getCustomerMatchKey(phone?: string | null, name?: string | null): string {
  const digits = normalizePhoneDigits(phone)
  if (digits.length >= 6) {
    return `phone:${digits}`
  }
  const cleanName = String(name || "").trim().toLowerCase()
  return `name:${cleanName || "unknown"}`
}

/** Normalizes legacy order line items (converting legacy `unitPrice` into `price`). */
export function normalizeOrderItems(rawItems: unknown): OrderItem[] {
  if (!Array.isArray(rawItems)) return []
  return rawItems.map((raw) => {
    const item = raw as OrderItem & { unitPrice?: number }
    const price =
      typeof item.price === "number"
        ? item.price
        : typeof item.unitPrice === "number"
        ? item.unitPrice
        : 0
    return {
      itemId: String(item.itemId || ""),
      ...(item.name ? { name: String(item.name) } : {}),
      quantity: Math.max(1, Number(item.quantity || 1)),
      price,
    }
  })
}

function getOrderTimestamp(order: Pick<Order, "created_at">): number {
  const ts = new Date(order.created_at).getTime()
  return Number.isNaN(ts) ? 0 : ts
}

function shouldCountOrderRevenue(order: Pick<Order, "status">): boolean {
  const status = String(order.status || "").toLowerCase()
  return status !== "cancelled" && status !== "archived"
}

/** Creates a deterministic UUID from a seed key so synced historical records upsert idempotently. */
export function deterministicUuidFromKey(seedKey: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  let h3 = 0x243f6a88
  let h4 = 0xb7e15162
  for (let i = 0; i < seedKey.length; i++) {
    const code = seedKey.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ code, 0x85ebca6b) >>> 0
    h3 = Math.imul(h3 ^ (code + i), 0xc2b2ae35) >>> 0
    h4 = Math.imul(h4 ^ (code * 31), 0x27d4eb2f) >>> 0
  }
  const hex =
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    h3.toString(16).padStart(8, "0") +
    h4.toString(16).padStart(8, "0")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

/** Groups historical archive orders into deduplicated customer seed records. */
export function buildHistoricalCustomerSeeds(rawOrders: Order[]): CustomerStoredRecord[] {
  const byKey = new Map<string, CustomerStoredRecord>()

  const sorted = [...rawOrders].sort((a, b) => getOrderTimestamp(b) - getOrderTimestamp(a))
  for (const rawOrder of sorted) {
    if (isSyntheticTestCustomerName(rawOrder.customer_name)) continue

    const order: Order = {
      ...rawOrder,
      items: normalizeOrderItems(rawOrder.items),
    }
    const key = getCustomerMatchKey(order.phone, order.customer_name)
    const phoneDigits = normalizePhoneDigits(order.phone)
    const cleanPhone = phoneDigits || String(order.phone || "").trim() || "N/A"
    const cleanName = String(order.customer_name || "Customer").trim()

    const existing = byKey.get(key)
    if (!existing) {
      byKey.set(key, {
        id: deterministicUuidFromKey(`seed:${key}`),
        name: cleanName,
        custom_name: null,
        phone: cleanPhone,
        email: order.customer_email || null,
        maps_url: order.maps_url || null,
        doorstep_address: order.doorstep_address || null,
        notes: null,
        source: "historical",
        historical_orders: [order],
        created_at: order.created_at || new Date().toISOString(),
        updated_at: order.created_at || new Date().toISOString(),
      })
    } else {
      const list = existing.historical_orders || []
      if (!list.some((o) => o.id === order.id)) {
        list.push(order)
      }
      if (!existing.maps_url && order.maps_url) existing.maps_url = order.maps_url
      if (!existing.email && order.customer_email) existing.email = order.customer_email
      if (!existing.doorstep_address && order.doorstep_address) {
        existing.doorstep_address = order.doorstep_address
      }
      // Prefer the longest/most complete display name (e.g., "Gowreesh V T" over "Gowreesh")
      if (cleanName.length > existing.name.length && cleanName.toUpperCase() !== "MANUAL ORDER") {
        existing.name = cleanName
      }
    }
  }

  return Array.from(byKey.values())
}

function applyOrderMetadataFallbacks(base: CustomerStoredRecord, order: Order): void {
  const cleared = new Set<ClearableCustomerField>(base.cleared_fields || [])
  if (!base.maps_url && !cleared.has("maps_url") && order.maps_url) {
    base.maps_url = order.maps_url
  }
  if (!base.email && !cleared.has("email") && order.customer_email) {
    base.email = order.customer_email
  }
  if (!base.doorstep_address && !cleared.has("doorstep_address") && order.doorstep_address) {
    base.doorstep_address = order.doorstep_address
  }
}

/** Merges persisted customer records with live/database orders into sorted summaries. */
export function mergeCustomersWithOrders(
  storedCustomers: CustomerStoredRecord[],
  orders: Order[],
  options: { includeSyntheticTestOrders?: boolean } = {}
): CustomerRecord[] {
  const { includeSyntheticTestOrders = false } = options
  const byKey = new Map<
    string,
    {
      base: CustomerStoredRecord
      orderMap: Map<string, Order>
    }
  >()
  const orderOwnerById = new Map<string, string>()

  const claimsHigherPriority = (
    challenger: CustomerStoredRecord,
    incumbent: CustomerStoredRecord
  ): boolean => {
    const challengerCustom = challenger.source === "custom"
    const incumbentCustom = incumbent.source === "custom"
    if (challengerCustom !== incumbentCustom) return challengerCustom
    return (
      new Date(challenger.updated_at || 0).getTime() >
      new Date(incumbent.updated_at || 0).getTime()
    )
  }

  for (const customer of storedCustomers) {
    const key = getCustomerMatchKey(customer.phone, customer.name)
    let entry = byKey.get(key)

    if (!entry) {
      entry = {
        base: {
          ...customer,
          ...(customer.cleared_fields?.length
            ? { cleared_fields: Array.from(new Set(customer.cleared_fields)) }
            : {}),
        },
        orderMap: new Map<string, Order>(),
      }
      byKey.set(key, entry)
    } else {
      // Always prefer custom profile metadata over historical archive seeds regardless of row order
      const existingIsCustom = entry.base.source === "custom"
      const incomingIsCustom = customer.source === "custom"
      const primary = incomingIsCustom && !existingIsCustom ? customer : entry.base
      const secondary = primary === customer ? entry.base : customer
      const cleared = new Set<ClearableCustomerField>(primary.cleared_fields || [])
      const mergedCleared = Array.from(cleared)

      entry.base = {
        ...primary,
        custom_name:
          primary.custom_name ||
          (cleared.has("custom_name") ? null : secondary.custom_name || null),
        email: primary.email || (cleared.has("email") ? null : secondary.email || null),
        maps_url:
          primary.maps_url || (cleared.has("maps_url") ? null : secondary.maps_url || null),
        doorstep_address:
          primary.doorstep_address ||
          (cleared.has("doorstep_address") ? null : secondary.doorstep_address || null),
        notes: primary.notes || (cleared.has("notes") ? null : secondary.notes || null),
        ...(mergedCleared.length > 0 ? { cleared_fields: mergedCleared } : {}),
      }
    }

    for (const histOrder of customer.historical_orders || []) {
      const normalizedHist: Order = {
        ...histOrder,
        items: normalizeOrderItems(histOrder.items),
      }
      const prevOwnerKey = orderOwnerById.get(histOrder.id)
      if (!prevOwnerKey) {
        entry.orderMap.set(histOrder.id, normalizedHist)
        orderOwnerById.set(histOrder.id, key)
        continue
      }
      if (prevOwnerKey === key) {
        if (!entry.orderMap.has(histOrder.id)) {
          entry.orderMap.set(histOrder.id, normalizedHist)
        }
        continue
      }
      const prevEntry = byKey.get(prevOwnerKey)
      if (!prevEntry || claimsHigherPriority(entry.base, prevEntry.base)) {
        prevEntry?.orderMap.delete(histOrder.id)
        entry.orderMap.set(histOrder.id, normalizedHist)
        orderOwnerById.set(histOrder.id, key)
      }
    }
  }

  for (const rawOrder of orders) {
    if (!includeSyntheticTestOrders && isSyntheticTestCustomerName(rawOrder.customer_name)) {
      continue
    }

    const order: Order = {
      ...rawOrder,
      items: normalizeOrderItems(rawOrder.items),
    }

    const existingOwnerKey = orderOwnerById.get(order.id)
    if (existingOwnerKey) {
      const ownerBucket = byKey.get(existingOwnerKey)
      if (ownerBucket) {
        ownerBucket.orderMap.set(order.id, order)
        applyOrderMetadataFallbacks(ownerBucket.base, order)
        if (ownerBucket.base.source === "historical" && !order.is_historical) {
          ownerBucket.base.source = "merged"
        }
        continue
      }
    }

    const key = getCustomerMatchKey(order.phone, order.customer_name)
    const existing = byKey.get(key)

    if (!existing) {
      const phoneDigits = normalizePhoneDigits(order.phone)
      byKey.set(key, {
        base: {
          id: deterministicUuidFromKey(`live:${key}`),
          name: order.customer_name || "Valued Maker",
          custom_name: null,
          phone: phoneDigits || order.phone || "N/A",
          email: order.customer_email || null,
          maps_url: order.maps_url || null,
          doorstep_address: order.doorstep_address || null,
          notes: null,
          source: "live",
          historical_orders: [],
          created_at: order.created_at,
          updated_at: order.created_at,
        },
        orderMap: new Map([[order.id, order]]),
      })
      orderOwnerById.set(order.id, key)
    } else {
      // Live DB orders overwrite archived snapshots with the same ID
      existing.orderMap.set(order.id, order)
      orderOwnerById.set(order.id, key)
      applyOrderMetadataFallbacks(existing.base, order)
      if (existing.base.source === "historical" && !order.is_historical) {
        existing.base.source = "merged"
      }
    }
  }

  const results: CustomerRecord[] = []
  for (const { base, orderMap } of byKey.values()) {
    const mergedOrders = Array.from(orderMap.values()).sort(
      (a, b) => getOrderTimestamp(b) - getOrderTimestamp(a)
    )
    const revenueOrders = mergedOrders.filter(shouldCountOrderRevenue)
    const totalSpent = revenueOrders.reduce(
      (sum, o) => sum + Number(o.subtotal || 0),
      0
    )
    const buzzCount = mergedOrders.filter((o) => o.delivery_mode === "buzz").length
    const lastOrderAt = mergedOrders[0]?.created_at || null

    results.push({
      ...base,
      orders: mergedOrders,
      order_count: mergedOrders.length,
      buzz_order_count: buzzCount,
      total_spent: totalSpent,
      last_order_at: lastOrderAt,
    })
  }

  return results.sort((a, b) => {
    const aCustom = a.custom_name ? 1 : 0
    const bCustom = b.custom_name ? 1 : 0
    if (aCustom !== bCustom) return bCustom - aCustom

    const aTs = a.last_order_at ? new Date(a.last_order_at).getTime() : 0
    const bTs = b.last_order_at ? new Date(b.last_order_at).getTime() : 0
    if (aTs !== bTs) return bTs - aTs

    return a.name.localeCompare(b.name)
  })
}
