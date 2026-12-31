import fs from "fs"
import path from "path"
import { describe, expect, it } from "vitest"
import { products, type Product } from "./products"
import looks from "@/components/3d/looks.json"
import { lookTable } from "@/components/3d/materials"
import { PARTS } from "@/components/3d/sequence-state"
import { SIMULATOR_PRESETS } from "./project-simulator"
import { LAB_ZONES, MISSIONS, pickBeltProducts, SHOWCASE, modelUrl, posterUrl, resolveShowcaseProduct, resolveZoneCategory, showcaseModel, showcasePhotos } from "./homepage-experience"

/** Hand-made stand-ins for the parts. Scenery only: the shop shows products by photo or real model. */
const PART_MODELS = ["esp32", "arduino-uno", "gear-motor", "servo", "ultrasonic", "bldc", "rover"] as const

const pub = path.join(process.cwd(), "public")
const manifest = JSON.parse(fs.readFileSync(path.join(pub, "data/catalog/manifest.json"), "utf8"))
const snapshot: Product[] = JSON.parse(fs.readFileSync(path.join(pub, "data/catalog", manifest.files.index), "utf8"))

describe.each([["bundled list", products], ["catalogue snapshot", snapshot]])("3D homepage against the %s", (_name, items) => {
  it.each(SHOWCASE)("links $id to its intended product", (entry) => {
    const product = resolveShowcaseProduct(items, entry)
    expect(product).not.toBeNull()
    expect(product!.name).toMatch(entry.pattern)
  })

  it.each(SHOWCASE)("shows a small copy of the photo the shop has for $id", (entry) => {
    const product = resolveShowcaseProduct(items, entry)!
    expect(product.name).toBe(entry.names[0])
    expect(product.image).toBe(entry.photo)
    expect(showcasePhotos(product, entry)).toEqual([{ large: `/images/showcase/${entry.id}.webp`, thumb: `/images/showcase/${entry.id}-thumb.webp` }])
  })

  it.each(LAB_ZONES)("links the $id zone to a category with products", (zone) => {
    expect(resolveZoneCategory(items, zone)?.count).toBeGreaterThan(0)
  })

  it.each(MISSIONS)("links the $id mission to a category with products", (mission) => {
    expect(resolveZoneCategory(items, mission)?.count).toBeGreaterThan(0)
  })

  it("puts only real, in-stock products with a photo on the belt, one per category", () => {
    const belt = pickBeltProducts(items)
    expect(belt.length).toBeGreaterThanOrEqual(6)
    expect(new Set(belt.map((p) => p.category)).size).toBe(belt.length)
    for (const p of belt) {
      expect(items).toContain(p)
      expect(p.inStock && p.image).toBeTruthy()
    }
  })
})

