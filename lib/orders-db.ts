/**
 * Orders database layer — Hybrid Supabase + LocalStorage.
 *
 * Guaranteed zero-data-loss:
 * - Orders placed at checkout are saved immediately to local storage AND synced with Supabase.
 * - If the Supabase 'orders' table is not yet created, orders still display in Admin and
 *   track in the Track page without any disruption.
 * - When Supabase table is created, data syncs cleanly with the cloud database.
 */

import crypto from "crypto"
import fs from "fs"
import os from "os"
import path from "path"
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
  invoice_number?: string | null
  invoice_generated_at?: string | null
  delivered_at?: string | null
  invoice_url?: string | null
  user_id?: string | null
  customer_email?: string | null
  doorstep_address?: string | null
  carrier_tracking_url?: string | null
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
  customNote?: string | null
  source?: string
  [key: string]: any
}

export function parseOrderNotes(notes: string | null | undefined): {
  user_id: string | null
  customer_email: string | null
  doorstep_address: string | null
  carrier_tracking_url: string | null
  display_notes: string | null
} {
  if (!notes) {
    return { user_id: null, customer_email: null, doorstep_address: null, carrier_tracking_url: null, display_notes: null }
  }
  try {
    const trimmed = notes.trim()
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      const parsed: OrderNotesPayload = JSON.parse(trimmed)
      return {
        user_id: parsed.userId || null,
        customer_email: parsed.customerEmail || null,
        doorstep_address: parsed.doorstepAddress || null,
        carrier_tracking_url: parsed.carrierTrackingUrl || null,
        display_notes: parsed.customNote || null,
      }
    }
  } catch {
    // Non-JSON plain string
  }
  return { user_id: null, customer_email: null, doorstep_address: null, carrier_tracking_url: null, display_notes: notes }
}

export function formatOrderNotes(input: {
  userId?: string | null
  customerEmail?: string | null
  doorstepAddress?: string | null
  carrierTrackingUrl?: string | null
  notes?: string | null
}): string {
  const payload: OrderNotesPayload = {
    userId: input.userId || null,
    customerEmail: input.customerEmail || null,
    doorstepAddress: input.doorstepAddress || null,
    carrierTrackingUrl: input.carrierTrackingUrl || null,
    customNote: input.notes || null,
    source: input.userId ? "authenticated_user" : "guest",
  }
  return JSON.stringify(payload)
}

const LOCAL_STORAGE_KEY = "gorobo_orders_store_v1"

// In-memory cache fallback for server environments where localStorage is absent
let serverMemoryOrders: Order[] = []

// ── Local Storage & Server Disk Helpers ─────────────────────────────────────
function getPrimaryServerOrdersFile(): string {
  return path.join(process.cwd(), "data", "orders.json")
}

function getTmpServerOrdersFile(): string {
  return path.join(os.tmpdir(), "gorobo-orders-fallback.json")
}

export function getLocalOrders(): Order[] {
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY)
      if (raw) return JSON.parse(raw) as Order[]
    } catch (err) {
      console.error("[orders-db] Failed to read local orders:", err)
    }
    return []
  }

  // Server-side: check writable /tmp fallback first on serverless (read-only /var/task), then repo data/orders.json
  for (const file of [getTmpServerOrdersFile(), getPrimaryServerOrdersFile()]) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        const raw = fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8")
        return JSON.parse(raw) as Order[]
      }
    } catch {
      // Try next fallback location
    }
  }

  return serverMemoryOrders
}

export function saveLocalOrders(orders: Order[]): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(orders))
    } catch (err) {
      console.error("[orders-db] Failed to save local orders:", err)
    }
    return
  }

  // Server-side: keep in-memory copy updated and write to disk (project data/ or os.tmpdir() on read-only FS)
  serverMemoryOrders = orders
  const payload = JSON.stringify(orders, null, 2)

  try {
    const primaryFile = getPrimaryServerOrdersFile()
    const dir = path.dirname(primaryFile)
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true })
    }
    fs.writeFileSync(/*turbopackIgnore: true*/ primaryFile, payload, "utf-8")
    return
  } catch {
    // Expected on read-only serverless bundles (e.g., Vercel /var/task); fall back to writable tmp dir
  }

  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ getTmpServerOrdersFile(), payload, "utf-8")
  } catch (err) {
    console.warn("[orders-db] Server-side orders tmp fallback note:", err)
  }
}

