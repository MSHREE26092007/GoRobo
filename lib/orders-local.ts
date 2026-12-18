// Client-safe order domain types, status constants, note formatters, and local cache helpers.
// ZERO Supabase admin keys or server filesystem imports belong in this module.

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"

export type OrderItem = {
  itemId: string
  name?: string
  quantity: number
  price?: number
}

export type Order = {
  id: string
  created_at: string
  customer_name: string
  phone: string
  delivery_mode: "normal" | "buzz" | "bolt"
  items: OrderItem[]
  subtotal: number
  status: OrderStatus
  tracking_number: string | null
  carrier: string | null
  notes: string | null
  maps_url: string | null
  user_id?: string | null
  customer_email?: string | null
  doorstep_address?: string | null
  invoice_number?: string | null
  invoice_generated_at?: string | null
  delivered_at?: string | null
  invoice_url?: string | null
  carrier_tracking_url?: string | null
  estimated_delivery?: string | null
  estimated_delivery_updated_at?: string | null
  is_historical?: boolean
  payment_status?: "pending" | "paid" | "failed" | "refunded" | null
}

export const HISTORICAL_PROFIT_INR = 20000
export const HISTORICAL_CUTOFF_ISO = "2026-11-08T14:35:00.000Z"

export function isHistoricalOrder(order: Order): boolean {
  if (typeof order.is_historical === "boolean") {
    return order.is_historical
  }
  const date = new Date(order.created_at).getTime()
  return !isNaN(date) && date < new Date(HISTORICAL_CUTOFF_ISO).getTime()
}

// Only legacy or guest purchases can be recovered by verified contact details.
export function matchesOrderOwner(
  order: Pick<Order, "user_id" | "customer_email"> & { phone?: string | null },
  identity: { userId?: string | null; email?: string | null; phone?: string | null }
): boolean {
  if (order.user_id) return order.user_id === identity.userId
  const email = identity.email?.trim().toLowerCase()
  if (email && email === order.customer_email?.trim().toLowerCase()) return true
  return phonesMatchCanonically(identity.phone, order.phone)
}

export function mergeServerOrders<T extends Pick<Order, "id" | "created_at">>(
  serverOrders: readonly T[],
  localOrders: readonly T[],
): T[] {
  const ordersById = new Map<string, T>()
  for (const order of localOrders) ordersById.set(order.id, order)
  for (const order of serverOrders) ordersById.set(order.id, order)

  return Array.from(ordersById.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  )
}

export type CreateOrderInput = {
  customer_name: string
  phone: string
  delivery_mode?: "normal" | "buzz" | "bolt"
  items: OrderItem[]
  subtotal: number
  maps_url?: string
  user_id?: string | null
  customer_email?: string | null
  doorstep_address?: string | null
  carrier_tracking_url?: string | null
  notes?: string | null
  status?: OrderStatus
  payment_status?: "pending" | "paid" | "failed" | "refunded"
}

export interface OrderNotesPayload {
  userId?: string | null
  customerEmail?: string | null
  doorstepAddress?: string | null
  carrierTrackingUrl?: string | null
  estimatedDelivery?: string | null
  estimatedDeliveryUpdatedAt?: string | null
  customNote?: string | null
  source?: string
  [key: string]: unknown
}

export function parseOrderNotes(notes: string | null | undefined): {
  user_id: string | null
  customer_email: string | null
  doorstep_address: string | null
  carrier_tracking_url: string | null
  estimated_delivery: string | null
  estimated_delivery_updated_at: string | null
  display_notes: string | null
} {
  if (!notes) {
    return {
      user_id: null,
      customer_email: null,
      doorstep_address: null,
      carrier_tracking_url: null,
      estimated_delivery: null,
      estimated_delivery_updated_at: null,
      display_notes: null,
    }
  }

  try {
    const trimmed = notes.trim()
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      const parsed = JSON.parse(trimmed) as OrderNotesPayload
      return {
        user_id: parsed.userId || null,
        customer_email: parsed.customerEmail || null,
        doorstep_address: parsed.doorstepAddress || null,
        carrier_tracking_url: parsed.carrierTrackingUrl || null,
        estimated_delivery: parsed.estimatedDelivery || null,
        estimated_delivery_updated_at: parsed.estimatedDeliveryUpdatedAt || null,
        display_notes: parsed.customNote || null,
      }
    }
  } catch {
    // plain text note
  }

  return {
    user_id: null,
    customer_email: null,
    doorstep_address: null,
    carrier_tracking_url: null,
    estimated_delivery: null,
    estimated_delivery_updated_at: null,
    display_notes: notes,
  }
}

