import fs from "fs"
import path from "path"
import { describe, expect, it } from "vitest"
import { products, type Product } from "./products"
import { PARTS } from "@/components/3d/sequence-state"
import { SIMULATOR_PRESETS } from "./project-simulator"
import { LAB_ZONES, MISSIONS, pickBeltProducts, SHOWCASE, modelUrl, posterUrl, resolveShowcaseProduct, resolveZoneCategory } from "./homepage-experience"

const pub = path.join(process.cwd(), "public")
const manifest = JSON.parse(fs.readFileSync(path.join(pub, "data/catalog/manifest.json"), "utf8"))
const snapshot: Product[] = JSON.parse(fs.readFileSync(path.join(pub, "data/catalog", manifest.files.index), "utf8"))

describe.each([["bundled list", products], ["catalogue snapshot", snapshot]])("3D homepage against the %s", (_name, items) => {
  it.each(SHOWCASE)("links $id to its intended product", (entry) => {
    const product = resolveShowcaseProduct(items, entry)
    expect(product).not.toBeNull()
    expect(product!.name).toMatch(entry.pattern)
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

  it("only links to simulator presets that exist", () => {
    const ids = SIMULATOR_PRESETS.map((p) => p.id)
    for (const zone of [...LAB_ZONES, ...MISSIONS]) expect(ids).toContain(zone.preset)
  })

  it("ships every model without extensions the CSP would block", () => {
    for (const id of ["robot-arm", "components", "drone", "lab", "factory", "outdoor", ...SHOWCASE.map((s) => s.model)] as const) {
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
    for (const id of ["robot-arm", "drone", "rover", "lab", "factory", "outdoor", ...SHOWCASE.map((s) => s.model)] as const) {
      const file = fs.readFileSync(path.join(pub, modelUrl(id)))
      const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
      // Without vertex colours the wear shader would paint the whole model black.
      for (const mesh of json.meshes) for (const p of mesh.primitives) expect(p.attributes, id).toHaveProperty("COLOR_0")
    }
  })

  it("has a still image for every scene, for browsers without 3D", () => {
    const names = ["hero", "hero-mobile", "sequence", "lab", "simulator", "finale", "lift-left", "lift-right", ...MISSIONS.map((m) => `mission-${m.id}`), ...SHOWCASE.flatMap((s) => [`product-${s.id}`, `thumb-${s.id}`])]
    for (const name of names) expect(fs.existsSync(path.join(pub, posterUrl(name))), name).toBe(true)
  })
})
