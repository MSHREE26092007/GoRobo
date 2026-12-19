import { readDelivery, sealDelivery } from "./private-delivery"
/**
 * Orders database layer. Vercel checkout requires shared order storage.
 * On a self-hosted instance, the local order store can serve as a fallback.
 */

import crypto from "crypto"
import { syncPendingOrders } from "./order-mirror"
import { scheduleAfterResponse } from "./background-task"
import { readJsonStore, resolveLocalStorePaths, writeJsonStore } from "./local-store"
import {
  formatOrderNotes,
  HISTORICAL_CUTOFF_ISO,
  HISTORICAL_PROFIT_INR,
  isHistoricalOrder,
  matchesOrderOwner,
  normalizePhoneForQuery,
  parseOrderNotes,
  type CreateOrderInput,
  type Order,
  type OrderItem,
  type OrderNotesPayload,
  type OrderStatus,
} from "./orders-local"

export {
  formatOrderNotes,
  HISTORICAL_CUTOFF_ISO,
  HISTORICAL_PROFIT_INR,
  isHistoricalOrder,
  parseOrderNotes,
  type CreateOrderInput,
  type Order,
  type OrderItem,
  type OrderNotesPayload,
  type OrderStatus,
}
import {
  getSupabaseAdmin,
  isSupabaseReachable,
  markSupabaseUnavailable,
} from "./supabase-server"
import {
  isPostgresConfigured,
  checkPostgresOrdersStatus,
  pgInsertOrder,
  pgFetchAllOrders,
  pgFetchOrdersForUser,
  queryNeon,
  pgUpdateOrder,
  pgDeleteOrder,
  pgSyncOrders,
  pgFindOrderByTracking,
} from "./postgres-db"
import { __registerServerOrderFallback } from "./gorobo-api"

function getSupabase() {
  return getSupabaseAdmin()
}

async function canQuerySupabase(): Promise<boolean> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return false
  const status = await isSupabaseReachable()
  return status.configured && status.reachable
}

// Shared domain types & note formatters live in ./orders-local and are re-exported above.

// Server-side in-memory cache fallback if disk writes fail on read-only filesystems
let serverMemoryOrders: Order[] = []

// ── Server Disk Helpers ─────────────────────────────────────────────────────
function getOrderStorePaths() {
  return resolveLocalStorePaths("orders.json", "gorobo-orders-fallback.json")
}

export function getLocalOrders(): Order[] {
  // Server-side: prefer authoritative primary data/orders.json before /tmp fallback
  const { exists, data } = readJsonStore<Order[]>(
    getOrderStorePaths(),
    [],
    (val): val is Order[] => Array.isArray(val)
  )
  return exists ? data : serverMemoryOrders
}

export function saveLocalOrders(orders: Order[]): boolean {
  // Server-side: keep in-memory copy updated and write to disk (project data/ or os.tmpdir() on read-only FS)
  serverMemoryOrders = orders
  return writeJsonStore(getOrderStorePaths(), orders, { required: false })
}

export function saveSingleLocalOrder(order: Order): boolean {
  const current = getLocalOrders()
  const idx = current.findIndex((o) => o.id === order.id)
  if (idx >= 0) {
    current[idx] = order
  } else {
    current.unshift(order)
  }
  return saveLocalOrders(current)
}

function generateTrackingCode(): string {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
  const bytes = new Uint8Array(8)
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    crypto.randomFillSync(bytes)
  }
  let code = ""
  for (let i = 0; i < 5; i++) {
    code += alphabet[bytes[i] % alphabet.length]
  }
  return `GRB-${code}`
}

function generateOrderId(): string {
  if (typeof globalThis !== "undefined" && typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID()
  }
  return crypto.randomUUID()
}

// ── Cloud Database Health Check (Neon Postgres primary, Supabase fallback) ────
export async function checkSupabaseStatus(): Promise<{ connected: boolean; tableExists: boolean; error?: string }> {
  if (isPostgresConfigured()) {
    const pgStatus = await checkPostgresOrdersStatus()
    if (pgStatus.connected && pgStatus.tableExists) {
      return pgStatus
    }
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return pgStatus
    }
  }

  try {
    const supabase = getSupabase()
    const { error } = await supabase.from("orders").select("id").limit(1)
    if (error) {
      if (error.code === "PGRST205" || error.message.includes("does not exist") || error.message.includes("schema cache")) {
        return { connected: true, tableExists: false, error: "The 'orders' table has not been created in Supabase yet." }
      }
      return { connected: false, tableExists: false, error: error.message }
    }
    return { connected: true, tableExists: true }
  } catch (e) {
    return { connected: false, tableExists: false, error: String(e) }
  }
}

// ── CRUD Operations ─────────────────────────────────────────────────────────