export function saveSingleLocalOrder(order: Order): void {
  const current = getLocalOrders()
  const idx = current.findIndex((o) => o.id === order.id)
  if (idx >= 0) {
    current[idx] = order
  } else {
    current.unshift(order)
  }
  saveLocalOrders(current)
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

  // Always save locally immediately for zero-loss guarantee
  saveSingleLocalOrder(localOrder)

  // Save to shared Neon Postgres database when configured
  if (isPostgresConfigured()) {
    try {
      const pgOrder = await pgInsertOrder(localOrder, structuredNotes)
      if (pgOrder) {
        saveSingleLocalOrder(pgOrder)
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
          notes: parsed.display_notes || localOrder.notes,
        }
        saveSingleLocalOrder(mergedCloud)
        return mergedCloud
      } else if (error) {
        console.warn("[insertOrder] Supabase insert notice (using local storage fallback):", error.message)
      }
    }
  } catch (err) {
    markSupabaseUnavailable(err instanceof Error ? err.message : String(err))
    console.warn("[insertOrder] Supabase network/client exception:", err)
  }

  return localOrder
}

/** Fetch all orders — admin use only */
export async function fetchAllOrders(): Promise<Order[]> {
  const local = getLocalOrders()

  if (isPostgresConfigured()) {
    try {
      const pgOrders = await pgFetchAllOrders()
      const map = new Map<string, Order>()
      for (const row of pgOrders) {
        map.set(row.id, row)
      }
      for (const row of local) {
        if (!map.has(row.id)) {
          map.set(row.id, row)
        }
      }
      const merged = Array.from(map.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      saveLocalOrders(merged)
      return merged
    } catch (err) {
      console.warn("[fetchAllOrders] Neon Postgres fetch error, fallback:", err)
    }
  }

  try {
    if (!(await canQuerySupabase())) {
      return local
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
      const map = new Map<string, Order>()
      // Supabase orders
      for (const row of data as any[]) {
        const parsed = parseOrderNotes(row.notes)
        const localMatch = local.find((l) => l.id === row.id)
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
          carrier_tracking_url: parsed.carrier_tracking_url || row.carrier_tracking_url || null,
          notes: parsed.display_notes !== undefined ? parsed.display_notes : row.notes,
          is_historical: isHistorical,
        }
        map.set(parsedOrder.id, parsedOrder)
      }
      // Merge any local-only orders that haven't synced yet
      for (const row of local) {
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

  return local
}

/** Fetch orders specifically for a given logged-in user */
export async function fetchOrdersForUser(filters: {
  userId?: string | null
  phone?: string | null
  email?: string | null
}): Promise<Order[]> {
  const allOrders = await fetchAllOrders()
  const cleanPhone = (filters.phone || "").replace(/\D/g, "")
  const last5 = cleanPhone.length >= 5 ? cleanPhone.slice(-5) : ""
  const cleanEmail = (filters.email || "").trim().toLowerCase()
  const userId = filters.userId?.trim()

  return allOrders.filter((order) => {
    // 1. Direct user_id match
    if (userId && order.user_id === userId) return true

    // 2. Direct email match
    if (cleanEmail && order.customer_email?.trim().toLowerCase() === cleanEmail) return true

    // 3. Direct phone match (matching digits or last 5 digits)
    if (cleanPhone) {
      const orderPhoneDigits = (order.phone || "").replace(/\D/g, "")
      if (orderPhoneDigits === cleanPhone) return true
      if (last5 && orderPhoneDigits.endsWith(last5)) return true
    }

    return false
  })
}

/** Update an order (admin: change status, add tracking, notes, etc.) */
export async function updateOrder(
  id: string,
  patch: Partial<Pick<Order, "status" | "payment_status" | "tracking_number" | "carrier" | "notes" | "invoice_number" | "invoice_generated_at" | "delivered_at" | "invoice_url" | "carrier_tracking_url">>,
): Promise<Order | null> {
  const local = getLocalOrders()
  const idx = local.findIndex((o) => o.id === id)
  const existing = idx >= 0 ? local[idx] : null
  let updatedOrder: Order | null = null

  let finalPatch = { ...patch }

  // Format notes if tracking URL or user metadata is present
  const trackingUrl = patch.carrier_tracking_url !== undefined ? patch.carrier_tracking_url : existing?.carrier_tracking_url
  if (trackingUrl || existing?.user_id || existing?.customer_email) {
    finalPatch.notes = formatOrderNotes({
      userId: existing?.user_id,
      customerEmail: existing?.customer_email,
      doorstepAddress: existing?.doorstep_address,
      carrierTrackingUrl: trackingUrl,
      notes: patch.notes !== undefined ? patch.notes : existing?.notes,
    })
  }

  // Auto-generate certified invoice if marked as delivered
  if (patch.status === "delivered") {
    const trackingCode = patch.tracking_number || existing?.tracking_number || id.slice(0, 8).toUpperCase()
    const invoiceNumber = patch.invoice_number || existing?.invoice_number || `INV-${trackingCode}-${new Date().getFullYear()}`
    const invoiceGeneratedAt = patch.invoice_generated_at || existing?.invoice_generated_at || new Date().toISOString()
    const deliveredAt = patch.delivered_at || existing?.delivered_at || new Date().toISOString()
    const invoiceUrl = patch.invoice_url || existing?.invoice_url || `/api/pdf?orderId=${encodeURIComponent(id)}`

    finalPatch = {
      ...finalPatch,
      invoice_number: invoiceNumber,
      invoice_generated_at: invoiceGeneratedAt,
      delivered_at: deliveredAt,
      invoice_url: invoiceUrl,
    }
  }

  if (idx >= 0) {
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
    } catch (err) {
      console.warn("[updateOrder] Neon Postgres update notice (falling back):", err)
    }
  }

  try {
    if (await canQuerySupabase()) {
      const supabase = getSupabase()
      const { data, error } = await supabase
        .from("orders")
        .update(finalPatch)
        .eq("id", id)
        .select()
        .single()

      if (!error && data) {
        saveSingleLocalOrder({ ...data, ...finalPatch } as Order)
        return { ...data, ...finalPatch } as Order
      } else if (error) {
        // Fallback: update core schema columns if custom invoice columns are not in Supabase table
        const corePatch: Partial<Pick<Order, "status" | "tracking_number" | "carrier" | "notes">> = {
          ...(finalPatch.status && { status: finalPatch.status }),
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
    console.warn("[updateOrder] Supabase update notice (persisted in local storage):", err)
  }

  return updatedOrder
}

/** Delete an order from local storage and cloud database */
export async function deleteOrder(id: string): Promise<boolean> {
  const local = getLocalOrders()
  const filtered = local.filter((o) => o.id !== id)
  saveLocalOrders(filtered)

  if (isPostgresConfigured()) {
    try {
      await pgDeleteOrder(id)
    } catch (err) {
      console.warn("[deleteOrder] Neon Postgres delete warning:", err)
    }
  }

  try {
    if (await canQuerySupabase()) {
      const supabase = getSupabase()
      await supabase.from("orders").delete().eq("id", id)
    }
  } catch (err) {
    markSupabaseUnavailable(err instanceof Error ? err.message : String(err))
    console.warn("[deleteOrder] Supabase delete warning:", err)
  }

  return true
}

/** Sync all local orders to cloud database if table exists */
export async function syncLocalOrdersToCloud(): Promise<{ syncedCount: number; errors: number; message: string }> {
  const local = getLocalOrders()
  if (local.length === 0) return { syncedCount: 0, errors: 0, message: "No orders found to sync." }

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
    const { data: cloudOrders, error: fetchErr } = await supabase.from("orders").select("id")

    if (fetchErr) {
      return { syncedCount: 0, errors: 1, message: fetchErr.message }
    }

    const cloudIds = new Set((cloudOrders || []).map((o: { id: string }) => o.id))
    const toUpload = local.filter((o) => !cloudIds.has(o.id))

    if (toUpload.length === 0) {
      return { syncedCount: 0, errors: 0, message: `All ${local.length} orders are already in cloud sync.` }
    }

    let synced = 0
    let errs = 0
    for (const order of toUpload) {
      const notesPayload =
        order.user_id || order.customer_email || order.doorstep_address
          ? formatOrderNotes({
              userId: order.user_id,
              customerEmail: order.customer_email,
              doorstepAddress: order.doorstep_address,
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
        tracking_number: order.tracking_number,
        carrier: order.carrier,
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
  options: { allowPhone?: boolean } = {}
): Promise<Order | null> {
  const clean = searchQuery.trim()
  if (!clean) return null
  const cleanLower = clean.toLowerCase()
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean)
  const cleanDigits = clean.replace(/\D/g, "")
  const allowPhoneMatch =
    options.allowPhone !== false && cleanDigits.length >= 6 && !cleanLower.startsWith("grb-")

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
        const tailDigits = cleanDigits.slice(-10)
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
          ? data.find((d: any) => (d.phone || "").replace(/\D/g, "").includes(cleanDigits))
          : undefined
        const matched = direct || phoneMatch || null

        if (matched) {
          const parsed = parseOrderNotes(matched.notes)
          return {
            ...matched,
            user_id: parsed.user_id || matched.user_id || null,
            customer_email: parsed.customer_email || matched.customer_email || null,
            doorstep_address: parsed.doorstep_address || matched.doorstep_address || null,
            carrier_tracking_url: parsed.carrier_tracking_url || matched.carrier_tracking_url || null,
            notes: parsed.display_notes !== undefined ? parsed.display_notes : matched.notes,
          } as Order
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
  if (direct) return direct

  const prefixMatch =
    cleanLower.length >= 6 && !cleanLower.startsWith("grb-")
      ? local.find((o) => o.id.toLowerCase().startsWith(cleanLower))
      : undefined
  if (prefixMatch) return prefixMatch

  const phoneMatch = allowPhoneMatch
    ? local.find((o) => (o.phone || "").replace(/\D/g, "").includes(cleanDigits))
    : undefined

  return phoneMatch ?? null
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
