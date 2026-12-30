import { createHash } from "node:crypto"
import { queryNeon } from "@/lib/postgres-db"

/**
 * Photos of products that staff upload. They are kept in the shop's own database, in a table of their own, and
 * products.image holds the address of the photo. See docs/product-pictures.md.
 */

const FOLDER = "/product-photos/"
export const MAX_PHOTO_BYTES = 4_000_000
export const isPartId = (id: string) => /^[A-Za-z0-9_-]{1,120}$/.test(id)

/** The file is not a usable photo. The message is for staff. */
export class PhotoError extends Error {}

/** Small, upright, on white, and without the place and phone details that a camera adds. */
export async function preparePhoto(file: Buffer): Promise<Buffer> {
  // Loaded only here, so that showing a photo to a customer stays quick.
  const { default: sharp } = await import("sharp")
  try {
    const image = sharp(file, { limitInputPixels: 40_000_000 })
    const { format, width, height } = await image.metadata()
    if (!["jpeg", "png", "webp"].includes(format)) throw new PhotoError("Choose a JPG, PNG or WebP photo.")
    if (Math.min(width, height) < 200) throw new PhotoError("This photo is too small. Choose one of at least 200 by 200 pixels.")
    return await image.rotate().resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true }).flatten({ background: "#fff" }).webp({ quality: 82 }).toBuffer()
  } catch (error) {
    throw error instanceof PhotoError ? error : new PhotoError("This file could not be read as a photo. Choose a JPG, PNG or WebP photo.")
  }
}

const noTable = (error: unknown) => /product_photos\W+does not exist/.test(String(error))

const SAVE = `WITH saved AS (
  INSERT INTO public.product_photos (product_id, photo, version, previous_image)
  SELECT id, decode($2, 'base64'), $3, image FROM public.products WHERE id = $1
  ON CONFLICT (product_id) DO UPDATE SET photo = EXCLUDED.photo, version = EXCLUDED.version, uploaded_at = NOW(),
    previous_image = CASE WHEN EXCLUDED.previous_image LIKE '${FOLDER}%' THEN product_photos.previous_image ELSE EXCLUDED.previous_image END
  RETURNING product_id)
UPDATE public.products SET image = $4, updated_at = NOW() WHERE id IN (SELECT product_id FROM saved) RETURNING image`

/** Shows the photo on the part, and returns its address. Null if the shop has no such part. */
export async function savePhoto(id: string, photo: Buffer): Promise<string | null> {
  const version = createHash("sha256").update(photo).digest("hex").slice(0, 12)
  const address = `${FOLDER}${id}/${version}.webp`
  const save = () => queryNeon(SAVE, [id, photo.toString("base64"), version, address])
  const rows = await save().catch(async (error) => {
    if (!noTable(error)) throw error
    await queryNeon(`CREATE TABLE IF NOT EXISTS public.product_photos (
      product_id text PRIMARY KEY,
      photo bytea NOT NULL,
      version text NOT NULL,
      previous_image text,
      uploaded_at timestamptz NOT NULL DEFAULT NOW()
    )`)
    return save()
  })
  return rows[0] ? address : null
}

const REMOVE = `WITH gone AS (DELETE FROM public.product_photos WHERE product_id = $1 RETURNING product_id, previous_image)
UPDATE public.products p SET updated_at = NOW(),
  image = CASE WHEN p.image LIKE '${FOLDER}%' THEN COALESCE(gone.previous_image, '') ELSE p.image END
FROM gone WHERE p.id = gone.product_id RETURNING p.image`

/** Deletes the photo and puts back the picture the part had before. Null if the part has no uploaded photo. */
export async function removePhoto(id: string): Promise<string | null> {
  const rows = await queryNeon(REMOVE, [id]).catch((error) => {
    if (noTable(error)) return []
    throw error
  })
  return rows[0] ? String(rows[0].image ?? "") : null
}

/** The part's uploaded photo and its version. Null if it has none. */
export async function readPhoto(id: string): Promise<{ photo: Buffer; version: string } | null> {
  const rows = await queryNeon("SELECT version, encode(photo, 'base64') AS photo FROM public.product_photos WHERE product_id = $1", [id]).catch((error) => {
    if (noTable(error)) return []
    throw error
  })
  return rows[0] ? { photo: Buffer.from(String(rows[0].photo), "base64"), version: String(rows[0].version) } : null
}