export function formatOrderNotes(input: {
  userId?: string | null
  customerEmail?: string | null
  doorstepAddress?: string | null
  carrierTrackingUrl?: string | null
  estimatedDelivery?: string | null
  estimatedDeliveryUpdatedAt?: string | null
  notes?: string | null
}): string {
  const payload: OrderNotesPayload = {
    userId: input.userId || null,
    customerEmail: input.customerEmail || null,
    doorstepAddress: input.doorstepAddress || null,
    carrierTrackingUrl: input.carrierTrackingUrl || null,
    estimatedDelivery: input.estimatedDelivery || null,
    estimatedDeliveryUpdatedAt: input.estimatedDeliveryUpdatedAt || null,
    customNote: input.notes || null,
  }
  return JSON.stringify(payload)
}

const LEGACY_LOCAL_STORAGE_KEY = "gorobo_orders_store_v1"

// Ephemeral in-memory browser session cache partitioned by account identity
// (sensitive order PII is never written to clear-text localStorage or shared across sign-outs).
let activeOrderCacheScope = "guest"
const sessionOrdersByScope = new Map<string, Order[]>()

function scrubLegacyOrderStorage(): void {
  if (typeof window === "undefined") return
  try {
    localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY)
  } catch {
    // ignore
  }
}

/**
 * Binds the browser order cache to a verified user ID (or "guest" when unauthenticated).
 * Switching away from a previously signed-in user purges prior cached order buckets.
 */
export function setActiveOrderCacheScope(userId?: string | null): void {
  const nextScope = userId?.trim() || "guest"
  if (activeOrderCacheScope !== nextScope) {
    sessionOrdersByScope.delete(activeOrderCacheScope)
  }
  activeOrderCacheScope = nextScope
}

/** Clears cached browser orders immediately (call on sign-out or session reset). */
export function clearLocalOrders(): void {
  sessionOrdersByScope.clear()
  activeOrderCacheScope = "guest"
  scrubLegacyOrderStorage()
}

export function getLocalOrders(): Order[] {
  if (typeof window === "undefined") return []
  scrubLegacyOrderStorage()
  return [...(sessionOrdersByScope.get(activeOrderCacheScope) || [])]
}

export function saveLocalOrders(orders: Order[]): void {
  if (typeof window === "undefined") return
  scrubLegacyOrderStorage()
  sessionOrdersByScope.set(activeOrderCacheScope, [...orders])
}

export function saveSingleLocalOrder(order: Order): void {
  // Checkout may finish after the customer signs out or switches accounts.
  if ((order.user_id || "guest") !== activeOrderCacheScope) return
  const existing = getLocalOrders()
  const idx = existing.findIndex((o) => o.id === order.id)
  if (idx >= 0) {
    existing[idx] = { ...existing[idx], ...order }
  } else {
    existing.unshift(order)
  }
  saveLocalOrders(existing)
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
}

export const STATUS_ORDER: OrderStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "out_for_delivery",
  "delivered",
]