export class OrderStorageUnavailableError extends Error {
  constructor(message = "Shared order storage is unavailable") {
    super(message)
    this.name = "OrderStorageUnavailableError"
  }
}

function requiresSharedOrderStorage(): boolean {
  return process.env.VERCEL === "1"
}

function writesOrdersToSupabase(): boolean {
  return process.env.GOROBO_ORDER_STORAGE === "supabase"
}

/** Insert a new order (called from the cart checkout flow) */
export async function insertOrder(input: CreateOrderInput): Promise<Order> {
  const defaultTracking = generateTrackingCode()
  const structuredNotes = formatOrderNotes({
    userId: input.user_id,
    customerEmail: input.customer_email,
    doorstepAddress: input.doorstep_address,
    notes: input.notes,
  })

  const localOrder: Order = {
    id: generateOrderId(),
    created_at: new Date().toISOString(),
    customer_name: input.customer_name,
    phone: input.phone,
    delivery_mode: input.delivery_mode ?? "normal",
    items: input.items,
    subtotal: input.subtotal,
    status: "pending",
    tracking_number: defaultTracking,
    carrier: null,
    notes: input.notes ?? null,
    maps_url: input.maps_url ?? null,
    user_id: input.user_id ?? null,
    customer_email: input.customer_email ?? null,
    doorstep_address: input.doorstep_address ?? null,
    is_historical: false,
  }

  // Vercel's filesystem is instance-local, so it cannot serve as the order store.
  const supabaseOrderStorage = writesOrdersToSupabase()
  const requiresSharedStorage = requiresSharedOrderStorage() || supabaseOrderStorage
  const persistedDisk = !requiresSharedStorage && saveSingleLocalOrder(localOrder)

  // Save to shared Neon Postgres database when configured
  if (!supabaseOrderStorage && isPostgresConfigured()) {
    try {
      const pgOrder = await pgInsertOrder(localOrder, structuredNotes)
      if (pgOrder) {
        saveSingleLocalOrder(pgOrder)
        if (process.env.ORDER_MIRROR_TOKEN) {
          scheduleAfterResponse("order-sync", async () => { await syncPendingOrders() })
        }
        return pgOrder
      }
    } catch (err) {
      console.warn("[insertOrder] Neon Postgres insert notice (falling back):", err)
    }
  }

  // Save to Supabase Cloud Database (using Service Role admin authority on server)
  try {
    if (await canQuerySupabase()) {
      const supabase = getSupabase()
      const { data, error } = await supabase
        .from("orders")
        .insert({
          id: localOrder.id,
          customer_name: input.customer_name,
          phone: input.phone,
          delivery_mode: input.delivery_mode ?? "normal",
          items: input.items,
          subtotal: input.subtotal,
          status: "pending",
          tracking_number: defaultTracking,
          maps_url: input.maps_url ?? null,
          notes: structuredNotes,
        })
        .select()
        .single()

      if (!error && data) {
        const parsed = parseOrderNotes(data.notes)
        const mergedCloud: Order = {
          ...data,
          user_id: parsed.user_id || localOrder.user_id,
          customer_email: parsed.customer_email || localOrder.customer_email,
          doorstep_address: parsed.doorstep_address || localOrder.doorstep_address,
          estimated_delivery: parsed.estimated_delivery ?? null,
          estimated_delivery_updated_at: parsed.estimated_delivery_updated_at ?? null,
          notes: parsed.display_notes || localOrder.notes,
        }
        saveSingleLocalOrder(mergedCloud)
        return mergedCloud
      } else if (error) {
        console.warn("[insertOrder] Supabase insert failed:", error.message)
      }
    }
  } catch (err) {
    markSupabaseUnavailable(err instanceof Error ? err.message : String(err))
    console.warn("[insertOrder] Supabase network/client exception:", err)
  }

  if (requiresSharedStorage) throw new OrderStorageUnavailableError()

  if (!persistedDisk) {
    throw new Error("Unable to persist order to cloud database or local storage.")
  }

  return localOrder
}

