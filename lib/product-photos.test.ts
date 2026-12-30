import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import sharp from "sharp"
import { DELETE, POST } from "@/app/api/admin/components/photo/route"
import { GET } from "@/app/product-photos/[id]/[file]/route"
import { ownPicture } from "@/lib/product-picture"
import { PhotoError, preparePhoto } from "@/lib/product-photos"
import { fitWithin } from "@/lib/shrink-photo"

const SITE = "https://go-robo.vercel.app"
const KEY = "test-staff-key"
vi.hoisted(() => { process.env.ADMIN_SECRET_KEY = "test-staff-key" })

const picture = (width: number, height: number, background = "#c33") => sharp({ create: { width, height, channels: 3, background } })
const db = vi.fn<(sql: string, params: unknown[]) => Record<string, unknown>[]>()
const row = { id: "GRB-0001", name: "30A ESC", category: "ESC", price: "589", image: "", in_stock: true }

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://user:pass@db.example.invalid/shop")
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "")
  db.mockReset().mockReturnValue([])
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    if (!String(url).startsWith("https://db.example.invalid/")) throw new Error(`Unexpected request to ${url}`)
    const { query, params } = JSON.parse(String(init.body))
    try { return Response.json({ rows: db(query, params) }) } catch (e) { return new Response((e as Error).message, { status: 400 }) }
  }))
  vi.spyOn(console, "error").mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const send = (method: "POST" | "DELETE", { id = "GRB-0001", body, headers = { "x-admin-key": KEY } }: { id?: string; body?: Uint8Array | string; headers?: Record<string, string> } = {}) =>
  (method === "POST" ? POST : DELETE)(new NextRequest(`${SITE}/api/admin/components/photo?id=${encodeURIComponent(id)}`, { method, body: body as BodyInit, headers }))

