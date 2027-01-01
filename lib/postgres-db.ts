import { readDelivery } from "./private-delivery"
import { plainText } from "./plain-text"
import { ownPicture } from "./product-picture"
import type { Product } from "./products"
import {
  HISTORICAL_CUTOFF_ISO,
  normalizePhoneForQuery,
  parseOrderNotes,
  type Order,
  type OrderItem,
  type OrderStatus,
} from "./orders-local"

const POSTGRES_TIMEOUT_MS = 8000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const PATCH_COLUMN_MAP: Record<string, string> = {
  status: "status",
  payment_status: "payment_status",
  tracking_number: "tracking_number",
  carrier: "carrier",
  notes: "notes",
  invoice_number: "invoice_number",
  invoice_generated_at: "invoice_generated_at",
  delivered_at: "delivered_at",
  invoice_url: "invoice_url",
  courier_tracking_url: "courier_tracking_url",
}

/**
 * Resolves the configured Postgres connection string from Vercel/local env vars.
 */
export function getPostgresConnectionString(): string {
  const raw =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    ""
  const trimmed = raw.trim()
  if (
    !trimmed ||
    (!trimmed.startsWith("postgres://") && !trimmed.startsWith("postgresql://")) ||
    trimmed.includes("placeholder")
  ) {
    return ""
  }
  return trimmed
}

export function isPostgresConfigured(): boolean {
  return Boolean(getPostgresConnectionString())
}

/**
 * Executes a parameterized query against Neon's serverless HTTP SQL endpoint.
 * Requires no additional npm dependency, keeping pnpm lockfile parity intact.
 */
export async function queryNeon<T = Record<string, unknown>>(
  query: string,
  params: unknown[] = []
): Promise<T[]> {
  const connStr = getPostgresConnectionString()
  if (!connStr) {
    throw new Error("Postgres connection string is not configured")
  }
  const parsed = new URL(connStr)
  const res = await fetch(`https://${parsed.hostname}/sql`, {
    method: "POST",
    headers: {
      "Neon-Connection-String": connStr,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, params }),
    signal: AbortSignal.timeout(POSTGRES_TIMEOUT_MS),
    cache: "no-store",
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => "")
    throw new Error(`Neon SQL HTTP ${res.status}: ${errText || res.statusText}`)
  }

  const data = (await res.json()) as { rows?: T[] }
  return Array.isArray(data.rows) ? data.rows : []
}

function toIsoStringOrNull(val: unknown): string | null {
  if (!val) return null
  if (val instanceof Date) return val.toISOString()
  return String(val)
}

function normalizeItems(raw: unknown): OrderItem[] {
  if (Array.isArray(raw)) return raw as OrderItem[]
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? (parsed as OrderItem[]) : []
    } catch {
      return []
    }
  }
  return []
}

export function mapPostgresOrderRow(row: Record<string, unknown>): Order {
  const notesStr = typeof row.notes === "string" ? row.notes : null
  const parsedNotes = parseOrderNotes(notesStr)
  const createdAt = toIsoStringOrNull(row.created_at) || new Date().toISOString()
  const isHistorical =
    typeof row.is_historical === "boolean"
      ? row.is_historical
      : new Date(createdAt).getTime() < new Date(HISTORICAL_CUTOFF_ISO).getTime()

  const deliveryModeRaw = String(row.delivery_mode || "normal")
  const deliveryMode: "normal" | "buzz" | "bolt" =
    deliveryModeRaw === "buzz" || deliveryModeRaw === "bolt" ? deliveryModeRaw : "normal"

  return {
    id: String(row.id),
    created_at: createdAt,
    customer_name: String(row.customer_name || ""),
    phone: String(row.phone || ""),
    delivery_mode: deliveryMode,
    items: normalizeItems(row.items),
    subtotal: Number(row.subtotal) || 0,
    status: (row.status ? String(row.status) : "pending") as OrderStatus,
    tracking_number: row.tracking_number ? String(row.tracking_number) : null,
    carrier: row.carrier ? String(row.carrier) : null,
    notes: parsedNotes.display_notes !== undefined ? parsedNotes.display_notes : notesStr,
    maps_url: row.maps_url ? String(row.maps_url) : null,
    invoice_number: row.invoice_number ? String(row.invoice_number) : null,
    invoice_generated_at: toIsoStringOrNull(row.invoice_generated_at),
    delivered_at: toIsoStringOrNull(row.delivered_at),
    invoice_url: row.invoice_url ? String(row.invoice_url) : null,
    user_id: row.user_id ? String(row.user_id) : parsedNotes.user_id || null,
    customer_email:
      parsedNotes.customer_email || (row.customer_email ? String(row.customer_email) : null),
    doorstep_address:
      parsedNotes.doorstep_address || (row.doorstep_address ? String(row.doorstep_address) : null),
    carrier_tracking_url:
      readDelivery(String(row.id), notesStr) || parsedNotes.carrier_tracking_url ||
      (row.courier_tracking_url ? String(row.courier_tracking_url) : null) ||
      (row.courier_tracking_url || row.carrier_tracking_url
        ? String(row.courier_tracking_url || row.carrier_tracking_url)
        : null),
    estimated_delivery:
      parsedNotes.estimated_delivery ||
      (row.estimated_delivery ? String(row.estimated_delivery) : null),
    estimated_delivery_updated_at:
      parsedNotes.estimated_delivery_updated_at || null,
    is_historical: isHistorical,
    payment_status: (row.payment_status
      ? String(row.payment_status)
      : "pending") as Order["payment_status"],
  }
}