/** Fetch all orders — admin use only */
export async function fetchAllOrders(): Promise<Order[]> {
  const initialLocal = getLocalOrders()
  const supabaseOrderStorage = writesOrdersToSupabase()
  let postgresOrders: Order[] = []

  if (isPostgresConfigured()) {
    try {
      const pgOrders = await pgFetchAllOrders()
      const latestLocal = getLocalOrders()
      const map = new Map<string, Order>()
      for (const row of pgOrders) {
        map.set(row.id, row)
      }
      for (const row of [...initialLocal, ...latestLocal]) {
        if (!map.has(row.id)) {
          map.set(row.id, row)
        }
      }
      const merged = Array.from(map.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      saveLocalOrders(merged)
      if (!supabaseOrderStorage) return merged
      postgresOrders = pgOrders
    } catch (err) {
      console.warn("[fetchAllOrders] Neon Postgres fetch error, fallback:", err)
    }
  }

  try {
    if (!(await canQuerySupabase())) {
      return supabaseOrderStorage ? getLocalOrders() : initialLocal
    }
    const supabase = getSupabase()
    const pageSize = 1000
    const maxPages = 20
    const data: any[] = []
    let fetchError: unknown = null

    for (let page = 0; page < maxPages; page++) {
      const { data: batch, error } = await supabase
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false })
        .range(page * pageSize, (page + 1) * pageSize - 1)
      if (error) {
        fetchError = error
        break
      }
      if (!batch || batch.length === 0) break
      data.push(...batch)
      if (batch.length < pageSize) break
    }

    if (!fetchError && data.length >= 0) {
      const latestLocal = getLocalOrders()
      const localLookup = [...initialLocal, ...latestLocal]
      const map = new Map(postgresOrders.map(order => [order.id, order]))
      // Supabase orders
      for (const row of data as any[]) {
        const parsed = parseOrderNotes(row.notes)
        const localMatch = localLookup.find((l) => l.id === row.id)
        const isHistorical =
          row.is_historical !== undefined
            ? Boolean(row.is_historical)
            : localMatch?.is_historical !== undefined
            ? Boolean(localMatch.is_historical)
            : new Date(row.created_at).getTime() < new Date(HISTORICAL_CUTOFF_ISO).getTime()

        const parsedOrder: Order = {
          ...row,
          user_id: parsed.user_id || row.user_id || null,
          customer_email: parsed.customer_email || row.customer_email || null,
          doorstep_address: parsed.doorstep_address || row.doorstep_address || null,
          carrier_tracking_url:
            readDelivery(row.id, row.notes) ||
            parsed.carrier_tracking_url ||
            row.courier_tracking_url ||
            row.carrier_tracking_url ||
            null,
          estimated_delivery: parsed.estimated_delivery ?? null,
          estimated_delivery_updated_at: parsed.estimated_delivery_updated_at ?? null,
          notes: parsed.display_notes !== undefined ? parsed.display_notes : row.notes,
          is_historical: isHistorical,
        }
        map.set(parsedOrder.id, parsedOrder)
      }
      // Re-merge latest local-only orders created while cloud query was in flight
      for (const row of localLookup) {
        if (!map.has(row.id)) {
          map.set(row.id, row)
        }
      }
      const merged = Array.from(map.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      saveLocalOrders(merged)
      return merged
    }
  } catch (err) {
    markSupabaseUnavailable(err instanceof Error ? err.message : String(err))
    console.warn("[fetchAllOrders] Supabase fetch error, fallback to local:", err)
  }

  return getLocalOrders()
}