describe("a photo that staff add", () => {
  it("is made small, turned upright and stripped of where it was taken", async () => {
    const phone = await picture(3000, 2000).withExif({ IFD0: { Make: "Phone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "13/1 5/1 0/1" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer()
    expect((await sharp(phone).metadata()).exif).toBeDefined()
    const saved = await sharp(await preparePhoto(phone)).metadata()
    expect([saved.format, saved.width, saved.height]).toEqual(["webp", 667, 1000])
    expect(saved.exif).toBeUndefined()
    expect(saved.orientation).toBeUndefined()
  })

  it("is never made larger", async () => {
    const saved = await sharp(await preparePhoto(await picture(320, 240).png().toBuffer())).metadata()
    expect([saved.width, saved.height]).toEqual([320, 240])
  })

  it("gets a white background where it was see-through, like the shop's other photos", async () => {
    const clear = await sharp({ create: { width: 300, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()
    const { data } = await sharp(await preparePhoto(clear)).raw().toBuffer({ resolveWithObject: true })
    expect(Math.min(data[0], data[1], data[2])).toBeGreaterThan(250)
  })

  it.each([
    ["text", async () => Buffer.from("hello")],
    ["a web page", async () => Buffer.from("<html><script>alert(1)</script></html>")],
    ["a drawing file that can carry scripts", async () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><script>alert(1)</script></svg>')],
    ["a tiny picture", () => picture(120, 120).png().toBuffer()],
    ["nothing", async () => Buffer.alloc(0)],
  ])("cannot be %s", async (_name, make) => {
    await expect(preparePhoto(await make())).rejects.toBeInstanceOf(PhotoError)
  })

  it("is what customers see in place of the drawing", () => {
    const image = "/product-photos/GRB-0001/0123456789ab.webp"
    expect(ownPicture({ name: "30A ESC", category: "ESC", image })).toBe(image)
  })

  it("is shrunk on the phone before it is sent", () => {
    expect(fitWithin(4032, 3024, 1200)).toEqual({ width: 1200, height: 900 })
    expect(fitWithin(3024, 4032, 1200)).toEqual({ width: 900, height: 1200 })
    expect(fitWithin(800, 600, 1200)).toEqual({ width: 800, height: 600 })
    expect(fitWithin(5000, 1, 1200)).toEqual({ width: 1200, height: 1 })
  })
})

describe("saving and removing a photo", () => {
  it.each(["POST", "DELETE"] as const)("%s needs a staff sign-in, and touches nothing without one", async (method) => {
    for (const headers of [{}, { "x-admin-key": "wrong" }, { cookie: "gorobo_admin_session=1.fake" }] as Record<string, string>[]) {
      expect((await send(method, { headers, body: method === "POST" ? "x" : undefined })).status).toBe(401)
    }
    expect(db).not.toHaveBeenCalled()
  })

  it.each(["POST", "DELETE"] as const)("%s is refused from another website", async (method) => {
    expect((await send(method, { headers: { "x-admin-key": KEY, origin: "https://evil.example" }, body: method === "POST" ? "x" : undefined })).status).toBe(403)
    expect(db).not.toHaveBeenCalled()
  })

  it("saves the photo and the part's new picture address together", async () => {
    db.mockImplementation((_sql, params) => [{ ...row, image: params[3] }])
    const res = await send("POST", { body: new Uint8Array(await picture(800, 600).jpeg().toBuffer()) })
    const { success, image } = await res.json()
    expect([res.status, success]).toEqual([200, true])
    expect(image).toMatch(/^\/product-photos\/GRB-0001\/[a-f0-9]{12}\.webp$/)
    expect(db).toHaveBeenCalledTimes(1)
    const [sql, [id, photo, version, address]] = db.mock.calls[0]
    expect(sql).toMatch(/product_photos[\s\S]*UPDATE public\.products/)
    expect([id, address]).toEqual(["GRB-0001", image])
    expect(image).toContain(version)
    expect((await sharp(Buffer.from(String(photo), "base64")).metadata()).format).toBe("webp")
  })

  it("makes the place for photos the first time, then saves", async () => {
    let made = false
    db.mockImplementation((sql, params) => {
      if (/CREATE TABLE/.test(sql)) { made = true; return [] }
      if (!made) throw new Error('{"message":"relation \\"public.product_photos\\" does not exist","code":"42P01"}')
      return [{ ...row, image: params[3] }]
    })
    expect((await send("POST", { body: new Uint8Array(await picture(400, 400).jpeg().toBuffer()) })).status).toBe(200)
    expect(made).toBe(true)
  })

  it("says so when the part is not in the shop", async () => {
    const res = await send("POST", { body: new Uint8Array(await picture(400, 400).jpeg().toBuffer()) })
    expect([res.status, (await res.json()).success]).toEqual([404, false])
  })

  it("refuses a file that is not a photo, before the database is asked", async () => {
    const res = await send("POST", { body: "hello" })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/JPG/)
    expect(db).not.toHaveBeenCalled()
  })

  it("refuses a very large file and a strange part number", async () => {
    expect((await send("POST", { body: new Uint8Array(4_000_001) })).status).toBe(413)
    expect((await send("POST", { id: "../x", body: "x" })).status).toBe(400)
    expect((await send("DELETE", { id: "" })).status).toBe(400)
    expect(db).not.toHaveBeenCalled()
  })

  it("tells staff when the database is down, without its details", async () => {
    db.mockImplementation(() => { throw new Error("password authentication failed for user") })
    for (const res of [await send("POST", { body: new Uint8Array(await picture(400, 400).jpeg().toBuffer()) }), await send("DELETE")]) {
      expect(res.status).toBe(503)
      expect(JSON.stringify(await res.json())).not.toMatch(/password/)
    }
  })

  it("puts the earlier picture back when a photo is removed", async () => {
    db.mockReturnValue([{ ...row, image: "/images/products/esc.png" }])
    const res = await send("DELETE")
    expect([res.status, await res.json()]).toEqual([200, { success: true, image: "/images/products/esc.png" }])
  })

  it("has nothing to remove from a part without an uploaded photo", async () => {
    expect((await send("DELETE")).status).toBe(404)
    db.mockImplementation(() => { throw new Error('relation "public.product_photos" does not exist') })
    expect((await send("DELETE")).status).toBe(404)
  })
})

describe("showing a photo to customers", () => {
  const open = (id: string, file: string) => GET(new Request(`${SITE}/product-photos/x/y`), { params: Promise.resolve({ id, file }) })

  it("sends the picture and lets it be kept, because a new photo gets a new address", async () => {
    const webp = await preparePhoto(await picture(300, 300).png().toBuffer())
    db.mockReturnValue([{ version: "0123456789ab", photo: webp.toString("base64") }])
    const res = await open("GRB-0001", "0123456789ab.webp")
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("image/webp")
    expect(res.headers.get("x-content-type-options")).toBe("nosniff")
    const kept = [...(res.headers.get("cache-control") ?? "").matchAll(/max-?age=(\d+)/g)].map((m) => Number(m[1]))
    expect(kept.length).toBeGreaterThan(0)
    expect(Math.max(...kept)).toBeLessThanOrEqual(24 * 60 * 60) // docs/product-pictures.md: a removed photo is gone within a day
    expect(Buffer.from(await res.arrayBuffer()).equals(webp)).toBe(true)
    expect(db.mock.calls[0][1]).toEqual(["GRB-0001"])
  })

  it("shows the new photo to a customer whose list still has the replaced one, without keeping it there", async () => {
    const webp = await preparePhoto(await picture(300, 300).png().toBuffer())
    db.mockReturnValue([{ version: "ba9876543210", photo: webp.toString("base64") }])
    const res = await open("GRB-0001", "0123456789ab.webp")
    expect([res.status, res.headers.get("content-type"), res.headers.get("cache-control")]).toEqual([200, "image/webp", "no-store"])
    expect(Buffer.from(await res.arrayBuffer()).equals(webp)).toBe(true)
  })

  it("finds nothing for a removed photo or a made-up address", async () => {
    expect((await open("GRB-0001", "0123456789ab.webp")).status).toBe(404)
    db.mockClear()
    for (const [id, file] of [["GRB-0001", "x.webp"], ["../..", "0123456789ab.webp"], ["GRB-0001", "0123456789ab.svg"]]) {
      expect((await open(id, file)).status).toBe(404)
    }
    expect(db).not.toHaveBeenCalled()
  })

  it("does not let an outage be remembered as a missing photo", async () => {
    db.mockImplementation(() => { throw new Error("down") })
    const res = await open("GRB-0001", "0123456789ab.webp")
    expect([res.status, res.headers.get("cache-control")]).toEqual([503, "no-store"])
  })
})