export async function checkPostgresOrdersStatus(): Promise<{
  connected: boolean
  tableExists: boolean
  error?: string
}> {
  try {
    await queryNeon("SELECT 1 FROM public.orders LIMIT 1")
    return { connected: true, tableExists: true }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.includes("does not exist") || msg.includes("42P01")) {
      return {
        connected: true,
        tableExists: false,
        error: "The 'orders' table has not been created in Postgres yet.",
      }
    }
    return { connected: false, tableExists: false, error: msg }
  }
}

export async function pgInsertOrder(order: Order, structuredNotes: string): Promise<Order | null> {
  if (!UUID_RE.test(order.id)) return null
  const rows = await queryNeon(
    `INSERT INTO public.orders (
      id, user_id, customer_name, customer_email, phone, delivery_mode,
      items, subtotal, total, status, payment_status, tracking_number,
      carrier, maps_url, doorstep_address, notes, is_historical, created_at
    ) VALUES (
      $1::uuid, $2, $3, $4, $5, $6,
      $7::jsonb, $8, $9, $10, $11, $12,
      $13, $14, $15, $16, $17, $18::timestamptz
    )
    ON CONFLICT (id) DO NOTHING
    RETURNING *`,
    [
      order.id,
      order.user_id ?? null,
      order.customer_name,
      order.customer_email ?? null,
      order.phone,
      order.delivery_mode,
      JSON.stringify(order.items),
      order.subtotal,
      order.subtotal,
      order.status,
      order.payment_status ?? "pending",
      order.tracking_number,
      order.carrier,
      order.maps_url,
      order.doorstep_address ?? null,
      structuredNotes,
      Boolean(order.is_historical),
      order.created_at,
    ]
  )
  return rows[0] ? mapPostgresOrderRow(rows[0]) : null
}

export async function pgFetchAllOrders(): Promise<Order[]> {
  const pageSize = 1000
  const maxPages = 20
  const allRows: Record<string, unknown>[] = []

  for (let page = 0; page < maxPages; page++) {
    const rows = await queryNeon(
      "SELECT * FROM public.orders ORDER BY created_at DESC LIMIT $1 OFFSET $2",
      [pageSize, page * pageSize]
    )
    allRows.push(...rows)
    if (rows.length < pageSize) break
  }

  return allRows.map(mapPostgresOrderRow)
}

export async function pgFetchOrdersForUser(filters: {
  userId?: string | null
  phone?: string | null
  email?: string | null
}): Promise<Order[]> {
  const conditions: string[] = []
  const params: unknown[] = []
  let idx = 1

  const userId = filters.userId?.trim()
  if (userId) {
    conditions.push(`user_id = $${idx++}`)
    params.push(userId)
  }

  const email = filters.email?.trim().toLowerCase()
  if (email) {
    conditions.push(`LOWER(customer_email) = $${idx++}`)
    params.push(email)
  }

  const normalizedPhone = normalizePhoneForQuery(filters.phone || "")
  const tail10 = normalizedPhone.length >= 10 ? normalizedPhone.slice(-10) : normalizedPhone
  if (tail10.length >= 6) {
    conditions.push(`regexp_replace(COALESCE(phone, ''), '\\D', '', 'g') LIKE $${idx++}`)
    params.push(`%${tail10}`)
  }

  if (conditions.length === 0) return []
  const rows = await queryNeon(
    `SELECT * FROM public.orders WHERE ${conditions.join(" OR ")} ORDER BY created_at DESC LIMIT 2000`,
    params
  )
  return rows.map(mapPostgresOrderRow)
}