/** Fetch orders for a verified customer across the active order stores. */
export async function fetchOrdersForUser(filters: {
  userId?: string | null
  phone?: string | null
  email?: string | null
}): Promise<Order[]> {
  const matchesFilters = (order: Order) => matchesOrderOwner(order, filters)

  if (isPostgresConfigured() && !writesOrdersToSupabase()) {
    try {
      const pgOrders = await pgFetchOrdersForUser(filters)
      const map = new Map<string, Order>()
      for (const order of pgOrders) {
        if (matchesFilters(order)) map.set(order.id, order)
      }
      for (const localOrder of getLocalOrders()) {
        if (!map.has(localOrder.id) && matchesFilters(localOrder)) {
          map.set(localOrder.id, localOrder)
        }
      }
      return Array.from(map.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
    } catch (err) {
      console.warn("[fetchOrdersForUser] Neon Postgres query warning, falling back:", err)
    }
  }

  const allOrders = await fetchAllOrders()
  return allOrders.filter(matchesFilters)
}

/** Hydrate encrypted delivery URL, ETA metadata, and display notes from stored order row. */
function hydrateOrderFromNotes(row: Order & { courier_tracking_url?: string | null }): Order {
  const parsed = parseOrderNotes(row.notes)
  return {
    ...row,
    user_id: parsed.user_id || row.user_id || null,
    customer_email: parsed.customer_email || row.customer_email || null,
    doorstep_address: parsed.doorstep_address || row.doorstep_address || null,
    carrier_tracking_url:
      readDelivery(row.id, row.notes) ||
      parsed.carrier_tracking_url ||
      row.courier_tracking_url ||
      row.carrier_tracking_url ||
      null,
    estimated_delivery: parsed.estimated_delivery ?? row.estimated_delivery ?? null,
    estimated_delivery_updated_at:
      parsed.estimated_delivery_updated_at ?? row.estimated_delivery_updated_at ?? null,
    notes: parsed.display_notes !== undefined ? parsed.display_notes : row.notes,
  }
}

/** Update an order (admin: change status, add tracking, notes, etc.) */
export async function updatePrivateOrder(
  id: string,
  patch: Partial<
    Pick<
      Order,
      | "status"
      | "payment_status"
      | "tracking_number"
      | "carrier"
      | "notes"
      | "invoice_number"
      | "invoice_generated_at"
      | "delivered_at"
      | "invoice_url"
      | "carrier_tracking_url"
      | "estimated_delivery"
      | "estimated_delivery_updated_at"
    >
  >,
): Promise<Order | null> {
  const requiresShared = requiresSharedOrderStorage()
  const postgres = isPostgresConfigured()
  const supabaseReady = !postgres ? await canQuerySupabase().catch(() => false) : false
  const localOnly = !postgres && !supabaseReady && !requiresShared
  let rawRow: (Order & { courier_tracking_url?: string | null }) | undefined
  if (postgres) {
    const rows = await queryNeon<Order & { courier_tracking_url?: string | null }>(
      "SELECT * FROM public.orders WHERE id = $1::uuid",
      [id]
    )
    rawRow = rows[0]
  } else if (localOnly) {
    rawRow = getLocalOrders().find((order) => order.id === id)
  } else if (supabaseReady) {
    const { data, error } = await getSupabase().from("orders").select("*").eq("id", id).maybeSingle()
    if (error) throw error
    rawRow = (data as (Order & { courier_tracking_url?: string | null })) || undefined
  } else {
    throw new OrderStorageUnavailableError()
  }
  if (!rawRow) return null

  const rawNotes = rawRow.notes
  const existing = hydrateOrderFromNotes(rawRow)

  const finalPatch: Partial<Order> & { courier_tracking_url?: string | null } = { ...patch }
  for (const key of Object.keys(finalPatch) as (keyof typeof finalPatch)[]) {
    if (finalPatch[key] === undefined) delete finalPatch[key]
  }

  const previous = parseOrderNotes(rawNotes)
  const nextEstimatedDelivery =
    patch.estimated_delivery !== undefined
      ? patch.estimated_delivery || null
      : (previous.estimated_delivery ?? existing.estimated_delivery ?? null)
  const nextEstimatedDeliveryUpdatedAt =
    patch.estimated_delivery !== undefined
      ? nextEstimatedDelivery
        ? patch.estimated_delivery_updated_at || new Date().toISOString()
        : null
      : (previous.estimated_delivery_updated_at ?? existing.estimated_delivery_updated_at ?? null)

  if (patch.estimated_delivery !== undefined) {
    finalPatch.estimated_delivery = nextEstimatedDelivery
    finalPatch.estimated_delivery_updated_at = nextEstimatedDeliveryUpdatedAt
  }

  // Status-only saves must leave encrypted delivery and ETA metadata untouched unless changing notes/tracking/ETA.
  if (
    patch.notes !== undefined ||
    patch.carrier_tracking_url !== undefined ||
    patch.estimated_delivery !== undefined ||
    patch.estimated_delivery_updated_at !== undefined
  ) {
    let metadata: Record<string, unknown> = {}
    try {
      const parsed = JSON.parse(rawNotes || "null")
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) metadata = parsed
    } catch { /* plain text note */ }
    // Keep private links encrypted inside notes.privateDelivery and never write carrier_tracking_url directly to Postgres.
    if (patch.carrier_tracking_url !== undefined) {
      metadata.privateDelivery = patch.carrier_tracking_url ? sealDelivery(id, patch.carrier_tracking_url) : null
      if ("courier_tracking_url" in rawRow) finalPatch.courier_tracking_url = null
    }
    delete finalPatch.carrier_tracking_url
    const url =
      patch.carrier_tracking_url === undefined
        ? metadata.privateDelivery
          ? null
          : previous.carrier_tracking_url ?? existing.carrier_tracking_url
        : null
    if (
      Object.keys(metadata).length ||
      url ||
      nextEstimatedDelivery ||
      patch.estimated_delivery !== undefined ||
      existing.user_id ||
      existing.customer_email ||
      existing.doorstep_address ||
      patch.notes !== undefined
    ) {
      finalPatch.notes = JSON.stringify({
        ...metadata,
        userId: previous.user_id ?? existing.user_id ?? null,
        customerEmail: previous.customer_email ?? existing.customer_email ?? null,
        doorstepAddress: previous.doorstep_address ?? existing.doorstep_address ?? null,
        carrierTrackingUrl: url ?? null,
        estimatedDelivery: nextEstimatedDelivery,
        estimatedDeliveryUpdatedAt: nextEstimatedDeliveryUpdatedAt,
        customNote: patch.notes === undefined ? previous.display_notes : patch.notes,
      })
    }
  }

  let invoicePatch: Record<string, unknown> = { ...finalPatch }
  // Auto-generate certified invoice if marked as delivered
  if (patch.status === "delivered") {
    const rawCode = patch.tracking_number || existing?.tracking_number || ""
    const trackingCode = /^GRB-[a-z0-9-]+$/i.test(rawCode) ? rawCode : id.slice(0, 8).toUpperCase()
    const invoiceNumber = patch.invoice_number || existing?.invoice_number || `INV-${trackingCode}-${new Date().getFullYear()}`
    const invoiceGeneratedAt = patch.invoice_generated_at || existing?.invoice_generated_at || new Date().toISOString()
    const deliveredAt = patch.delivered_at || existing?.delivered_at || new Date().toISOString()
    const invoiceUrl = patch.invoice_url || existing?.invoice_url || `/api/pdf?orderId=${encodeURIComponent(id)}`

    invoicePatch = {
      ...invoicePatch,
      invoice_number: invoiceNumber,
      invoice_generated_at: invoiceGeneratedAt,
      delivered_at: deliveredAt,
      invoice_url: invoiceUrl,
    }
  }

  let saved: Order | null
  if (postgres) {
    saved = await pgUpdateOrder(id, invoicePatch)
  } else if (localOnly) {
    saved = { ...rawRow, ...(invoicePatch as Partial<Order>) }
  } else {
    const supabasePatch: Record<string, unknown> = { ...invoicePatch }
    delete supabasePatch.estimated_delivery
    delete supabasePatch.estimated_delivery_updated_at
    const { data, error } = await getSupabase().from("orders")
      .update(supabasePatch).eq("id", id).select().single()
    if (error) throw error
    saved = data as Order
  }
  if (!saved || (patch.status && saved.status !== patch.status)) {
    throw new Error("Order database did not confirm the update")
  }
  if (!postgres) {
    saveSingleLocalOrder(saved)
    saved = hydrateOrderFromNotes(saved)
  } else {
    saveSingleLocalOrder(saved)
  }
  if (patch.carrier_tracking_url && saved.carrier_tracking_url !== patch.carrier_tracking_url) {
    throw new Error("Private delivery save could not be verified")
  }
  return saved
}

