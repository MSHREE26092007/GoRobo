/**
 * Finds the products without a photo and gives them one that the shop may use.
 *
 *     npx tsx scripts/fetch-missing-images.ts
 *
 * It only uses sources with an open licence (see SOURCES in photos/rules.ts), and only photos that a person matched
 * to exact product names in photos/chosen.json. It does not copy photos from other shops: they belong to those shops.
 * The shop's own photos are never replaced, and nothing is written to the database: the site looks a photo up by name.
 * See docs/product-pictures.md.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"
import chosen from "./photos/chosen.json"
import { addressOf, bigEnough, creditFrom, isAllowed, isLive, needsPhoto, pageOf, partBigEnough, recipe, SOURCES, thumbOf, type Choice } from "./photos/rules"

const ROOT = join(import.meta.dirname, "..")
const OUT = join(ROOT, "public/images/components")
const REPORT = join(ROOT, "scripts/image-audit-report.json")
const CREDITS = join(ROOT, "lib/free-photos.json")
const SHOP = process.env.SHOP_URL ?? "https://go-robo.vercel.app"
const SIZE = 800
const PAUSE = 1500

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const plain = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase()

/** Waits as long as a busy server asks for, and gives up after a few tries. */
async function get(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const answer = await fetch(url, { headers: { "user-agent": "parts-photo-search/1.0" }, signal: AbortSignal.timeout(60_000) })
    if (answer.ok) return answer
    if (answer.status !== 429 || attempt === 8) throw new Error(`${answer.status} from ${new URL(url).host}`)
    const seconds = Number(answer.headers.get("retry-after") || 10) + 1
    console.log(`${new URL(url).host} asks to wait ${seconds} seconds`)
    await wait(seconds * 1000)
  }
}

type Credit = { by: string; license: string; licenseUrl: string }
type Found = Credit & { address: string }

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " }
const text = (html = "") => html.replace(/<[^>]+>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&(\w+);/g, (all, name) => ENTITIES[name] ?? all).replace(/\s+/g, " ").trim()

/** Licence, photographer and address of each photo on Commons, by file name. */
async function askCommons(files: string[]): Promise<Map<string, Found>> {
  const found = new Map<string, Found>()
  for (let i = 0; i < files.length; i += 40) {
    const query = new URLSearchParams({
      action: "query", format: "json", formatversion: "2", titles: files.slice(i, i + 40).map((f) => `File:${f}`).join("|"),
      prop: "imageinfo", iiprop: "url|size|extmetadata", iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Attribution",
    })
    const answer = await (await get(`https://commons.wikimedia.org/w/api.php?${query}`)).json()
    if (answer.error) throw new Error(answer.error.info)
    for (const page of answer.query.pages) {
      const info = page.imageinfo?.[0]
      if (!info) continue
      const about = (name: string) => text(info.extmetadata[name]?.value)
      const license = about("LicenseShortName")
      found.set(page.title.slice("File:".length), {
        address: thumbOf(info), by: about("Attribution") || about("Artist"), license: /^cc0$/i.test(license) ? "CC0" : license,
        licenseUrl: about("LicenseUrl").replace(/^http:/, "https:"),
      })
    }
  }
  return found
}

/** A square picture on white, with the empty edge around the part cut off. */
async function makePicture(original: Buffer, crop?: number[]) {
  let image = sharp(original).rotate().flatten({ background: "#fff" })
  const { data, info } = await image.toBuffer({ resolveWithObject: true })
  if (!bigEnough(info)) throw new Error(`too small: ${info.width} x ${info.height}`)
  image = sharp(data)
  if (crop) {
    const [l, t, r, b] = [crop[0] * info.width, crop[1] * info.height, crop[2] * info.width, crop[3] * info.height].map(Math.round)
    image = sharp(await image.extract({ left: l, top: t, width: r - l, height: b - t }).toBuffer())
  }
  const trimmed = await image.clone().trim({ background: "#fff", threshold: 12 }).toBuffer({ resolveWithObject: true })
  if (!partBigEnough(trimmed.info)) throw new Error(`the part is too small in the photo: ${trimmed.info.width} x ${trimmed.info.height}`)
  const inner = SIZE - 2 * 24
  const part = await sharp(trimmed.data).resize(inner, inner, { fit: "inside" }).toBuffer()
  return sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: "#fff" } }).composite([{ input: part }]).webp({ quality: 80, effort: 6 }).toBuffer()
}

