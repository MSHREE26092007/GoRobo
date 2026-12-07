import fs from "fs"
import os from "os"
import path from "path"
import crypto from "crypto"
import { isPostgresConfigured, queryNeon } from "@/lib/postgres-db"
import { fetchAllOrders } from "@/lib/orders-db"
import { isHistoricalOrder, type Order } from "@/lib/orders-local"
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

function getPrimaryCustomersFile(): string {
  return path.join(process.cwd(), "data", "customers.json")
}

function getTmpCustomersFile(): string {
  return path.join(os.tmpdir(), "gorobo-customers-fallback.json")
}

function readLocalStoredCustomers(): CustomerStoredRecord[] {
  for (const file of [getTmpCustomersFile(), getPrimaryCustomersFile()]) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8"))
        if (Array.isArray(parsed)) return parsed as CustomerStoredRecord[]
      }
    } catch {
      // try next location
    }
  }
  return []
}

function writeLocalStoredCustomers(customers: CustomerStoredRecord[]): void {
  const payload = JSON.stringify(customers, null, 2)
  try {
    const primary = getPrimaryCustomersFile()
    const dir = path.dirname(primary)
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true })
    }
    fs.writeFileSync(/*turbopackIgnore: true*/ primary, payload, "utf-8")
    return
  } catch {
    // Expected on read-only serverless bundles
  }
  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ getTmpCustomersFile(), payload, "utf-8")
  } catch {
    // ignore
  }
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
      writeLocalStoredCustomers(mapped)
      return mapped
    }
  }

  const local = readLocalStoredCustomers()
  if (local.length > 0) return local

  return buildHistoricalCustomerSeeds(readHistoricalOrdersArchive())
}

/** Syncs historical archive customers from `data/orders.json` into `public.customers` without overwriting custom edits. */
export async function syncHistoricalCustomersToDb(): Promise<number> {
  const seeds = buildHistoricalCustomerSeeds(readHistoricalOrdersArchive())
  if (seeds.length === 0) return 0

  if (isPostgresConfigured()) {
    await ensureCustomersTable()
    for (const seed of seeds) {
      await queryNeon(
        `INSERT INTO public.customers (
          id, name, custom_name, phone, email, maps_url, doorstep_address,
          notes, source, historical_orders, created_at, updated_at
        ) VALUES (
          $1::uuid, $2, $3, $4, $5, $6, $7,
          $8, $9, $10::jsonb, $11::timestamptz, $12::timestamptz
        )
        ON CONFLICT (id) DO NOTHING`,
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
    }
  }

  const local = readLocalStoredCustomers()
  const byId = new Map(local.map((c) => [c.id, c]))
  for (const seed of seeds) {
    if (!byId.has(seed.id)) {
      byId.set(seed.id, seed)
    }
  }
  writeLocalStoredCustomers(Array.from(byId.values()))
  return seeds.length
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

  if (isPostgresConfigured()) {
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
      writeLocalStoredCustomers(updatedLocal)
      return saved
    }
  }

  const updatedLocal = [
    record,
    ...existingAll.filter((c) => c.id !== record.id),
  ]
  writeLocalStoredCustomers(updatedLocal)
  return record
}

/** Updates fields of an existing customer record by UUID. */
export async function patchCustomerRecord(
  id: string,
  patch: Partial<Omit<UpsertCustomerPayload, "id">>
): Promise<CustomerStoredRecord | null> {
  const existingAll = await fetchStoredCustomers()
  const existing = existingAll.find((c) => c.id === id)
  if (!existing) return null

  return upsertCustomerRecord({
    ...existing,
    ...patch,
    id: existing.id,
  })
}

/** Deletes a customer entry from the custom directory without deleting underlying orders. */
export async function deleteCustomerRecord(id: string): Promise<boolean> {
  if (isPostgresConfigured() && UUID_RE.test(id)) {
    await ensureCustomersTable()
    await queryNeon(`DELETE FROM public.customers WHERE id = $1::uuid`, [id])
  }
  const existingAll = readLocalStoredCustomers()
  const filtered = existingAll.filter((c) => c.id !== id)
  writeLocalStoredCustomers(filtered)
  return true
}
