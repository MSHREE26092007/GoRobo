import data from "./free-photos.json"

/**
 * Photos with an open licence, which may be used in a shop if the maker of the photo and the licence are named.
 * They come from Wikimedia Commons and from the open documentation of the Zephyr Project and Espressif.
 * free-photos.json holds the credits, and the exact names of the products that each photo was checked against.
 * See docs/product-pictures.md.
 */

export type FreePhoto = {
  /** What the photo shows. */
  title: string
  by: string
  license: string
  licenseUrl: string
  /** The page where the photo comes from. */
  source: string
}

const FOLDER = "/images/components/"
const plain = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase()

/** By file name, without ".webp". */
export const FREE_PHOTOS: Record<string, FreePhoto> = Object.fromEntries(data.map(({ key, title, by, license, licenseUrl, source }) => [key, { title, by, license, licenseUrl, source }]))

/** The photo of each product, by its name in small letters. */
export const FREE_PHOTO_OF: Record<string, string> = Object.fromEntries(data.flatMap(({ key, products }) => products.map((name) => [plain(name), key])))

export function freePhotoOf(name: string): string | null {
  const known = plain(name)
  return Object.hasOwn(FREE_PHOTO_OF, known) ? `${FOLDER}${FREE_PHOTO_OF[known]}.webp` : null
}

export const isFreePhoto = (image: string) => image.startsWith(FOLDER)

export const creditOf = (image: string): FreePhoto | null => (isFreePhoto(image) && FREE_PHOTOS[image.slice(FOLDER.length, -".webp".length)]) || null
