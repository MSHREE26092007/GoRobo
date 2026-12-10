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
  type ClearableCustomerField,
  type CustomerRecord,
  type CustomerSource,
  type CustomerStoredRecord,
} from "@/lib/customers-local"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CLEARABLE_FIELDS = new Set<ClearableCustomerField>([
  "custom_name",
  "email",
  "maps_url",
  "doorstep_address",
  "notes",
])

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

/** Reads historical archive orders and whether the archive source itself is readable. */
export function readHistoricalOrdersArchiveState(): { available: boolean; orders: Order[] } {
  try {
    const file = path.join(process.cwd(), "data", "orders.json")
    if (!fs.existsSync(/*turbopackIgnore: true*/ file)) {
      return { available: false, orders: [] }
    }
    const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8"))
    if (!Array.isArray(parsed)) {
      return { available: false, orders: [] }
    }
    return {
      available: true,
      orders: (parsed as Order[]).filter((o) => isHistoricalOrder(o)),
    }
  } catch {
    return { available: false, orders: [] }
  }
}

/** Reads verified historical orders from bundled `data/orders.json` when available. */
export function readHistoricalOrdersArchive(): Order[] {
  return readHistoricalOrdersArchiveState().orders
}

function normalizeClearedFieldsInput(raw: unknown): ClearableCustomerField[] {
  let list: unknown[] = []
  if (Array.isArray(raw)) {
    list = raw
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) list = parsed
    } catch {
      list = []
    }
  }
  const unique = new Set<ClearableCustomerField>()
  for (const item of list) {
    if (typeof item === "string" && CLEARABLE_FIELDS.has(item as ClearableCustomerField)) {
      unique.add(item as ClearableCustomerField)
    }
  }
  return Array.from(unique)
}

function mergeClearedFieldsList(
  existing: ClearableCustomerField[] | undefined,
  clearedNow: ClearableCustomerField[],
  unclearNow: ClearableCustomerField[]
): ClearableCustomerField[] {
  const next = new Set<ClearableCustomerField>(existing || [])
  for (const field of unclearNow) next.delete(field)
  for (const field of clearedNow) next.add(field)
  return Array.from(next)
}

