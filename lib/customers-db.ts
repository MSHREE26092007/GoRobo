import fs from "fs"
import path from "path"
import crypto from "crypto"
import { isPostgresConfigured, queryNeon } from "@/lib/postgres-db"
import { fetchAllOrders } from "@/lib/orders-db"
import { isHistoricalOrder, type Order } from "@/lib/orders-local"
import { readJsonStore, resolveLocalStorePaths, writeJsonStore } from "@/lib/local-store"
import {
  buildHistoricalCustomerSeeds,
  getCustomerMatchKey,
  mergeCustomersWithOrders,
  normalizePhoneDigits,
  type CustomerRecord,
  type CustomerSource,
  type CustomerStoredRecord,
} from "@/lib/customers-local"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

let tableReadyPromise: Promise<void> | null = null

function getCustomersStorePaths() {
  return resolveLocalStorePaths("customers.json", "gorobo-customers-fallback.json")
}

function readLocalStoredCustomersState(): { exists: boolean; data: CustomerStoredRecord[] } {
  return readJsonStore<CustomerStoredRecord[]>(
    getCustomersStorePaths(),
    [],
    (v): v is CustomerStoredRecord[] => Array.isArray(v)
  )
}

function readLocalStoredCustomers(): CustomerStoredRecord[] {
  return readLocalStoredCustomersState().data
}

function writeLocalStoredCustomers(customers: CustomerStoredRecord[], required = false): void {
  writeJsonStore(getCustomersStorePaths(), customers, { required })
}

/** Reads verified historical orders from bundled `data/orders.json` when available. */
export function readHistoricalOrdersArchive(): Order[] {
  try {
    const file = path.join(process.cwd(), "data", "orders.json")
    if (!fs.existsSync(/*turbopackIgnore: true*/ file)) return []
    const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8"))
    if (!Array.isArray(parsed)) return []
    return (parsed as Order[]).filter((o) => isHistoricalOrder(o))
  } catch {
    return []
  }
}

async function ensureCustomersTable(): Promise<void> {
  if (!isPostgresConfigured()) return
  if (!tableReadyPromise) {
    tableReadyPromise = (async () => {
      await queryNeon(`
        CREATE TABLE IF NOT EXISTS public.customers (
          id uuid PRIMARY KEY,
          name text NOT NULL,
          custom_name text,
          phone text NOT NULL,
          email text,
          maps_url text,
          doorstep_address text,
          notes text,
          source text NOT NULL DEFAULT 'custom',
          historical_orders jsonb NOT NULL DEFAULT '[]'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `)
    })().catch((err) => {
      tableReadyPromise = null
      throw err
    })
  }
  await tableReadyPromise
}

function mapPgRowToCustomer(row: Record<string, unknown>): CustomerStoredRecord {
  let historical: Order[] = []
  if (Array.isArray(row.historical_orders)) {
    historical = row.historical_orders as Order[]
  } else if (typeof row.historical_orders === "string") {
    try {
      const parsed = JSON.parse(row.historical_orders)
      if (Array.isArray(parsed)) historical = parsed as Order[]
    } catch {
      historical = []
    }
  }

  return {
    id: String(row.id),
    name: String(row.name || "Customer"),
    custom_name: row.custom_name ? String(row.custom_name) : null,
    phone: String(row.phone || ""),
    email: row.email ? String(row.email) : null,
    maps_url: row.maps_url ? String(row.maps_url) : null,
    doorstep_address: row.doorstep_address ? String(row.doorstep_address) : null,
    notes: row.notes ? String(row.notes) : null,
    source: ((row.source as CustomerSource) || "custom"),
    historical_orders: historical,
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at || new Date().toISOString()),
    updated_at:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at || new Date().toISOString()),
  }
}

export async function fetchStoredCustomers(): Promise<CustomerStoredRecord[]> {
  if (isPostgresConfigured()) {
    await ensureCustomersTable()
    const rows = await queryNeon(
      `SELECT * FROM public.customers ORDER BY updated_at DESC, name ASC`
    )
    const mapped = rows.map(mapPgRowToCustomer)
    if (mapped.length > 0) {
      writeLocalStoredCustomers(mapped, false)
      return mapped
    }
  }

  const localState = readLocalStoredCustomersState()
  if (localState.exists) return localState.data

  return buildHistoricalCustomerSeeds(readHistoricalOrdersArchive())
}