export async function pgUpdateOrder(
  id: string,
  patch: Record<string, unknown>
): Promise<Order | null> {
  if (!UUID_RE.test(id)) return null
  const assignments: string[] = []
  const params: unknown[] = []
  let idx = 1

  for (const [key, col] of Object.entries(PATCH_COLUMN_MAP)) {
    if (patch[key] !== undefined) {
      assignments.push(`"${col}" = $${idx++}`)
      params.push(patch[key])
    }
  }

  if (assignments.length === 0) return null
  assignments.push("updated_at = now()")
  params.push(id)

  const rows = await queryNeon(
    `UPDATE public.orders SET ${assignments.join(", ")} WHERE id = $${idx}::uuid RETURNING *`,
    params
  )
  return rows[0] ? mapPostgresOrderRow(rows[0]) : null
}

export async function pgDeleteOrder(id: string): Promise<boolean> {
  if (!UUID_RE.test(id)) return false
  await queryNeon("DELETE FROM public.orders WHERE id = $1::uuid", [id])
  return true
}

export async function pgFindOrderByTracking(
  searchQuery: string,
  options: { allowPhone?: boolean; allowPrefix?: boolean } = {}
): Promise<Order | null> {
  const clean = searchQuery.trim()
  if (!clean) return null
  const cleanLower = clean.toLowerCase()
  const digits = clean.replace(/\D/g, "")
  const normalizedDigits = normalizePhoneForQuery(clean)
  const allowPhoneMatch =
    options.allowPhone !== false && normalizedDigits.length >= 6 && !cleanLower.startsWith("grb-")

  let rows: Record<string, unknown>[]
  if (UUID_RE.test(clean)) {
    rows = await queryNeon(
      `SELECT * FROM public.orders
       WHERE id = $1::uuid OR LOWER(tracking_number) = $2
       ORDER BY created_at DESC LIMIT 5`,
      [clean, cleanLower]
    )
  } else if (allowPhoneMatch) {
    const phoneDigitsTail = normalizedDigits.slice(-10)
    rows = await queryNeon(
      `SELECT * FROM public.orders
       WHERE LOWER(tracking_number) = $1
          OR phone ILIKE $2
          OR regexp_replace(phone, '\\D', '', 'g') LIKE $3
       ORDER BY created_at DESC LIMIT 5`,
      [cleanLower, `%${clean}%`, `%${phoneDigitsTail}%`]
    )
  } else {
    rows = await queryNeon(
      `SELECT * FROM public.orders
       WHERE LOWER(tracking_number) = $1
       ORDER BY created_at DESC LIMIT 5`,
      [cleanLower]
    )
  }

  if (rows.length === 0) return null
  const mapped = rows.map(mapPostgresOrderRow)
  const direct = mapped.find(
    (d) => d.tracking_number?.toLowerCase() === cleanLower || d.id.toLowerCase() === cleanLower
  )
  if (direct) return direct

  if (!allowPhoneMatch) return null
  const phoneMatch = mapped.find((d) => {
    const storedNormalized = normalizePhoneForQuery(d.phone || "")
    const storedDigits = (d.phone || "").replace(/\D/g, "")
    return storedNormalized.includes(normalizedDigits) || (digits.length > 0 && storedDigits.includes(digits))
  })
  return phoneMatch || null
}

export async function pgSyncOrders(
  orders: Order[],
  formatNotesFn: (input: {
    userId?: string | null
    customerEmail?: string | null
    doorstepAddress?: string | null
    notes?: string | null
  }) => string
): Promise<{ syncedCount: number; errors: number; message: string }> {
  if (orders.length === 0) {
    return { syncedCount: 0, errors: 0, message: "No orders found to sync." }
  }

  const existing = await queryNeon<{ id: string }>("SELECT id FROM public.orders")
  const existingIds = new Set(existing.map((r) => String(r.id)))
  const toUpload = orders.filter((o) => UUID_RE.test(o.id) && !existingIds.has(o.id))

  if (toUpload.length === 0) {
    return {
      syncedCount: 0,
      errors: 0,
      message: `All ${orders.length} orders are already in cloud sync.`,
    }
  }

  let synced = 0
  let errs = 0
  for (const order of toUpload) {
    try {
      const notesPayload =
        order.user_id || order.customer_email || order.doorstep_address
          ? formatNotesFn({
              userId: order.user_id,
              customerEmail: order.customer_email,
              doorstepAddress: order.doorstep_address,
              notes: order.notes,
            })
          : order.notes ?? ""
      await pgInsertOrder(order, notesPayload)
      synced++
    } catch (err) {
      errs++
      console.warn("[pgSyncOrders] Upsert error for:", order.id, err)
    }
  }

  return {
    syncedCount: synced,
    errors: errs,
    message: `Synced ${synced} order(s) successfully to Neon Postgres!${errs > 0 ? ` (${errs} errors)` : ""}`,
  }
}

