import fs from "fs"
import os from "os"
import path from "path"
import crypto from "crypto"
import { isPostgresConfigured, queryNeon } from "@/lib/postgres-db"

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
  itemId: string
  itemName: string
  imageDataUrl: string
  caption?: string | null
}

let tableReadyPromise: Promise<void> | null = null

function getPrimaryPhotosFile(): string {
  return path.join(process.cwd(), "data", "received_photos.json")
}

function getTmpPhotosFile(): string {
  return path.join(os.tmpdir(), "gorobo-received-photos.json")
}

function readLocalPhotos(): ReceivedComponentPhotoRecord[] {
  for (const file of [getTmpPhotosFile(), getPrimaryPhotosFile()]) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8"))
        if (Array.isArray(parsed)) return parsed as ReceivedComponentPhotoRecord[]
      }
    } catch {
      // try next path
    }
  }
  return []
}

function writeLocalPhotos(records: ReceivedComponentPhotoRecord[]): void {
  const payload = JSON.stringify(records, null, 2)
  try {
    const primary = getPrimaryPhotosFile()
    const dir = path.dirname(primary)
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true })
    }
    fs.writeFileSync(/*turbopackIgnore: true*/ primary, payload, "utf-8")
    return
  } catch {
    // read-only serverless bundle
  }
  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ getTmpPhotosFile(), payload, "utf-8")
  } catch {
    // ignore
  }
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

/** Saves uploaded photos of received components for an order into Neon Postgres and local fallback. */
export async function saveReceivedPhotos(input: {
  orderId: string
  trackingNumber: string | null
  customerName: string
  customerNote?: string | null
  photos: SaveReceivedPhotoInput[]
}): Promise<ReceivedComponentPhotoRecord[]> {
  const now = new Date().toISOString()
  const created: ReceivedComponentPhotoRecord[] = input.photos.map((p) => ({
    id: crypto.randomUUID(),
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

  const localExisting = readLocalPhotos()
  writeLocalPhotos([...created, ...localExisting].slice(0, 200))

  if (isPostgresConfigured()) {
    await ensurePhotosTable()
    for (const rec of created) {
      await queryNeon(
        `INSERT INTO public.received_component_photos (
          id, order_id, tracking_number, customer_name, item_id, item_name,
          image_data_url, caption, customer_note, created_at
        ) VALUES (
          $1::uuid, $2, $3, $4, $5, $6,
          $7, $8, $9, $10::timestamptz
        )`,
        [
          rec.id,
          rec.order_id,
          rec.tracking_number,
          rec.customer_name,
          rec.item_id,
          rec.item_name,
          rec.image_data_url,
          rec.caption,
          rec.customer_note,
          rec.created_at,
        ]
      )
    }
  }

  return created
}

/** Fetches all customer-uploaded photos matching an order ID or tracking number. */
export async function getReceivedPhotosByOrder(
  orderId: string,
  trackingNumber?: string | null
): Promise<ReceivedComponentPhotoRecord[]> {
  if (isPostgresConfigured()) {
    try {
      await ensurePhotosTable()
      const rows = trackingNumber
        ? await queryNeon(
            `SELECT * FROM public.received_component_photos
             WHERE order_id = $1 OR tracking_number = $2
             ORDER BY created_at DESC`,
            [orderId, trackingNumber]
          )
        : await queryNeon(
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

  return readLocalPhotos().filter(
    (p) => p.order_id === orderId || (trackingNumber && p.tracking_number === trackingNumber)
  )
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
  if (isPostgresConfigured()) {
    try {
      await ensurePhotosTable()
      await queryNeon(`DELETE FROM public.received_component_photos WHERE id = $1::uuid`, [id])
    } catch (err) {
      console.warn("[received-photos-db] Delete warning:", err)
    }
  }
  const filtered = readLocalPhotos().filter((p) => p.id !== id)
  writeLocalPhotos(filtered)
  return true
}