export async function updateOrder(
  id: string,
  patch: Partial<
    Pick<
      Order,
      | "status"
      | "payment_status"
      | "tracking_number"
      | "carrier"
      | "notes"
      | "invoice_number"
      | "invoice_generated_at"
      | "delivered_at"
      | "invoice_url"
      | "carrier_tracking_url"
      | "estimated_delivery"
      | "estimated_delivery_updated_at"
    >
  >,
): Promise<Order | null> {
  if (
    patch.carrier_tracking_url !== undefined ||
    patch.notes !== undefined ||
    patch.estimated_delivery !== undefined ||
    patch.estimated_delivery_updated_at !== undefined
  ) {
    return updatePrivateOrder(id, patch)
  }
  const requiresSharedStorage = requiresSharedOrderStorage()
  let sharedOrderNotFound = false
  const local = getLocalOrders()
  const idx = local.findIndex((o) => o.id === id)
  let existing: Order | null = idx >= 0 ? local[idx] : null
  if (!existing) {
    existing = await findOrderByTracking(id, { allowPhone: false, allowPrefix: false }).catch(() => null)
  }
  let updatedOrder: Order | null = null

  let finalPatch: Partial<Order> = { ...patch }

  // Keep encrypted notes unchanged on status-only updates.
  // Auto-generate certified invoice if marked as delivered
  if (patch.status === "delivered") {
    const resolvedTracking =
      patch.tracking_number !== undefined ? patch.tracking_number : existing?.tracking_number
    const trackingCode = resolvedTracking || id.slice(0, 8).toUpperCase()
    const invoiceNumber =
      patch.invoice_number || existing?.invoice_number || `INV-${trackingCode}-${new Date().getFullYear()}`
    const invoiceGeneratedAt =
      patch.invoice_generated_at || existing?.invoice_generated_at || new Date().toISOString()
    const deliveredAt = patch.delivered_at || existing?.delivered_at || new Date().toISOString()
    const invoiceUrl =
      patch.invoice_url || existing?.invoice_url || `/api/pdf?orderId=${encodeURIComponent(id)}`

    finalPatch = {
      ...finalPatch,
      invoice_number: invoiceNumber,
      invoice_generated_at: invoiceGeneratedAt,
      delivered_at: deliveredAt,
      invoice_url: invoiceUrl,
    }
  }

  if (idx >= 0 && !requiresSharedStorage) {
    local[idx] = { ...local[idx], ...finalPatch }
    saveLocalOrders(local)
    updatedOrder = local[idx]
  }

  if (isPostgresConfigured()) {
    try {
      const pgUpdated = await pgUpdateOrder(id, finalPatch)
      if (pgUpdated) {
        saveSingleLocalOrder(pgUpdated)
        return pgUpdated
      }
      sharedOrderNotFound = true
    } catch (err) {
      if (requiresSharedStorage && !(await canQuerySupabase().catch(() => false))) {
        throw new OrderStorageUnavailableError("Order update failed in shared database.")
      }
      console.warn("[updateOrder] Neon Postgres update notice (falling back):", err)
    }
  }

  try {
    if (await canQuerySupabase()) {
      const supabase = getSupabase()
      const supabasePatch: Record<string, unknown> = { ...finalPatch }
      if ("carrier_tracking_url" in supabasePatch) {
        supabasePatch.courier_tracking_url = supabasePatch.carrier_tracking_url
        delete supabasePatch.carrier_tracking_url
      }
      delete supabasePatch.estimated_delivery
      delete supabasePatch.estimated_delivery_updated_at
      const { data, error } = await supabase
        .from("orders")
        .update(supabasePatch)
        .eq("id", id)
        .select()
        .single()

      if (!error && data) {
        const hydrated = hydrateOrderFromNotes(data)
        const merged = {
          ...hydrated,
          ...finalPatch,
          user_id: hydrated.user_id || existing?.user_id || null,
          customer_email: hydrated.customer_email || existing?.customer_email || null,
          doorstep_address: hydrated.doorstep_address || existing?.doorstep_address || null,
          carrier_tracking_url: hydrated.carrier_tracking_url || existing?.carrier_tracking_url || null,
          estimated_delivery: hydrated.estimated_delivery ?? existing?.estimated_delivery ?? null,
          estimated_delivery_updated_at:
            hydrated.estimated_delivery_updated_at ?? existing?.estimated_delivery_updated_at ?? null,
          notes: hydrated.notes !== undefined ? hydrated.notes : existing?.notes ?? null,
        } as Order
        saveSingleLocalOrder(merged)
        return merged
      } else if (error) {
        if (error.code === "PGRST116") sharedOrderNotFound = true
        // Fallback: update core schema columns if custom invoice columns are not in Supabase table
        const corePatch: Record<string, unknown> = {
          ...(finalPatch.status !== undefined && { status: finalPatch.status }),
          ...(finalPatch.tracking_number !== undefined && { tracking_number: finalPatch.tracking_number }),
          ...(finalPatch.carrier !== undefined && { carrier: finalPatch.carrier }),
          ...(finalPatch.notes !== undefined && { notes: finalPatch.notes }),
        }
        const fallback = await supabase
          .from("orders")
          .update(corePatch)
          .eq("id", id)
          .select()
          .single()
        if (!fallback.error && fallback.data) {
          const merged = { ...fallback.data, ...finalPatch } as Order
          saveSingleLocalOrder(merged)
          return merged
        }
      }
    }
  } catch (err) {
    markSupabaseUnavailable(err instanceof Error ? err.message : String(err))
    console.warn("[updateOrder] Supabase update failed:", err)
  }

  if (requiresSharedStorage && !sharedOrderNotFound) {
    throw new OrderStorageUnavailableError()
  }

  return updatedOrder
}