type Item = { id: string; name: string; category: string; image?: string | null }
type Report = { photos?: { key: string; recipe: string }[] }

async function main() {
  const { items, source } = (await (await get(`${SHOP}/api/gorobo/items`)).json()) as { items: Item[]; source?: string }
  if (!isLive(source)) throw new Error("The shop's database does not answer, so the list of products is not complete. Try again later. Nothing was changed.")
  // A photo this script added earlier is not the shop's own, so it is looked at again.
  const missing = items.filter((p) => needsPhoto(p.image) || /^\/images\/(components|free)\//.test(p.image!))
  const wanted = new Map(missing.map((p) => [plain(p.name), p]))
  console.log(`${items.length} products, ${missing.length} without a photo of the shop's own`)

  const before: Report = existsSync(REPORT) ? JSON.parse(readFileSync(REPORT, "utf8")) : {}
  const madeFrom = new Map(before.photos?.map((p) => [p.key, p.recipe]))
  const choices = (chosen as Choice[]).filter((c) => c.products.some((name) => wanted.has(plain(name))))
  const commons = await askCommons(choices.filter((c) => c.from === "commons").map((c) => c.file))
  mkdirSync(OUT, { recursive: true })

  const listed: (Credit & { key: string; title: string; source: string; products: string[] })[] = []
  const failed: { key: string; source: string; reason: string; products: string[] }[] = []
  for (const c of choices) {
    const path = join(OUT, `${c.key}.webp`)
    try {
      if (c.skip) throw new Error(c.skip)
      const found = c.from === "commons" ? commons.get(c.file) : { ...creditFrom(c.from)!, address: addressOf(c)! }
      if (!found) throw new Error("not on Wikimedia Commons")
      if (!isAllowed(found.license)) throw new Error(`the licence "${found.license}" does not allow use in a shop`)
      if (!existsSync(path) || madeFrom.get(c.key) !== recipe(c)) {
        await wait(PAUSE)
        writeFileSync(path, await makePicture(Buffer.from(await (await get(found.address)).arrayBuffer()), c.crop))
        console.log(`${c.key} (${SOURCES[c.from as keyof typeof SOURCES].name})`)
      }
      listed.push({ key: c.key, title: c.title, by: c.by ?? found.by, license: found.license, licenseUrl: found.licenseUrl, source: pageOf(c), products: c.products })
    } catch (error) {
      failed.push({ key: c.key, source: c.from, reason: (error as Error).message, products: c.products })
      console.log(`${c.key}: ${(error as Error).message}`)
    }
  }
  const keys = new Set(listed.map((p) => `${p.key}.webp`))
  for (const file of readdirSync(OUT)) if (!keys.has(file)) unlinkSync(join(OUT, file))
  writeFileSync(CREDITS, `${JSON.stringify(listed, null, 2)}\n`)

  const got = new Set(listed.flatMap((p) => p.products.map(plain)))
  const still = missing.filter((p) => !got.has(plain(p.name)))
  const count = (from: string) => {
    const photos = choices.filter((c) => c.from === from && keys.has(`${c.key}.webp`))
    const names = new Set(photos.flatMap((c) => c.products.map(plain)))
    return { photos: photos.length, products: missing.filter((p) => names.has(plain(p.name))).length }
  }
  const report = {
    ranAt: new Date().toISOString(), shop: SHOP,
    products: { total: items.length, withOwnPhoto: items.length - missing.length, withoutOwnPhoto: missing.length, gotFreePhoto: missing.length - still.length, stillWithoutPhoto: still.length },
    bySource: Object.fromEntries(Object.entries(SOURCES).map(([from, { name }]) => [name, count(from)])),
    notUsed: "Photos in other shops and on data sheet sites (robu.in, components101.com, robocraze.com, mouser.in, digikey.in) belong to those sites, and there is no permission to copy them.",
    failed,
    photos: choices.filter((c) => keys.has(`${c.key}.webp`)).map((c) => ({ key: c.key, recipe: recipe(c) })),
    needOwnPhoto: Object.fromEntries([...Map.groupBy(still, (p) => p.category)].sort(([a], [b]) => a.localeCompare(b)).map(([category, list]) => [category, list.map((p) => `${p.id} ${p.name}`)])),
  }
  writeFileSync(REPORT, `${JSON.stringify(report, null, 1)}\n`)
  console.log(report.products, report.bySource, failed.length ? `${failed.length} photos failed` : "no photo failed")
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