// ── Shared Products / Components Catalog Helpers ────────────────────────────

export interface CatalogComponentRow {
  id: string
  name: string
  category: string
  description: string
  price: number
  base_price: number
  margin: number
  image: string
  inStock: boolean
}

export interface AdminComponentsQueryOptions {
  search?: string
  category?: string
  inStock?: string
  sortBy?: string
  page: number
  limit: number
}

export interface AdminComponentsQueryResult {
  items: CatalogComponentRow[]
  categories: string[]
  totalCount: number
  totalPages: number
  totalAvailable: number
  inStockTotal: number
}

export function mapPostgresProductRow(row: Record<string, unknown>): CatalogComponentRow {
  const price = Number(row.price) || 0
  const basePrice = Number(row.base_price) || price
  const margin = row.margin !== undefined && row.margin !== null ? Number(row.margin) || 0 : Math.max(0, price - basePrice)
  return {
    id: String(row.id),
    name: plainText(String(row.name || "")),
    category: String(row.category || "General"),
    description: plainText(String(row.description || "")),
    price,
    base_price: basePrice,
    margin,
    image: typeof row.image === "string" && row.image ? row.image : "/images/products/_placeholder.svg",
    inStock: row.in_stock !== false,
  }
}

export async function pgCheckProductsStatus(): Promise<{
  connected: boolean
  tableExists: boolean
  count?: number
  error?: string
}> {
  try {
    const rows = await queryNeon<{ cnt: number }>("SELECT COUNT(*)::int AS cnt FROM public.products")
    return {
      connected: true,
      tableExists: true,
      count: Number(rows[0]?.cnt ?? 0),
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    const missing = /relation ["']?(?:public\.)?products["']? does not exist/i.test(msg)
    return {
      connected: missing,
      tableExists: false,
      error: msg,
    }
  }
}

export async function pgGetProductsCatalogMeta(): Promise<{
  count: number
  version: string
} | null> {
  try {
    const rows = await queryNeon<{ cnt: number; max_updated: string | Date | null }>(
      "SELECT COUNT(*)::int AS cnt, MAX(updated_at) AS max_updated FROM public.products"
    )
    const cnt = Number(rows[0]?.cnt ?? 0)
    const maxUpdated = toIsoStringOrNull(rows[0]?.max_updated) || ""
    return { count: cnt, version: `${cnt}:${maxUpdated}` }
  } catch {
    return null
  }
}

export async function pgFetchAllProducts(): Promise<Product[]> {
  const PAGE = 3500
  const metaRows = await queryNeon<{ cnt: number }>("SELECT COUNT(*)::int AS cnt FROM public.products")
  const total = Number(metaRows[0]?.cnt ?? 0)
  if (total <= 0) return []

  const pages = Math.ceil(total / PAGE)
  const pageResults = await Promise.all(
    Array.from({ length: pages }, (_, i) =>
      queryNeon(
        `SELECT id, name, category, description, price, image, in_stock
         FROM public.products
         ORDER BY id ASC
         LIMIT $1 OFFSET $2`,
        [PAGE, i * PAGE]
      )
    )
  )

  const all: Product[] = []
  for (const rows of pageResults) {
    for (const r of rows) {
      const mapped = mapPostgresProductRow(r)
      all.push({
        id: mapped.id,
        name: mapped.name,
        category: mapped.category,
        description: mapped.description,
        price: mapped.price,
        image: ownPicture(mapped),
        inStock: mapped.inStock,
      })
    }
  }
  return all
}

export async function pgQueryAdminComponents(
  opts: AdminComponentsQueryOptions
): Promise<AdminComponentsQueryResult> {
  const conditions: string[] = []
  const params: unknown[] = []
  let idx = 1

  if (opts.category && opts.category !== "all") {
    conditions.push(`LOWER(category) = $${idx++}`)
    params.push(opts.category.toLowerCase())
  }
  if (opts.inStock === "true") {
    conditions.push(`in_stock = TRUE`)
  } else if (opts.inStock === "false") {
    conditions.push(`in_stock = FALSE`)
  }
  if (opts.search) {
    const pat = `%${opts.search}%`
    conditions.push(`(name ILIKE $${idx} OR id ILIKE $${idx} OR description ILIKE $${idx})`)
    params.push(pat)
    idx++
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""
  const orderBy =
    opts.sortBy === "price-asc"
      ? "price ASC, name ASC, id ASC"
      : opts.sortBy === "price-desc"
        ? "price DESC, name ASC, id ASC"
        : "name ASC, id ASC"

  const offset = (opts.page - 1) * opts.limit
  const [rows, filteredCountRows, totalsRows, catRows] = await Promise.all([
    queryNeon(
      `SELECT id, name, category, description, price, base_price, margin, image, in_stock
       FROM public.products
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, opts.limit, offset]
    ),
    queryNeon<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM public.products ${whereClause}`,
      params
    ),
    queryNeon<{ total_available: number; in_stock_total: number }>(
      `SELECT COUNT(*)::int AS total_available, COUNT(*) FILTER (WHERE in_stock = TRUE)::int AS in_stock_total
       FROM public.products`
    ),
    queryNeon<{ category: string }>(
      `SELECT DISTINCT category FROM public.products WHERE category <> '' ORDER BY category ASC`
    ),
  ])

  const totalCount = Number(filteredCountRows[0]?.cnt ?? 0)
  const totalPages = Math.ceil(totalCount / opts.limit)
  const totalAvailable = Number(totalsRows[0]?.total_available ?? 0)
  const inStockTotal = Number(totalsRows[0]?.in_stock_total ?? 0)
  const categories = catRows.map((r) => String(r.category)).filter(Boolean)

  return {
    items: rows.map(mapPostgresProductRow),
    categories,
    totalCount,
    totalPages,
    totalAvailable,
    inStockTotal,
  }
}

export async function pgFindProduct(query: string): Promise<Product | null> {
  const clean = query.trim()
  if (!clean) return null
  const rows = await queryNeon(
    `SELECT id, name, category, description, price, image, in_stock
     FROM public.products
     WHERE id = $1 OR LOWER(id) = $2 OR name ILIKE $3
     ORDER BY CASE WHEN LOWER(id) = $2 THEN 0 WHEN LOWER(name) = $2 THEN 1 ELSE 2 END
     LIMIT 1`,
    [clean, clean.toLowerCase(), `%${clean}%`]
  )
  if (!rows[0]) return null
  const m = mapPostgresProductRow(rows[0])
  return {
    id: m.id,
    name: m.name,
    category: m.category,
    description: m.description,
    price: m.price,
    image: ownPicture(m),
    inStock: m.inStock,
  }
}

export async function pgUpdateProduct(
  id: string,
  fields: {
    price?: number
    base_price?: number
    margin?: number
    inStock?: boolean
    name?: string | null
    category?: string | null
    description?: string | null
  }
): Promise<CatalogComponentRow | null> {
  const assignments: string[] = ["updated_at = NOW()"]
  const params: unknown[] = []
  let idx = 1

  if (fields.price !== undefined) {
    assignments.push(`price = $${idx++}`)
    params.push(fields.price)
  }
  if (fields.base_price !== undefined) {
    assignments.push(`base_price = $${idx++}`)
    params.push(fields.base_price)
  }
  if (fields.margin !== undefined) {
    assignments.push(`margin = $${idx++}`)
    params.push(fields.margin)
  }
  if (fields.inStock !== undefined) {
    assignments.push(`in_stock = $${idx++}`)
    params.push(fields.inStock)
  }
  if (fields.name !== undefined && fields.name !== null) {
    assignments.push(`name = $${idx++}`)
    params.push(fields.name)
  }
  if (fields.category !== undefined && fields.category !== null) {
    assignments.push(`category = $${idx++}`)
    params.push(fields.category)
  }
  if (fields.description !== undefined && fields.description !== null) {
    assignments.push(`description = $${idx++}`)
    params.push(fields.description)
  }

  params.push(id)
  const rows = await queryNeon(
    `UPDATE public.products SET ${assignments.join(", ")} WHERE id = $${idx} RETURNING *`,
    params
  )
  return rows[0] ? mapPostgresProductRow(rows[0]) : null
}