/** Resolves the most descriptive component name from an order item and optional catalog lookup. */
export function resolveOrderItemName(
  item: Pick<OrderItem, "itemId" | "name"> & { quantity?: number; price?: number },
  catalogNameMap?: ReadonlyMap<string, string> | Record<string, string>
): string {
  const rawName = (item.name || "").trim()
  const isGeneric =
    !rawName ||
    rawName.toLowerCase() === "electronic component" ||
    rawName === item.itemId

  if (!isGeneric) return rawName

  const key = String(item.itemId || "").trim().toLowerCase()
  if (key && catalogNameMap) {
    const mapped =
      typeof (catalogNameMap as ReadonlyMap<string, string>).get === "function"
        ? (catalogNameMap as ReadonlyMap<string, string>).get(key)
        : (catalogNameMap as Record<string, string>)[key]
    if (mapped) return mapped
  }

  return rawName || item.itemId || "Robotics Component"
}

/** Builds a clean WhatsApp/agent alert message with full component names for new orders. */
/**
 * Normalizes a phone string into canonical digit form consistent with checkout storage
 * (strips leading 0 or 91 country prefix only for 10-digit Indian numbers).
 */
export function normalizePhoneForQuery(phone: string): string {
  const cleaned = String(phone || "")
    .trim()
    .replace(/[\s\-()]/g, "")
    .replace(/^(?:\+?91|0)(?=\d{10}$)/, "")
  return cleaned.replace(/\D/g, "")
}

/**
 * Normalizes a phone string into a canonical E.164-like identity (`+<country><digits>`),
 * treating bare 10-digit or leading-0 local Indian numbers as `+91` while preserving
 * explicit international country codes (e.g. `+44...` vs `+91...`).
 */
export function canonicalizePhoneIdentity(phone?: string | null): string {
  const raw = String(phone || "").trim()
  if (!raw) return ""
  const compact = raw.replace(/[\s\-().]/g, "")
  const digits = compact.replace(/\D/g, "")
  if (digits.length < 7) return ""
  if (compact.startsWith("+")) return `+${digits}`
  if (digits.length === 10) return `+91${digits}`
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`
  return `+${digits}`
}

/**
 * Compares two phone strings strictly by canonical international identity.
 */
export function phonesMatchCanonically(a?: string | null, b?: string | null): boolean {
  const canonA = canonicalizePhoneIdentity(a)
  const canonB = canonicalizePhoneIdentity(b)
  return Boolean(canonA && canonB && canonA === canonB)
}

/**
 * Masks raw courier URLs accidentally stored inside `tracking_number` for customer views.
 */
export function sanitizePublicTrackingNumber(
  trackingNumber?: string | null,
  orderId?: string | null
): string | null {
  const raw = String(trackingNumber || "").trim()
  if (!raw) return null
  if (/^https?:\/\//i.test(raw) || /(?:prtr\.in|porter\.in|rapido\.|rpd\.link|dunzo\.)/i.test(raw)) {
    const cleanId = String(orderId || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase()
    return cleanId ? `GRB-${cleanId}` : "GRB-DISPATCH"
  }
  return raw
}

/**
 * Formats a customer phone for alerts while preserving explicit international country codes.
 */
export function formatCustomerPhoneDisplay(phone: string): string {
  const raw = String(phone || "").trim()
  if (!raw) return "N/A"
  const compact = raw.replace(/[\s\-()]/g, "")
  const digits = compact.replace(/\D/g, "")
  if (!digits) return raw

  if (compact.startsWith("+")) {
    if (digits.length === 12 && digits.startsWith("91")) {
      return `+91 ${digits.slice(2)}`
    }
    return `+${digits}`
  }

  if (digits.length === 10) {
    return `+91 ${digits}`
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return `+91 ${digits.slice(1)}`
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2)}`
  }
  return `+${digits}`
}

