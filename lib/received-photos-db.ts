import crypto from "crypto"
import { isPostgresConfigured, queryNeon } from "@/lib/postgres-db"
import { readJsonStore, resolveLocalStorePaths, writeJsonStore } from "@/lib/local-store"

export interface ReceivedComponentPhotoRecord {
  id: string
  order_id: string
  tracking_number: string | null
  customer_name: string
  item_id: string
  item_name: string
  image_data_url: string
  caption: string | null
  customer_note: string | null
  created_at: string
}

export interface SaveReceivedPhotoInput {
  id?: string
  itemId: string
  itemName: string
  imageDataUrl: string
  caption?: string | null
}

let tableReadyPromise: Promise<void> | null = null

function getPhotosStorePaths() {
  return resolveLocalStorePaths("received_photos.json", "gorobo-received-photos.json")
}

function readLocalPhotos(): ReceivedComponentPhotoRecord[] {
  const { data } = readJsonStore<ReceivedComponentPhotoRecord[]>(
    getPhotosStorePaths(),
    [],
    (v): v is ReceivedComponentPhotoRecord[] => Array.isArray(v)
  )
  return data
}

function writeLocalPhotos(records: ReceivedComponentPhotoRecord[], required = false): void {
  writeJsonStore(getPhotosStorePaths(), records, { required })
}

async function ensurePhotosTable(): Promise<void> {
  if (!isPostgresConfigured()) return
  if (!tableReadyPromise) {
    tableReadyPromise = (async () => {
      await queryNeon(`
        CREATE TABLE IF NOT EXISTS public.received_component_photos (
          id uuid PRIMARY KEY,
          order_id text NOT NULL,
          tracking_number text,
          customer_name text NOT NULL,
          item_id text NOT NULL,
          item_name text NOT NULL,
          image_data_url text NOT NULL,
          caption text,
          customer_note text,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `)
    })().catch((err) => {
      tableReadyPromise = null
      throw err
    })
  }
  await tableReadyPromise
}

function mapPgPhotoRow(row: Record<string, unknown>): ReceivedComponentPhotoRecord {
  return {
    id: String(row.id),
    order_id: String(row.order_id),
    tracking_number: row.tracking_number ? String(row.tracking_number) : null,
    customer_name: String(row.customer_name || "Customer"),
    item_id: String(row.item_id || "all-components"),
    item_name: String(row.item_name || "All Received Components"),
    image_data_url: String(row.image_data_url || ""),
    caption: row.caption ? String(row.caption) : null,
    customer_note: row.customer_note ? String(row.customer_note) : null,
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at || new Date().toISOString()),
  }
}