/** Syncs historical customers from deployed orders (with `data/orders.json` fallback) into `public.customers`. */
export async function syncHistoricalCustomersToDb(): Promise<{
  syncedCount: number
  sourceCount: number
  sourceUnavailable: boolean
}> {
  let historicalOrders: Order[] = []
  try {
    const deployedOrders = await fetchAllOrders()
    historicalOrders = deployedOrders.filter((o) => isHistoricalOrder(o))
  } catch {
    historicalOrders = []
  }

  if (historicalOrders.length === 0) {
    historicalOrders = readHistoricalOrdersArchive()
  }

  if (historicalOrders.length === 0) {
    return { syncedCount: 0, sourceCount: 0, sourceUnavailable: true }
  }

  const seeds = buildHistoricalCustomerSeeds(historicalOrders)
  if (seeds.length === 0) {
    return { syncedCount: 0, sourceCount: historicalOrders.length, sourceUnavailable: false }
  }

  const pgEnabled = isPostgresConfigured()
  let insertedCount = 0
  if (pgEnabled) {
    await ensureCustomersTable()
    for (const seed of seeds) {
      const insertedRows = await queryNeon<{ id: string }>(
        `INSERT INTO public.customers (
          id, name, custom_name, phone, email, maps_url, doorstep_address,
          notes, source, historical_orders, created_at, updated_at
        ) VALUES (
          $1::uuid, $2, $3, $4, $5, $6, $7,
          $8, $9, $10::jsonb, $11::timestamptz, $12::timestamptz
        )
        ON CONFLICT (id) DO NOTHING
        RETURNING id`,
        [
          seed.id,
          seed.name,
          seed.custom_name ?? null,
          seed.phone,
          seed.email ?? null,
          seed.maps_url ?? null,
          seed.doorstep_address ?? null,
          seed.notes ?? null,
          seed.source,
          JSON.stringify(seed.historical_orders || []),
          seed.created_at,
          seed.updated_at,
        ]
      )
      insertedCount += insertedRows.length
    }
  }

  const local = readLocalStoredCustomers()
  const byId = new Map(local.map((c) => [c.id, c]))
  let localAdded = 0
  for (const seed of seeds) {
    if (!byId.has(seed.id)) {
      byId.set(seed.id, seed)
      localAdded += 1
    }
  }
  writeLocalStoredCustomers(Array.from(byId.values()), !pgEnabled)
  return {
    syncedCount: pgEnabled ? insertedCount : localAdded,
    sourceCount: seeds.length,
    sourceUnavailable: false,
  }
}

/** Lists all customers merged with live and historical Neon Postgres orders. */
export async function listMergedCustomers(): Promise<CustomerRecord[]> {
  const [storedCustomers, orders] = await Promise.all([
    fetchStoredCustomers(),
    fetchAllOrders(),
  ])
  return mergeCustomersWithOrders(storedCustomers, orders)
}

export interface UpsertCustomerPayload {
  id?: string
  name: string
  custom_name?: string | null
  phone: string
  email?: string | null
  maps_url?: string | null
  doorstep_address?: string | null
  notes?: string | null
  source?: CustomerSource
  historical_orders?: Order[]
}

/** Creates or updates a customer record in Neon Postgres and local fallback. */
export async function upsertCustomerRecord(
  input: UpsertCustomerPayload
): Promise<CustomerStoredRecord> {
  const now = new Date().toISOString()
  const cleanPhoneDigits = normalizePhoneDigits(input.phone)
  const storedPhone = cleanPhoneDigits || input.phone.trim()
  const cleanName = input.name.trim()
  const targetKey = getCustomerMatchKey(storedPhone, cleanName)

  const existingAll = await fetchStoredCustomers()
  const existing = existingAll.find(
    (c) =>
      (input.id && c.id === input.id) ||
      getCustomerMatchKey(c.phone, c.name) === targetKey
  )

  const record: CustomerStoredRecord = {
    id:
      (input.id && UUID_RE.test(input.id) ? input.id : undefined) ||
      existing?.id ||
      crypto.randomUUID(),
    name: cleanName,
    custom_name:
      input.custom_name !== undefined
        ? input.custom_name?.trim() || null
        : existing?.custom_name ?? cleanName,
    phone: storedPhone,
    email:
      input.email !== undefined
        ? input.email?.trim() || null
        : existing?.email ?? null,
    maps_url:
      input.maps_url !== undefined
        ? input.maps_url?.trim() || null
        : existing?.maps_url ?? null,
    doorstep_address:
      input.doorstep_address !== undefined
        ? input.doorstep_address?.trim() || null
        : existing?.doorstep_address ?? null,
    notes:
      input.notes !== undefined
        ? input.notes?.trim() || null
        : existing?.notes ?? null,
    source: input.source || existing?.source || "custom",
    historical_orders: input.historical_orders ?? existing?.historical_orders ?? [],
    created_at: existing?.created_at || now,
    updated_at: now,
  }

  const pgEnabled = isPostgresConfigured()
  if (pgEnabled) {
    await ensureCustomersTable()
    const rows = await queryNeon(
      `INSERT INTO public.customers (
        id, name, custom_name, phone, email, maps_url, doorstep_address,
        notes, source, historical_orders, created_at, updated_at
      ) VALUES (
        $1::uuid, $2, $3, $4, $5, $6, $7,
        $8, $9, $10::jsonb, $11::timestamptz, $12::timestamptz
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        custom_name = EXCLUDED.custom_name,
        phone = EXCLUDED.phone,
        email = EXCLUDED.email,
        maps_url = EXCLUDED.maps_url,
        doorstep_address = EXCLUDED.doorstep_address,
        notes = EXCLUDED.notes,
        source = EXCLUDED.source,
        historical_orders = EXCLUDED.historical_orders,
        updated_at = EXCLUDED.updated_at
      RETURNING *`,
      [
        record.id,
        record.name,
        record.custom_name ?? null,
        record.phone,
        record.email ?? null,
        record.maps_url ?? null,
        record.doorstep_address ?? null,
        record.notes ?? null,
        record.source,
        JSON.stringify(record.historical_orders || []),
        record.created_at,
        record.updated_at,
      ]
    )
    if (rows.length > 0) {
      const saved = mapPgRowToCustomer(rows[0])
      const updatedLocal = [
        saved,
        ...existingAll.filter((c) => c.id !== saved.id),
      ]
      writeLocalStoredCustomers(updatedLocal, false)
      return saved
    }
  }

  const updatedLocal = [
    record,
    ...existingAll.filter((c) => c.id !== record.id),
  ]
  writeLocalStoredCustomers(updatedLocal, !pgEnabled)
  return record
}