/** Delete an order from local storage and cloud database; fails closed if a configured cloud backend rejects deletion. */
export async function deleteOrder(id: string): Promise<boolean> {
  const supabaseOrderStorage = writesOrdersToSupabase()
  const requiresSharedStorage = requiresSharedOrderStorage()
  const local = getLocalOrders()
  const removedSnapshot = local.find((o) => o.id === id)
  let cloudAttempted = false
  let cloudDeleted = false

  if (isPostgresConfigured()) {
    cloudAttempted = true
    try {
      const deleted = await pgDeleteOrder(id)
      if (!deleted && !supabaseOrderStorage) {
        return false
      }
      cloudDeleted = deleted
    } catch (err) {
      console.warn("[deleteOrder] Neon Postgres delete failed:", err)
      if (requiresSharedStorage) throw new OrderStorageUnavailableError()
      return false
    }
  }

  try {
    if (await canQuerySupabase()) {
      cloudAttempted = true
      const supabase = getSupabase()
      const { data, error } = await supabase.from("orders").delete().eq("id", id).select("id")
      if (error) {
        console.warn("[deleteOrder] Supabase delete failed:", error.message)
        if (!cloudDeleted && !requiresSharedStorage) return false
      } else if (data?.length || !supabaseOrderStorage) {
        cloudDeleted = true
      } else if (!cloudDeleted) {
        return false
      }
    }
  } catch (err) {
    markSupabaseUnavailable(err instanceof Error ? err.message : String(err))
    console.warn("[deleteOrder] Supabase delete failed:", err)
    if (!cloudDeleted && !requiresSharedStorage) return false
  }

  if (requiresSharedStorage && !cloudDeleted) throw new OrderStorageUnavailableError()

  if (cloudAttempted && !cloudDeleted) {
    return false
  }

  if (removedSnapshot) {
    const filtered = getLocalOrders().filter((o) => o.id !== id)
    saveLocalOrders(filtered)
  }

  return true
}