/** Saves uploaded photos of received components with idempotent UUID deduplication. */
export async function saveReceivedPhotosWithStats(input: {
  orderId: string
  trackingNumber: string | null
  customerName: string
  customerNote?: string | null
  photos: SaveReceivedPhotoInput[]
}): Promise<{ records: ReceivedComponentPhotoRecord[]; insertedCount: number }> {
  const now = new Date().toISOString()
  const dedupedInput: SaveReceivedPhotoInput[] = []
  const seenInputIds = new Set<string>()
  for (const p of input.photos) {
    const resolvedId = p.id || crypto.randomUUID()
    if (seenInputIds.has(resolvedId)) continue
    seenInputIds.add(resolvedId)
    dedupedInput.push({ ...p, id: resolvedId })
  }

  const created: ReceivedComponentPhotoRecord[] = dedupedInput.map((p) => ({
    id: p.id!,
    order_id: input.orderId,
    tracking_number: input.trackingNumber,
    customer_name: input.customerName,
    item_id: p.itemId,
    item_name: p.itemName,
    image_data_url: p.imageDataUrl,
    caption: p.caption?.trim() || null,
    customer_note: input.customerNote?.trim() || null,
    created_at: now,
  }))

  let insertedCount = created.length
  let resultRecords: ReceivedComponentPhotoRecord[] = created

  const pgEnabled = isPostgresConfigured()
  if (pgEnabled) {
    await ensurePhotosTable()
    const insertedRows = await queryNeon(
      `INSERT INTO public.received_component_photos (
        id, order_id, tracking_number, customer_name, item_id, item_name,
        image_data_url, caption, customer_note, created_at
      )
      SELECT
        t.id, t.order_id, t.tracking_number, t.customer_name, t.item_id, t.item_name,
        t.image_data_url, t.caption, t.customer_note, t.created_at
      FROM jsonb_to_recordset($1::jsonb) AS t(
        id uuid,
        order_id text,
        tracking_number text,
        customer_name text,
        item_id text,
        item_name text,
        image_data_url text,
        caption text,
        customer_note text,
        created_at timestamptz
      )
      ON CONFLICT (id) DO NOTHING
      RETURNING *`,
      [JSON.stringify(created)]
    )
    insertedCount = insertedRows.length

    if (insertedRows.length < created.length) {
      const requestedIds = created.map((c) => c.id)
      const matchingRows = await queryNeon(
        `SELECT * FROM public.received_component_photos
         WHERE order_id = $1 AND id = ANY($2::uuid[])`,
        [input.orderId, requestedIds]
      )
      resultRecords = matchingRows.map(mapPgPhotoRow)
    } else {
      resultRecords = insertedRows.map(mapPgPhotoRow)
    }
  }

  const localExisting = readLocalPhotos()
  const existingById = new Map(localExisting.map((r) => [r.id, r]))
  const localInserted = created.filter((r) => !existingById.has(r.id))
  if (!pgEnabled) {
    insertedCount = localInserted.length
    resultRecords = created
      .map((r) => {
        const existing = existingById.get(r.id)
        if (existing) {
          return existing.order_id === input.orderId ? existing : null
        }
        return r
      })
      .filter((r): r is ReceivedComponentPhotoRecord => r !== null)
  }

  if (localInserted.length > 0) {
    const mergedLocal = [...localInserted, ...localExisting]
    writeLocalPhotos(pgEnabled ? mergedLocal.slice(0, 200) : mergedLocal, !pgEnabled)
  }

  return { records: resultRecords, insertedCount }
}

/** Saves uploaded photos of received components for an order into Neon Postgres and local fallback. */
export async function saveReceivedPhotos(input: {
  orderId: string
  trackingNumber: string | null
  customerName: string
  customerNote?: string | null
  photos: SaveReceivedPhotoInput[]
}): Promise<ReceivedComponentPhotoRecord[]> {
  const { records } = await saveReceivedPhotosWithStats(input)
  return records
}

/** Fetches all customer-uploaded photos matching an exact order ID. */
export async function getReceivedPhotosByOrder(
  orderId: string,
  _trackingNumber?: string | null
): Promise<ReceivedComponentPhotoRecord[]> {
  if (isPostgresConfigured()) {
    try {
      await ensurePhotosTable()
      const rows = await queryNeon(
        `SELECT * FROM public.received_component_photos
         WHERE order_id = $1
         ORDER BY created_at DESC`,
        [orderId]
      )
      return rows.map(mapPgPhotoRow)
    } catch (err) {
      console.warn("[received-photos-db] Query fallback:", err)
    }
  }

  return readLocalPhotos().filter((p) => p.order_id === orderId)
}

/** Fetches recent uploaded received component photos across all orders for admin review. */
export async function getAllReceivedPhotos(limit = 60): Promise<ReceivedComponentPhotoRecord[]> {
  if (isPostgresConfigured()) {
    try {
      await ensurePhotosTable()
      const rows = await queryNeon(
        `SELECT * FROM public.received_component_photos ORDER BY created_at DESC LIMIT $1`,
        [Math.max(1, Math.min(200, limit))]
      )
      return rows.map(mapPgPhotoRow)
    } catch (err) {
      console.warn("[received-photos-db] List all fallback:", err)
    }
  }
  return readLocalPhotos().slice(0, limit)
}

/** Deletes a specific uploaded photo by ID (admin only). */
export async function deleteReceivedPhoto(id: string): Promise<boolean> {
  const pgEnabled = isPostgresConfigured()
  if (pgEnabled) {
    await ensurePhotosTable()
    await queryNeon(`DELETE FROM public.received_component_photos WHERE id = $1::uuid`, [id])
  }
  const filtered = readLocalPhotos().filter((p) => p.id !== id)
  writeLocalPhotos(filtered, !pgEnabled)
  return true
}