/** Atomically updates only the supplied fields of an existing customer record by UUID. */
export async function patchCustomerRecord(
  id: string,
  patch: Partial<Omit<UpsertCustomerPayload, "id">>
): Promise<CustomerStoredRecord | null> {
  const now = new Date().toISOString()
  const cleanNullable = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() || null)
  const cleanPhone = patch.phone !== undefined ? normalizePhoneDigits(patch.phone) || patch.phone.trim() : undefined

  const pgEnabled = isPostgresConfigured()
  if (pgEnabled && UUID_RE.test(id)) {
    await ensureCustomersTable()
    const assignments: string[] = []
    const params: unknown[] = []
    let idx = 1

    const pushCol = (col: string, val: unknown, cast = "") => {
      assignments.push(`"${col}" = $${idx++}${cast}`)
      params.push(val)
    }

    if (patch.name !== undefined) pushCol("name", patch.name.trim())
    if (patch.custom_name !== undefined) pushCol("custom_name", cleanNullable(patch.custom_name))
    if (cleanPhone !== undefined) pushCol("phone", cleanPhone)
    if (patch.email !== undefined) pushCol("email", cleanNullable(patch.email))
    if (patch.maps_url !== undefined) pushCol("maps_url", cleanNullable(patch.maps_url))
    if (patch.doorstep_address !== undefined) pushCol("doorstep_address", cleanNullable(patch.doorstep_address))
    if (patch.notes !== undefined) pushCol("notes", cleanNullable(patch.notes))
    if (patch.source !== undefined) pushCol("source", patch.source)
    if (patch.historical_orders !== undefined) {
      pushCol("historical_orders", JSON.stringify(patch.historical_orders), "::jsonb")
    }

    pushCol("updated_at", now, "::timestamptz")
    params.push(id)

    const rows = await queryNeon(
      `UPDATE public.customers SET ${assignments.join(", ")} WHERE id = $${idx}::uuid RETURNING *`,
      params
    )
    if (rows.length > 0) {
      const saved = mapPgRowToCustomer(rows[0])
      const existingAll = readLocalStoredCustomers()
      const updatedLocal = [saved, ...existingAll.filter((c) => c.id !== saved.id)]
      writeLocalStoredCustomers(updatedLocal, false)
      return saved
    }
    return null
  }

  const existingAll = await fetchStoredCustomers()
  const idx = existingAll.findIndex((c) => c.id === id)
  if (idx < 0) return null
  const existing = existingAll[idx]
  const updated: CustomerStoredRecord = {
    ...existing,
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
    ...(patch.custom_name !== undefined ? { custom_name: cleanNullable(patch.custom_name) ?? null } : {}),
    ...(cleanPhone !== undefined ? { phone: cleanPhone } : {}),
    ...(patch.email !== undefined ? { email: cleanNullable(patch.email) ?? null } : {}),
    ...(patch.maps_url !== undefined ? { maps_url: cleanNullable(patch.maps_url) ?? null } : {}),
    ...(patch.doorstep_address !== undefined
      ? { doorstep_address: cleanNullable(patch.doorstep_address) ?? null }
      : {}),
    ...(patch.notes !== undefined ? { notes: cleanNullable(patch.notes) ?? null } : {}),
    ...(patch.source !== undefined ? { source: patch.source } : {}),
    ...(patch.historical_orders !== undefined ? { historical_orders: patch.historical_orders } : {}),
    updated_at: now,
  }
  const nextList = [updated, ...existingAll.filter((c) => c.id !== id)]
  writeLocalStoredCustomers(nextList, !pgEnabled)
  return updated
}

/** Deletes a customer entry from the custom directory without deleting underlying orders. */
export async function deleteCustomerRecord(id: string): Promise<boolean> {
  const pgEnabled = isPostgresConfigured()
  if (pgEnabled && UUID_RE.test(id)) {
    await ensureCustomersTable()
    await queryNeon(`DELETE FROM public.customers WHERE id = $1::uuid`, [id])
  }
  const existingAll = readLocalStoredCustomers()
  const filtered = existingAll.filter((c) => c.id !== id)
  writeLocalStoredCustomers(filtered, !pgEnabled)
  return true
}