/** Sync all local orders (new inserts AND locally mutated records) to cloud database */
export async function syncLocalOrdersToCloud(): Promise<{ syncedCount: number; errors: number; message: string }> {
  const local = getLocalOrders()
  if (local.length === 0) return { syncedCount: 0, errors: 0, message: "No orders found to sync." }

  if (writesOrdersToSupabase()) {
    return { syncedCount: 0, errors: 0, message: "Orders are already stored in their respective databases." }
  }

  if (isPostgresConfigured()) {
    try {
      return await pgSyncOrders(local, formatOrderNotes)
    } catch (err) {
      console.warn("[syncLocalOrdersToCloud] Neon Postgres sync warning:", err)
      if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
        return { syncedCount: 0, errors: 1, message: String(err) }
      }
    }
  }

  try {
    const supabase = getSupabase()
    const { data: cloudOrders, error: fetchErr } = await supabase
      .from("orders")
      .select("id, status, payment_status, tracking_number, carrier, delivered_at")

    if (fetchErr) {
      return { syncedCount: 0, errors: 1, message: fetchErr.message }
    }

    const cloudMap = new Map<string, {
      status?: string
      payment_status?: string | null
      tracking_number?: string | null
      carrier?: string | null
      delivered_at?: string | null
    }>()
    for (const row of (cloudOrders || []) as Array<Record<string, unknown>>) {
      cloudMap.set(String(row.id), {
        status: typeof row.status === "string" ? row.status : undefined,
        payment_status: typeof row.payment_status === "string" ? row.payment_status : null,
        tracking_number: typeof row.tracking_number === "string" ? row.tracking_number : null,
        carrier: typeof row.carrier === "string" ? row.carrier : null,
        delivered_at: typeof row.delivered_at === "string" ? row.delivered_at : null,
      })
    }

    const toUpload = local.filter((o) => {
      const existingCloud = cloudMap.get(o.id)
      if (!existingCloud) return true
      return (
        existingCloud.status !== o.status ||
        (o.payment_status && existingCloud.payment_status !== o.payment_status) ||
        (o.tracking_number ?? null) !== (existingCloud.tracking_number ?? null) ||
        (o.carrier ?? null) !== (existingCloud.carrier ?? null) ||
        (o.delivered_at ?? null) !== (existingCloud.delivered_at ?? null)
      )
    })

    if (toUpload.length === 0) {
      return { syncedCount: 0, errors: 0, message: `All ${local.length} orders are already in cloud sync.` }
    }

    let synced = 0
    let errs = 0
    for (const order of toUpload) {
      const notesPayload =
        order.user_id ||
        order.customer_email ||
        order.doorstep_address ||
        order.carrier_tracking_url ||
        order.estimated_delivery
          ? formatOrderNotes({
              userId: order.user_id,
              customerEmail: order.customer_email,
              doorstepAddress: order.doorstep_address,
              carrierTrackingUrl: order.carrier_tracking_url,
              estimatedDelivery: order.estimated_delivery,
              estimatedDeliveryUpdatedAt: order.estimated_delivery_updated_at,
              notes: order.notes,
            })
          : order.notes

      const { error: insErr } = await supabase.from("orders").upsert({
        id: order.id,
        customer_name: order.customer_name,
        phone: order.phone,
        delivery_mode: order.delivery_mode,
        items: order.items,
        subtotal: order.subtotal,
        status: order.status,
        payment_status: order.payment_status ?? "pending",
        tracking_number: order.tracking_number,
        carrier: order.carrier,
        delivered_at: order.delivered_at ?? null,
        invoice_number: order.invoice_number ?? null,
        notes: notesPayload,
        maps_url: order.maps_url,
        created_at: order.created_at,
      })
      if (!insErr) {
        synced++
      } else {
        errs++
        console.warn("[syncLocalOrdersToCloud] Upsert error for:", order.id, insErr)
      }
    }

    return {
      syncedCount: synced,
      errors: errs,
      message: `Synced ${synced} order(s) successfully to Supabase!${errs > 0 ? ` (${errs} errors)` : ""}`,
    }
  } catch (e) {
    return { syncedCount: 0, errors: 1, message: String(e) }
  }
}

