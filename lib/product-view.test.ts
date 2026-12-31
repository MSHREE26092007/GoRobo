import { existsSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { modelUrl } from "./homepage-experience"
import { EXAMPLE_MODELS, findParts, productModel, specsOf } from "./product-view"
import { products } from "./products"

const part = (name: string, more = {}) => ({ id: "GRB-0001", name, category: "Motors", description: "", price: 10, image: "/images/parts/motor.svg", inStock: true, ...more })

describe("the 3D model of a product", () => {
  it("is the file named after the product", () => {
    expect(productModel({ name: "N20 Gear Motor (300 RPM)" }, ["n20-gear-motor-300-rpm.glb"])).toEqual({ file: "/models/products/n20-gear-motor-300-rpm.glb", example: false })
    expect(productModel({ name: "N20 Gear Motor" }, ["n20-gear-motor-300-rpm.glb"])).toBeNull()
  })
  it("is an example model for parts that all look the same, and a real file comes first", () => {
    const [name, id] = Object.entries(EXAMPLE_MODELS)[0]
    expect(productModel({ name }, [])).toEqual({ id, example: true })
    expect(productModel({ name: ` ${name.toUpperCase()} ` }, [])).toEqual({ id, example: true })
    expect(productModel({ name: `Case for ${name}` }, [])).toBeNull()
    expect(productModel({ name: "constructor" }, [])).toBeNull()
  })
  it.each([
    ["/models/products/pump.glb", true],
    ["https://abc.supabase.co/storage/v1/object/public/product-models/pump.gltf?v=2", true],
    ["https://other-site.com/pump.glb", false],
    ["https://supabase.co.other-site.com/pump.glb", false],
    ["//other-site.com/pump.glb", false],
    ["javascript:alert(1)//.glb", false],
    ["/images/pump.png", false],
    ["", false],
  ])("model_3d_url %s: %s", (model_3d_url, used) => {
    expect(productModel({ name: "Pump", model_3d_url }, [])).toEqual(used ? { file: model_3d_url, example: false } : null)
  })
  it("only has example models that exist, for products the shop has", () => {
    for (const [name, id] of Object.entries(EXAMPLE_MODELS)) {
      expect(existsSync(join(__dirname, "../public", modelUrl(id))), id).toBe(true)
      expect(products.some((p) => p.name === name), name).toBe(true)
    }
  })
})

describe("the figures shown beside a part", () => {
  it.each([
    ["N20 Gear Motor 12V 300RPM", ["12V", "300RPM"]],
    ["Pro-Range 11.1V 2200 mAh 25C LiPo", ["11.1V", "2200 mAh"]],
    ["LILYGO T7 S3 8MB PSRAM 16MB Flash 2.4GHz", ["8MB", "16MB", "2.4GHz"]],
    ["Waveshare 1.47inch Display, 172×320", ["1.47inch", "172×320"]],
    ["Motor 5V 5V", ["5V"]],
    ["L298N Motor Driver", []],
  ])("%s", (name, figures) => {
    expect(specsOf(name)).toEqual(figures)
  })
  it("never shows more than four, and only what the name says", () => {
    const name = "Kit 5V 2A 10W 30mm 40mm 50mm"
    expect(specsOf(name)).toHaveLength(4)
    for (const s of specsOf(name)) expect(name).toContain(s)
  })
})

describe("finding a part in the 3D explorer", () => {
  const model = part(Object.keys(EXAMPLE_MODELS)[0], { id: "A" })
  const photo = part("Servo tester", { id: "B", image: "/images/products/servo.png" })
  const drawing = part("Servo horn", { id: "C", category: "Brackets" })
  const all = [drawing, photo, model]

  it("shows parts with a model first, then photos, then drawings", () => {
    expect(findParts(all, {}).map((p) => p.id)).toEqual(["A", "B", "C"])
  })
  it("needs every word, in any order, and can stay inside a category", () => {
    expect(findParts(all, { search: "horn SERVO" }).map((p) => p.id)).toEqual(["C"])
    expect(findParts(all, { search: "servo", category: "Motors" }).map((p) => p.id)).toEqual(["B"])
    expect(findParts(all, { search: "nothing like this" })).toEqual([])
  })
  it("can leave out drawings, also of a part with a model", () => {
    expect(findParts(all, { show: "photos" }).map((p) => p.id)).toEqual(["B"])
    expect(findParts(all, { show: "models" }).map((p) => p.id)).toEqual(["A"])
  })
})