function mergeOrderHistoryLists(existing: Order[] = [], incoming: Order[] = []): {
  orders: Order[]
  addedCount: number
} {
  const map = new Map<string, Order>()
  for (const order of existing) {
    map.set(order.id, order)
  }
  let addedCount = 0
  for (const order of incoming) {
    if (!map.has(order.id)) {
      map.set(order.id, order)
      addedCount += 1
    }
  }
  return { orders: Array.from(map.values()), addedCount }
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
          match_key text,
          cleared_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
          historical_orders jsonb NOT NULL DEFAULT '[]'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `)
      await queryNeon(`ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS match_key text`)
      await queryNeon(
        `ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS cleared_fields jsonb NOT NULL DEFAULT '[]'::jsonb`
      )
      await queryNeon(`
        UPDATE public.customers
        SET match_key = CASE
          WHEN length(regexp_replace(COALESCE(phone, ''), '\\D', '', 'g')) >= 6
            THEN 'phone:' || CASE
              WHEN length(regexp_replace(COALESCE(phone, ''), '\\D', '', 'g')) >= 10
                THEN right(regexp_replace(COALESCE(phone, ''), '\\D', '', 'g'), 10)
              ELSE regexp_replace(COALESCE(phone, ''), '\\D', '', 'g')
            END
          ELSE 'name:' || COALESCE(NULLIF(lower(btrim(name)), ''), 'unknown')
        END
        WHERE match_key IS NULL
      `)
      await queryNeon(`
        WITH dup_keys AS (
          SELECT match_key
          FROM public.customers
          WHERE match_key IS NOT NULL AND match_key <> 'name:unknown'
          GROUP BY match_key
          HAVING COUNT(*) > 1
        ),
        ranked AS (
          SELECT c.id, c.match_key,
            ROW_NUMBER() OVER (
              PARTITION BY c.match_key
              ORDER BY (c.source = 'custom') DESC, c.updated_at DESC, c.created_at ASC, c.id ASC
            ) AS rn
          FROM public.customers c
          JOIN dup_keys d ON d.match_key = c.match_key
        ),
        merged_orders AS (
          SELECT r.match_key, (
            SELECT COALESCE(jsonb_agg(u.elem), '[]'::jsonb)
            FROM (
              SELECT DISTINCT ON (COALESCE(elem->>'id', elem::text)) elem
              FROM ranked r2
              JOIN public.customers c2 ON c2.id = r2.id
              CROSS JOIN LATERAL jsonb_array_elements(COALESCE(c2.historical_orders, '[]'::jsonb)) AS elem
              WHERE r2.match_key = r.match_key
              ORDER BY COALESCE(elem->>'id', elem::text), (r2.rn = 1) DESC
            ) u
          ) AS orders_json
          FROM ranked r
          WHERE r.rn = 1
        ),
        updated AS (
          UPDATE public.customers c
          SET historical_orders = m.orders_json
          FROM ranked r
          JOIN merged_orders m ON m.match_key = r.match_key
          WHERE r.rn = 1 AND c.id = r.id
          RETURNING c.id
        )
        DELETE FROM public.customers c
        USING ranked r
        WHERE c.id = r.id AND r.rn > 1
      `)
      await queryNeon(`
        CREATE UNIQUE INDEX IF NOT EXISTS customers_match_key_unique
        ON public.customers (match_key)
        WHERE match_key IS NOT NULL AND match_key <> 'name:unknown'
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
  const clearedFields = normalizeClearedFieldsInput(row.cleared_fields)

  return {
    id: String(row.id),
    name: String(row.name || "Customer"),
    custom_name: row.custom_name ? String(row.custom_name) : null,
    phone: String(row.phone || ""),
    email: row.email ? String(row.email) : null,
    maps_url: row.maps_url ? String(row.maps_url) : null,
    doorstep_address: row.doorstep_address ? String(row.doorstep_address) : null,
    notes: row.notes ? String(row.notes) : null,
    ...(clearedFields.length > 0 ? { cleared_fields: clearedFields } : {}),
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
    writeLocalStoredCustomers(mapped, false)
    return mapped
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
  let liveSourceFailed = false
  try {
    const deployedOrders = await fetchAllOrders()
    historicalOrders = deployedOrders.filter((o) => isHistoricalOrder(o))
  } catch {
    liveSourceFailed = true
    historicalOrders = []
  }

  let archiveAvailable = true
  if (historicalOrders.length === 0) {
    const archiveState = readHistoricalOrdersArchiveState()
    archiveAvailable = archiveState.available
    historicalOrders = archiveState.orders
  }

  if (historicalOrders.length === 0) {
    return {
      syncedCount: 0,
      sourceCount: 0,
      sourceUnavailable: liveSourceFailed && !archiveAvailable,
    }
  }

  const seeds = buildHistoricalCustomerSeeds(historicalOrders)
  if (seeds.length === 0) {
    return { syncedCount: 0, sourceCount: historicalOrders.length, sourceUnavailable: false }
  }

  const pgEnabled = isPostgresConfigured()
  let syncedCount = 0
  if (pgEnabled) {
    await ensureCustomersTable()
    const existingDbRows = await queryNeon<{ id: string; match_key: string | null }>(
      `SELECT id, match_key FROM public.customers`
    )
    const existingIds = new Set(existingDbRows.map((r) => String(r.id)))

    const batchPayload = seeds.map((seed) => {
      const matchKey = getCustomerMatchKey(seed.phone, seed.name)
      return {
        id: seed.id,
        name: seed.name,
        custom_name: seed.custom_name ?? null,
        phone: seed.phone,
        email: seed.email ?? null,
        maps_url: seed.maps_url ?? null,
        doorstep_address: seed.doorstep_address ?? null,
        notes: seed.notes ?? null,
        source: seed.source,
        match_key: matchKey,
        historical_orders: seed.historical_orders || [],
        created_at: seed.created_at,
        updated_at: seed.updated_at,
      }
    })

    // Partition seeds whose seed UUID already exists (e.g., phone edited after prior sync)
    // so historical_orders merge safely by primary key without violating PK vs match_key conflict targets.
    const existingByIdPayload = batchPayload.filter((s) => existingIds.has(s.id))
    const newInsertPayload = batchPayload.filter((s) => !existingIds.has(s.id))

    if (existingByIdPayload.length > 0) {
      const updatedExistingRows = await queryNeon<{ id: string }>(
        `UPDATE public.customers AS target
         SET historical_orders = (
           SELECT COALESCE(jsonb_agg(entry.obj), '[]'::jsonb)
           FROM (
             SELECT DISTINCT ON (COALESCE(obj->>'id', obj::text)) obj
             FROM (
               SELECT obj, 0 AS prio
               FROM jsonb_array_elements(COALESCE(target.historical_orders, '[]'::jsonb)) AS obj
               UNION ALL
               SELECT obj, 1 AS prio
               FROM jsonb_array_elements(s.historical_orders) AS obj
             ) combined
             ORDER BY COALESCE(obj->>'id', obj::text), prio ASC
           ) entry
         ),
         updated_at = GREATEST(target.updated_at, s.updated_at)
         FROM jsonb_to_recordset($1::jsonb) AS s(
           id uuid,
           historical_orders jsonb,
           updated_at timestamptz
         )
         WHERE target.id = s.id
           AND EXISTS (
             SELECT 1
             FROM jsonb_array_elements(s.historical_orders) AS incoming
             WHERE NOT EXISTS (
               SELECT 1
               FROM jsonb_array_elements(COALESCE(target.historical_orders, '[]'::jsonb)) AS existing
               WHERE existing->>'id' = incoming->>'id'
             )
           )
         RETURNING target.id`,
        [JSON.stringify(existingByIdPayload)]
      )
      syncedCount += updatedExistingRows.length
    }

    if (newInsertPayload.length > 0) {
      const syncedRows = await queryNeon<{ id: string }>(
        `INSERT INTO public.customers (
          id, name, custom_name, phone, email, maps_url, doorstep_address,
          notes, source, match_key, historical_orders, created_at, updated_at
        )
        SELECT
          s.id,
          s.name,
          s.custom_name,
          s.phone,
          s.email,
          s.maps_url,
          s.doorstep_address,
          s.notes,
          s.source,
          s.match_key,
          COALESCE(s.historical_orders, '[]'::jsonb),
          s.created_at,
          s.updated_at
        FROM jsonb_to_recordset($1::jsonb) AS s(
          id uuid,
          name text,
          custom_name text,
          phone text,
          email text,
          maps_url text,
          doorstep_address text,
          notes text,
          source text,
          match_key text,
          historical_orders jsonb,
          created_at timestamptz,
          updated_at timestamptz
        )
        ON CONFLICT (match_key) WHERE match_key IS NOT NULL AND match_key <> 'name:unknown'
        DO UPDATE SET
          historical_orders = (
            SELECT COALESCE(jsonb_agg(entry.obj), '[]'::jsonb)
            FROM (
              SELECT DISTINCT ON (COALESCE(obj->>'id', obj::text)) obj
              FROM (
                SELECT obj, 0 AS prio
                FROM jsonb_array_elements(COALESCE(public.customers.historical_orders, '[]'::jsonb)) AS obj
                UNION ALL
                SELECT obj, 1 AS prio
                FROM jsonb_array_elements(EXCLUDED.historical_orders) AS obj
              ) combined
              ORDER BY COALESCE(obj->>'id', obj::text), prio ASC
            ) entry
          ),
          updated_at = GREATEST(public.customers.updated_at, EXCLUDED.updated_at)
        WHERE EXISTS (
          SELECT 1
          FROM jsonb_array_elements(EXCLUDED.historical_orders) AS incoming
          WHERE NOT EXISTS (
            SELECT 1
            FROM jsonb_array_elements(COALESCE(public.customers.historical_orders, '[]'::jsonb)) AS existing
            WHERE existing->>'id' = incoming->>'id'
          )
        )
        RETURNING id`,
        [JSON.stringify(newInsertPayload)]
      )
      syncedCount += syncedRows.length
    }

    await fetchStoredCustomers()
    return {
      syncedCount,
      sourceCount: seeds.length,
      sourceUnavailable: false,
    }
  }

  const local = readLocalStoredCustomers()
  const mergedList = [...local]
  const byId = new Map<string, number>()
  const byMatchKey = new Map<string, number>()
  mergedList.forEach((c, idx) => {
    byId.set(c.id, idx)
    byMatchKey.set(getCustomerMatchKey(c.phone, c.name), idx)
  })

  let localSynced = 0
  for (const seed of seeds) {
    const key = getCustomerMatchKey(seed.phone, seed.name)
    const existingIndex = byId.get(seed.id) ?? byMatchKey.get(key)
    if (existingIndex === undefined) {
      mergedList.push(seed)
      const newIdx = mergedList.length - 1
      byId.set(seed.id, newIdx)
      byMatchKey.set(key, newIdx)
      localSynced += 1
      continue
    }

    const current = mergedList[existingIndex]
    const mergedHistory = mergeOrderHistoryLists(current.historical_orders, seed.historical_orders)
    if (mergedHistory.addedCount > 0) {
      mergedList[existingIndex] = {
        ...current,
        historical_orders: mergedHistory.orders,
        updated_at:
          new Date(seed.updated_at).getTime() > new Date(current.updated_at).getTime()
            ? seed.updated_at
            : current.updated_at,
      }
      localSynced += 1
    }
  }
  writeLocalStoredCustomers(mergedList, true)
  return {
    syncedCount: localSynced,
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
  const cleanNullable = (v: string | null | undefined) => v?.trim() || null

  const hasCustomName = input.custom_name !== undefined
  const hasEmail = input.email !== undefined
  const hasMapsUrl = input.maps_url !== undefined
  const hasAddress = input.doorstep_address !== undefined
  const hasNotes = input.notes !== undefined
  const hasHistoricalOrders = input.historical_orders !== undefined

  const cleanCustomName = cleanNullable(input.custom_name)
  const cleanEmail = cleanNullable(input.email)
  const cleanMapsUrl = cleanNullable(input.maps_url)
  const cleanAddress = cleanNullable(input.doorstep_address)
  const cleanNotes = cleanNullable(input.notes)

  const clearedNow: ClearableCustomerField[] = []
  const unclearFields: ClearableCustomerField[] = []
  const trackClearable = (
    field: ClearableCustomerField,
    provided: boolean,
    val: string | null
  ) => {
    if (!provided) return
    if (val === null) clearedNow.push(field)
    else unclearFields.push(field)
  }
  trackClearable("custom_name", hasCustomName, cleanCustomName)
  trackClearable("email", hasEmail, cleanEmail)
  trackClearable("maps_url", hasMapsUrl, cleanMapsUrl)
  trackClearable("doorstep_address", hasAddress, cleanAddress)
  trackClearable("notes", hasNotes, cleanNotes)

  const candidateId =
    input.id && UUID_RE.test(input.id) ? input.id : crypto.randomUUID()
  const insertCustomName = hasCustomName ? cleanCustomName : cleanName

  const pgEnabled = isPostgresConfigured()
  if (pgEnabled) {
    await ensureCustomersTable()
    const useMatchKeyConflict =
      !(input.id && UUID_RE.test(input.id)) && targetKey !== "name:unknown"
    const conflictTarget = useMatchKeyConflict
      ? "ON CONFLICT (match_key) WHERE match_key IS NOT NULL AND match_key <> 'name:unknown'"
      : "ON CONFLICT (id)"

    const rows = await queryNeon(
      `INSERT INTO public.customers (
        id, name, custom_name, phone, email, maps_url, doorstep_address,
        notes, source, match_key, cleared_fields, historical_orders, created_at, updated_at
      ) VALUES (
        $1::uuid, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11::jsonb, $12::jsonb, $13::timestamptz, $14::timestamptz
      )
      ${conflictTarget} DO UPDATE SET
        name = EXCLUDED.name,
        custom_name = CASE
          WHEN $15::boolean THEN EXCLUDED.custom_name
          WHEN COALESCE(public.customers.cleared_fields, '[]'::jsonb) ? 'custom_name' THEN NULL
          ELSE COALESCE(public.customers.custom_name, EXCLUDED.custom_name)
        END,
        phone = EXCLUDED.phone,
        match_key = EXCLUDED.match_key,
        email = CASE WHEN $16::boolean THEN EXCLUDED.email ELSE public.customers.email END,
        maps_url = CASE WHEN $17::boolean THEN EXCLUDED.maps_url ELSE public.customers.maps_url END,
        doorstep_address = CASE WHEN $18::boolean THEN EXCLUDED.doorstep_address ELSE public.customers.doorstep_address END,
        notes = CASE WHEN $19::boolean THEN EXCLUDED.notes ELSE public.customers.notes END,
        cleared_fields = (
          SELECT COALESCE(jsonb_agg(DISTINCT elem), '[]'::jsonb)
          FROM jsonb_array_elements_text(
            COALESCE(public.customers.cleared_fields, '[]'::jsonb) || EXCLUDED.cleared_fields
          ) AS t(elem)
          WHERE NOT (elem IN (SELECT jsonb_array_elements_text($21::jsonb)))
        ),
        source = EXCLUDED.source,
        historical_orders = CASE WHEN $20::boolean THEN EXCLUDED.historical_orders ELSE public.customers.historical_orders END,
        updated_at = EXCLUDED.updated_at
      RETURNING *`,
      [
        candidateId,
        cleanName,
        insertCustomName,
        storedPhone,
        cleanEmail,
        cleanMapsUrl,
        cleanAddress,
        cleanNotes,
        input.source || "custom",
        targetKey,
        JSON.stringify(clearedNow),
        JSON.stringify(input.historical_orders || []),
        now,
        now,
        hasCustomName,
        hasEmail,
        hasMapsUrl,
        hasAddress,
        hasNotes,
        hasHistoricalOrders,
        JSON.stringify(unclearFields),
      ]
    )
    if (rows.length > 0) {
      const saved = mapPgRowToCustomer(rows[0])
      const existingAll = readLocalStoredCustomers()
      const updatedLocal = [
        saved,
        ...existingAll.filter(
          (c) => c.id !== saved.id && getCustomerMatchKey(c.phone, c.name) !== targetKey
        ),
      ]
      writeLocalStoredCustomers(updatedLocal, false)
      return saved
    }
  }

  const existingAll = await fetchStoredCustomers()
  const existing = existingAll.find(
    (c) =>
      (input.id && c.id === input.id) ||
      getCustomerMatchKey(c.phone, c.name) === targetKey
  )
  const mergedCleared = mergeClearedFieldsList(
    existing?.cleared_fields,
    clearedNow,
    unclearFields
  )

  const record: CustomerStoredRecord = {
    id:
      (input.id && UUID_RE.test(input.id) ? input.id : undefined) ||
      existing?.id ||
      candidateId,
    name: cleanName,
    custom_name: hasCustomName
      ? cleanCustomName
      : existing?.cleared_fields?.includes("custom_name")
        ? null
        : existing?.custom_name ?? cleanName,
    phone: storedPhone,
    email: hasEmail ? cleanEmail : existing?.email ?? null,
    maps_url: hasMapsUrl ? cleanMapsUrl : existing?.maps_url ?? null,
    doorstep_address: hasAddress ? cleanAddress : existing?.doorstep_address ?? null,
    notes: hasNotes ? cleanNotes : existing?.notes ?? null,
    ...(mergedCleared.length > 0 ? { cleared_fields: mergedCleared } : {}),
    source: input.source || existing?.source || "custom",
    historical_orders: input.historical_orders ?? existing?.historical_orders ?? [],
    created_at: existing?.created_at || now,
    updated_at: now,
  }

  const updatedLocal = [
    record,
    ...existingAll.filter(
      (c) => c.id !== record.id && getCustomerMatchKey(c.phone, c.name) !== targetKey
    ),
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

  const clearedNow: ClearableCustomerField[] = []
  const unclearFields: ClearableCustomerField[] = []
  const trackPatchField = (
    field: ClearableCustomerField,
    raw: string | null | undefined
  ): string | null | undefined => {
    if (raw === undefined) return undefined
    const clean = cleanNullable(raw) ?? null
    if (clean === null) clearedNow.push(field)
    else unclearFields.push(field)
    return clean
  }

  const patchedCustomName = trackPatchField("custom_name", patch.custom_name)
  const patchedEmail = trackPatchField("email", patch.email)
  const patchedMapsUrl = trackPatchField("maps_url", patch.maps_url)
  const patchedAddress = trackPatchField("doorstep_address", patch.doorstep_address)
  const patchedNotes = trackPatchField("notes", patch.notes)

  const pgEnabled = isPostgresConfigured()
  if (pgEnabled && UUID_RE.test(id)) {
    await ensureCustomersTable()
    const currentRows = await queryNeon<{ phone: string | null; name: string | null }>(
      `SELECT phone, name FROM public.customers WHERE id = $1::uuid LIMIT 1`,
      [id]
    )
    if (currentRows.length === 0) return null
    const current = currentRows[0]

    const assignments: string[] = []
    const params: unknown[] = []
    let idx = 1

    const pushCol = (col: string, val: unknown, cast = "") => {
      assignments.push(`"${col}" = $${idx++}${cast}`)
      params.push(val)
    }

    const cleanName = patch.name !== undefined ? patch.name.trim() : undefined
    if (cleanName !== undefined) pushCol("name", cleanName)
    if (patchedCustomName !== undefined) pushCol("custom_name", patchedCustomName)
    if (cleanPhone !== undefined) pushCol("phone", cleanPhone)
    if (cleanPhone !== undefined || cleanName !== undefined) {
      const nextMatchKey = getCustomerMatchKey(
        cleanPhone !== undefined ? cleanPhone : current.phone,
        cleanName !== undefined ? cleanName : current.name
      )
      pushCol("match_key", nextMatchKey)
    }
    if (patchedEmail !== undefined) pushCol("email", patchedEmail)
    if (patchedMapsUrl !== undefined) pushCol("maps_url", patchedMapsUrl)
    if (patchedAddress !== undefined) pushCol("doorstep_address", patchedAddress)
    if (patchedNotes !== undefined) pushCol("notes", patchedNotes)
    if (clearedNow.length > 0 || unclearFields.length > 0) {
      const clearedIdx = idx++
      const unclearIdx = idx++
      params.push(JSON.stringify(clearedNow), JSON.stringify(unclearFields))
      assignments.push(`"cleared_fields" = (
        SELECT COALESCE(jsonb_agg(DISTINCT elem), '[]'::jsonb)
        FROM jsonb_array_elements_text(
          COALESCE("cleared_fields", '[]'::jsonb) || $${clearedIdx}::jsonb
        ) AS t(elem)
        WHERE NOT (elem IN (SELECT jsonb_array_elements_text($${unclearIdx}::jsonb)))
      )`)
    }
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
  const foundIndex = existingAll.findIndex((c) => c.id === id)
  if (foundIndex < 0) return null
  const existing = existingAll[foundIndex]
  const nextPhone = cleanPhone !== undefined ? cleanPhone : existing.phone
  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name
  const nextMatchKey = getCustomerMatchKey(nextPhone, nextName)
  if (
    nextMatchKey.startsWith("phone:") &&
    existingAll.some(
      (c) => c.id !== id && getCustomerMatchKey(c.phone, c.name) === nextMatchKey
    )
  ) {
    throw Object.assign(
      new Error("Another customer profile already uses that phone number."),
      { code: "23505" }
    )
  }

  const nextCleared = mergeClearedFieldsList(
    existing.cleared_fields,
    clearedNow,
    unclearFields
  )
  const baseWithoutCleared: CustomerStoredRecord = { ...existing }
  delete baseWithoutCleared.cleared_fields
  const updated: CustomerStoredRecord = {
    ...baseWithoutCleared,
    ...(patch.name !== undefined ? { name: nextName } : {}),
    ...(patchedCustomName !== undefined ? { custom_name: patchedCustomName } : {}),
    ...(cleanPhone !== undefined ? { phone: cleanPhone } : {}),
    ...(patchedEmail !== undefined ? { email: patchedEmail } : {}),
    ...(patchedMapsUrl !== undefined ? { maps_url: patchedMapsUrl } : {}),
    ...(patchedAddress !== undefined ? { doorstep_address: patchedAddress } : {}),
    ...(patchedNotes !== undefined ? { notes: patchedNotes } : {}),
    ...(nextCleared.length > 0 ? { cleared_fields: nextCleared } : {}),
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