/** Find an order by tracking number, order ID, or (optionally) 6+ digit phone number */
export async function findOrderByTracking(
  searchQuery: string,
  options: { allowPhone?: boolean; allowPrefix?: boolean } = {}
): Promise<Order | null> {
  const clean = searchQuery.trim()
  if (!clean) return null
  const cleanLower = clean.toLowerCase()
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean)
  const cleanDigits = clean.replace(/\D/g, "")
  const normalizedDigits = normalizePhoneForQuery(clean)
  const allowPhoneMatch =
    options.allowPhone !== false && normalizedDigits.length >= 6 && !cleanLower.startsWith("grb-")
  const allowPrefixMatch = options.allowPrefix !== false

  // Demo fallback for instant preview & transition testing
  if (cleanLower === "demo" || cleanLower === "grb-demo" || cleanLower === "track-demo") {
    return {
      id: "00000000-0000-0000-0000-000000000001",
      created_at: new Date(Date.now() - 3600 * 3.5 * 1000).toISOString(),
      customer_name: "Demo Explorer",
      phone: "9150474495",
      delivery_mode: "buzz",
      items: [
        { itemId: "GRB-0001", name: "Arduino Uno R3 ATmega328P Development Board", quantity: 1, price: 499 },
        { itemId: "GRB-0042", name: "SG90 9g Micro Servo Motor with Accessories", quantity: 2, price: 120 },
        { itemId: "GRB-0105", name: "HC-SR04 Ultrasonic Distance Sensor Module", quantity: 1, price: 145 },
      ],
      subtotal: 884,
      status: "shipped",
      tracking_number: "GRB-DEMO",
      carrier: "Go RoBo Buzz Express · Dunzo / Porter",
      notes: "Components inspected, packaged with electrostatic shielding and dispatched.",
      maps_url: "https://maps.google.com/?q=Chennai",
    }
  }

  // 1. Check Neon Postgres first when configured
  if (isPostgresConfigured()) {
    try {
      const pgMatch = await pgFindOrderByTracking(clean, options)
      if (pgMatch) return pgMatch
    } catch (err) {
      console.warn("[findOrderByTracking] Neon Postgres search note:", err)
    }
  }

  // 2. Check Supabase when reachable
  try {
    if (await canQuerySupabase()) {
      const supabase = getSupabase()
      let query = supabase.from("orders").select("*")

      if (isUuid) {
        query = query.or(`id.eq.${clean},tracking_number.ilike.${clean}`)
      } else if (allowPhoneMatch) {
        const tailDigits = normalizedDigits.slice(-10)
        query = query.or(
          `tracking_number.ilike.${clean},phone.ilike.%${clean}%,phone.ilike.%${tailDigits}%`
        )
      } else {
        query = query.ilike("tracking_number", clean)
      }

      const { data, error } = await query.limit(5)

      if (!error && data && data.length > 0) {
        const direct = data.find(
          (d: any) =>
            d.tracking_number?.toLowerCase() === cleanLower ||
            d.id?.toLowerCase() === cleanLower
        )
        const phoneMatch = allowPhoneMatch
          ? data.find((d: any) => {
              const storedNorm = normalizePhoneForQuery(d.phone || "")
              const storedDigits = (d.phone || "").replace(/\D/g, "")
              return storedNorm.includes(normalizedDigits) || (cleanDigits.length > 0 && storedDigits.includes(cleanDigits))
            })
          : undefined
        const matched = direct || phoneMatch || null

        if (matched) {
          return hydrateOrderFromNotes(matched)
        }
      }
    }
  } catch (err) {
    markSupabaseUnavailable(err instanceof Error ? err.message : String(err))
    console.warn("[findOrderByTracking] Supabase search note:", err)
  }

  // 3. Fallback to local storage (exact tracking/ID match strictly before partial/phone match)
  const local = getLocalOrders()
  const direct = local.find(
    (o) =>
      o.tracking_number?.toLowerCase() === cleanLower ||
      o.id.toLowerCase() === cleanLower
  )
  if (direct) return hydrateOrderFromNotes(direct)

  const prefixMatch =
    allowPrefixMatch && cleanLower.length >= 6 && !cleanLower.startsWith("grb-")
      ? local.find((o) => o.id.toLowerCase().startsWith(cleanLower))
      : undefined
  if (prefixMatch) return hydrateOrderFromNotes(prefixMatch)

  const phoneMatch = allowPhoneMatch
    ? local.find((o) => {
        const storedNorm = normalizePhoneForQuery(o.phone || "")
        const storedDigits = (o.phone || "").replace(/\D/g, "")
        return storedNorm.includes(normalizedDigits) || (cleanDigits.length > 0 && storedDigits.includes(cleanDigits))
      })
    : undefined

  return phoneMatch ? hydrateOrderFromNotes(phoneMatch) : null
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

if (typeof window === "undefined") {
  __registerServerOrderFallback(insertOrder)
}