export function buildOrderAlertMessage(input: {
  orderId: string
  trackingNumber?: string | null
  customerName: string
  phone: string
  deliveryMode: string
  items: OrderItem[]
  total: number
  address?: string | null
  mapsUrl?: string | null
  appUrl?: string
  catalogNameMap?: ReadonlyMap<string, string> | Record<string, string>
}): string {
  const code = input.trackingNumber || input.orderId
  const modeLabel =
    input.deliveryMode === "buzz"
      ? "Buzz Delivery (Chennai Express)"
      : input.deliveryMode === "bolt"
      ? "Bolt Delivery"
      : "Normal Delivery"

  const itemLines = (input.items || []).map((item) => {
    const fullName = resolveOrderItemName(item, input.catalogNameMap)
    const qty = Number(item.quantity || 1)
    const linePrice = Number(item.price || 0) * qty
    return linePrice > 0
      ? `• ${fullName} x ${qty} — ₹${linePrice.toLocaleString("en-IN")}`
      : `• ${fullName} x ${qty}`
  })

  const lines = [
    `🛒 Order Came! Go RoBo (#${code})`,
    `👤 Customer: ${input.customerName}`,
    `📞 Phone: ${formatCustomerPhoneDisplay(input.phone)}`,
    `🚚 Delivery: ${modeLabel}`,
    `📦 Components (${itemLines.length}):`,
    ...itemLines,
    `💰 Total: ₹${Number(input.total || 0).toLocaleString("en-IN")}`,
  ]

  if (input.address) lines.push(`🏠 Address: ${input.address}`)
  if (input.mapsUrl) lines.push(`📍 Location: ${input.mapsUrl}`)

  const baseUrl = (input.appUrl || "https://go-robo.vercel.app").replace(/\/+$/, "")
  lines.push(`🔗 Open Admin: ${baseUrl}/admin`)

  return lines.join("\n")
}

/**
 * Builds a strictly encoded internal `/api/pdf?...` URL from order fields.
 */
export function buildOrderInvoicePdfUrl(input: {
  id: string
  customerName?: string | null
  deliveryMode?: string | null
  amount?: number | string | null
  status?: string | null
}): string {
  const safeId = String(input.id || "").trim().replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 80)
  const safeCustomer = String(input.customerName || "Customer").trim().slice(0, 120)
  const rawMode = String(input.deliveryMode || "normal").toLowerCase()
  const safeMode = rawMode === "buzz" || rawMode === "bolt" ? rawMode : "normal"
  const safeAmount = Math.max(0, Math.round(Number(input.amount || 0) || 0))
  const safeStatus = String(input.status || "confirmed").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32)

  const params = new URLSearchParams({
    orderId: safeId,
    customer: safeCustomer,
    delivery: safeMode,
    amount: String(safeAmount),
    status: safeStatus || "confirmed",
  })

  return `/api/pdf?${params.toString()}`
}

/**
 * Sanitizes an invoice PDF download filename to prevent path/control injection.
 */
export function sanitizeInvoicePdfFilename(codeOrId?: string | null): string {
  const clean = String(codeOrId || "order")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .slice(0, 64)
  return `GoRoBo-Invoice-${clean || "order"}.pdf`
}

/**
 * Neutralizes spreadsheet formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) and
 * RFC-4180 quotes values for safe CSV export.
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? "")
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  return `"${safe.replace(/"/g, '""')}"`
}

/**
 * Extracts an embedded HTTP(S) courier URL from pasted share text or prepends `https://`
 * to bare domain/path links while leaving invalid schemes or IPs untouched for strict
 * `isSafeOutboundUrl` validation.
 */
export function normalizeTrackingUrlInput(raw?: string | null): string | null {
  const trimmed = String(raw ?? "").trim()
  if (!trimmed) return null

  const embedded = trimmed.match(/https?:\/\/[^\s"'<>]+/i)
  if (embedded?.[0]) {
    return embedded[0].replace(/[),.;!?]+$/, "")
  }

  if (
    !/^[a-z][a-z0-9+.-]*:/i.test(trimmed) &&
    !trimmed.startsWith("//") &&
    !/^\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:\/|$)/.test(trimmed) &&
    /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/:?#][^\s]*)?$/i.test(trimmed)
  ) {
    return `https://${trimmed}`
  }

  return trimmed
}
