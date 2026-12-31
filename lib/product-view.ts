/** What the 3D view of a part shows: a real model where there is one, otherwise its picture on a 3D plate. */
import { SHOWCASE, type ModelId } from "./homepage-experience"
import { isDrawing } from "./product-picture"
import type { Product } from "./products"

/** `example` models show the same type of part, and the viewer says so. */
export type ProductModel = { file: string; example: false } | { id: ModelId; example: true }

const plain = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase()

/** Model files that were in public/models/products when the site was built. See next.config.mjs. */
const MODEL_FILES = (process.env.PRODUCT_MODELS ?? "").split(",").filter(Boolean)

/** Parts that every maker builds the same way, by exact product name. */
export const EXAMPLE_MODELS: Record<string, ModelId> = {
  "Arduino Uno R3 ATmega328p Compaitable DIP Version": "arduino-uno",
  "ESP32 WROOM DEVIKIT V1 30 Pins": "esp32",
  "TowerPro MG995 Metal Gear Servo Motor 180 Degree Rotation": "servo",
  "HC-SR04 Ultrasonic sensor for Arduino/Raspberry Pi": "ultrasonic",
}
const EXAMPLES = new Map(Object.entries(EXAMPLE_MODELS).map(([name, id]) => [plain(name), id]))
const SHOWCASE_FILES = new Map(SHOWCASE.map((s) => [plain(s.names[0]), s.modelFile]))

/** Model files on this site or in the shop's own Supabase storage. The browser refuses all others. */
const OWN_MODEL = /^(?:\/(?!\/)|https:\/\/[\w-]+\.supabase\.co\/)[^?#]*\.gl(?:b|tf)(?:\?.*)?$/i

export function productModel(product: Pick<Product, "name" | "model_3d_url">, files: string[] = MODEL_FILES): ProductModel | null {
  if (product.model_3d_url && OWN_MODEL.test(product.model_3d_url)) return { file: product.model_3d_url, example: false }
  const known = plain(product.name)
  const file = [SHOWCASE_FILES.get(known), `${known.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.glb`].find((f) => f && files.includes(f))
  if (file) return { file: `/models/products/${file}`, example: false }
  const id = EXAMPLES.get(known)
  return id ? { id, example: true } : null
}

const FIGURE = /(?<![\w.])\d+(?:\.\d+)?(?:\s?(?:mAh|mA|kV|V|A|W|RPM|KV|kg|mm|cm|GHz|MHz|kHz|MB|GB|KB|inch)|\s?[x×]\s?\d+(?:\.\d+)?)(?![\w×])/gi

/** Sizes and ratings, exactly as the product's name says them. */
export const specsOf = (name: string): string[] => [...new Set(name.match(FIGURE) ?? [])].slice(0, 4)

export type PartFilter = { search?: string; category?: string; show?: "all" | "photos" | "models" }

/** Parts for the 3D explorer, the best to look at first. */
export function findParts(items: Product[], { search = "", category = "", show = "all" }: PartFilter): Product[] {
  const words = plain(search).split(" ").filter(Boolean)
  const ranks: Product[][] = [[], [], []]
  for (const p of items) {
    if (category && p.category !== category) continue
    if (words.length) {
      const text = `${p.name} ${p.category} ${p.id}`.toLowerCase()
      if (!words.every((w) => text.includes(w))) continue
    }
    const hasModel = !!productModel(p)
    const hasPhoto = !!p.image && !isDrawing(p.image)
    if ((show === "models" && !hasModel) || (show === "photos" && !hasPhoto)) continue
    ranks[hasModel ? 0 : hasPhoto ? 1 : 2].push(p)
  }
  return ranks.flat()
}