describe("3D homepage content", () => {
  const item = (name: string): Product => ({ id: name, name, category: "x", description: "", price: 1, image: "", inStock: true })

  it("prefers an exact name over a looser match that comes first", () => {
    const servo = SHOWCASE.find((s) => s.id === "servo")!
    const got = resolveShowcaseProduct([item("SG90 Servo Motor"), item("TowerPro MG995 Metal Gear Servo Motor 180 Degree Rotation")], servo)
    expect(got?.name).toContain("MG995")
  })

  it("reports no match instead of an unrelated product", () => {
    expect(resolveShowcaseProduct([item("Glue Gun 60Watts")], SHOWCASE[0])).toBeNull()
    expect(resolveShowcaseProduct([item("Combo Arduino Uno with Cable")], SHOWCASE[1])).toBeNull()
  })

  describe("photos and models in the product viewer", () => {
    const entry = SHOWCASE.find((s) => s.id === "servo")!
    const exact = { ...item(entry.names[0]), image: entry.photo }
    const small = { large: "/images/showcase/servo.webp", thumb: "/images/showcase/servo-thumb.webp" }
    const other = { ...item("SG90 Servo Motor"), image: "https://example.com/sg90.png" }

    it("follows a new photo the shop puts up, and falls back to the copy if that will not load", () => {
      const changed = { ...exact, image: "https://example.com/new.png" }
      expect(showcasePhotos(changed, entry)).toEqual([{ large: changed.image, thumb: changed.image }, small])
    })

    it("never shows one product's photo beside another product's name", () => {
      expect(showcasePhotos(other, entry)).toEqual([{ large: other.image, thumb: other.image }])
      expect(showcasePhotos({ ...other, image: "" }, entry)).toEqual([])
    })

    it("never passes a drawing off as a photo", () => {
      const drawing = "/images/parts/motor.svg"
      expect(showcasePhotos({ ...other, image: drawing }, entry)).toEqual([])
      expect(showcasePhotos({ ...exact, image: drawing }, entry)).toEqual([small])
    })

    it("never shows a free example photo without its credit", () => {
      expect(showcasePhotos({ ...other, image: "/images/components/esp-12e.webp" }, entry)).toEqual([])
    })

    it("still has a photo when the catalogue lists no such product", () => {
      expect(showcasePhotos(null, entry)).toEqual([small])
    })

    it("offers 3D only once the file is there, and only for the product it was made from", () => {
      expect(showcaseModel(exact, entry, [])).toBeNull()
      expect(showcaseModel(exact, entry, ["hc-sr04.glb"])).toBeNull()
      expect(showcaseModel(exact, entry, ["mg995-servo.glb"])).toBe("/models/products/mg995-servo.glb")
      expect(showcaseModel(other, entry, ["mg995-servo.glb"])).toBeNull()
      expect(showcaseModel(null, entry, ["mg995-servo.glb"])).toBeNull()
    })
  })

  it("keeps the photos small", () => {
    for (const { id } of SHOWCASE) {
      expect(fs.statSync(path.join(pub, `images/showcase/${id}.webp`)).size, id).toBeLessThan(45 * 1024)
      expect(fs.statSync(path.join(pub, `images/showcase/${id}-thumb.webp`)).size, id).toBeLessThan(5 * 1024)
    }
  })

  it("only links to simulator presets that exist", () => {
    const ids = SIMULATOR_PRESETS.map((p) => p.id)
    for (const zone of [...LAB_ZONES, ...MISSIONS]) expect(ids).toContain(zone.preset)
  })

  it("ships every model without extensions the CSP would block", () => {
    for (const id of ["robot-arm", "components", "drone", "lab", "factory", "outdoor", ...PART_MODELS] as const) {
      const file = fs.readFileSync(path.join(pub, modelUrl(id)))
      const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
      // Draco and Meshopt need WebAssembly; embedded images need blob: fetches.
      expect(json.extensionsRequired ?? []).toEqual(["KHR_mesh_quantization"])
      expect(json.images ?? []).toEqual([])
      expect(file.length).toBeLessThan(1024 * 1024)
    }
  })

  it("has a rover part for every step of the assembly sequence", () => {
    const file = fs.readFileSync(path.join(pub, modelUrl("rover")))
    const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
    const names = json.nodes.map((n: { name?: string }) => n.name)
    for (const part of PARTS) expect(names).toContain(part)
  })

  it("bakes shading and wear into every model", () => {
    for (const id of ["robot-arm", "drone", "rover", "lab", "factory", "outdoor", ...PART_MODELS] as const) {
      const file = fs.readFileSync(path.join(pub, modelUrl(id)))
      const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
      // Without vertex colours the wear shader would paint the whole model black.
      for (const mesh of json.meshes) for (const p of mesh.primitives) expect(p.attributes, id).toHaveProperty("COLOR_0")
    }
  })

  it("has a still image for every scene, for browsers without 3D", () => {
    const names = ["hero", "hero-mobile", "sequence", "lab", "simulator", "finale", "lift-left", "lift-right", ...MISSIONS.map((m) => `mission-${m.id}`)]
    for (const name of names) expect(fs.existsSync(path.join(pub, posterUrl(name))), name).toBe(true)
  })
})

describe("3D models draw in few calls", () => {
  const files = fs.readdirSync(path.join(pub, "models")).filter((f) => f.endsWith(".glb"))
  const read = (file: string) => {
    const bytes = fs.readFileSync(path.join(pub, "models", file))
    const json = bytes.readUInt32LE(12)
    return { gltf: JSON.parse(bytes.toString("utf8", 20, 20 + json)), bin: bytes.subarray(28 + json) }
  }

  it.each(files)("%s joins its plain surfaces, and every look it uses exists", (file) => {
    const { gltf, bin } = read(file)
    const name = (p: { material: number }) => gltf.materials[p.material].name as string
    for (const mesh of gltf.meshes) {
      const plain = mesh.primitives.filter((p: { material: number }) => !name(p).startsWith("tex_"))
      expect(plain.length).toBeLessThanOrEqual(1)
      for (const p of plain) {
        expect(name(p)).toBe("solid")
        const a = gltf.accessors[p.attributes.COLOR_0]
        const v = gltf.bufferViews[a.bufferView]
        const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
        let highest = 0
        for (let i = 0; i < a.count; i++) highest = Math.max(highest, bin[start + i * (v.byteStride ?? 4) + 2])
        expect(highest).toBeLessThan(looks.length)
      }
    }
  })

  it("has a full set of values for every look", () => {
    for (const fresh of [true, false]) {
      const table = lookTable(fresh)
      expect(table.length).toBe(looks.length * 16)
      expect(table.every(Number.isFinite)).toBe(true)
    }
  })
})
