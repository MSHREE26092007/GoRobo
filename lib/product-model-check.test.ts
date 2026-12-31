import fs from "fs"
import path from "path"
import { describe, expect, it } from "vitest"
import { SHOWCASE } from "./homepage-experience"
import { modelProblems } from "./product-model-check"

/** A small, valid model with one textured triangle, changed as each test needs. */
function glb(change: (gltf: Record<string, unknown>) => void = () => {}, padding = 0) {
  const gltf: Record<string, unknown> = {
    asset: { version: "2.0" },
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    accessors: [{ count: 3 }, { count: 3 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [{ source: 0 }],
    images: [{ bufferView: 0, mimeType: "image/jpeg" }],
    buffers: [{ byteLength: 4 }],
  }
  change(gltf)
  let text = JSON.stringify(gltf)
  text += " ".repeat((4 - (text.length % 4)) % 4)
  const json = Buffer.from(text)
  const bytes = Buffer.alloc(20 + json.length + padding)
  bytes.write("glTF", 0)
  bytes.writeUInt32LE(2, 4)
  bytes.writeUInt32LE(bytes.length, 8)
  bytes.writeUInt32LE(json.length, 12)
  bytes.write("JSON", 16)
  json.copy(bytes, 20)
  return bytes
}

describe("checking a product's 3D model", () => {
  it("accepts a plain model with its pictures inside", () => {
    expect(modelProblems(glb())).toEqual([])
  })

  it("accepts the extras the browser can read by itself", () => {
    expect(modelProblems(glb((g) => { g.extensionsRequired = ["KHR_mesh_quantization", "KHR_texture_transform", "EXT_texture_webp", "KHR_materials_clearcoat"] }))).toEqual([])
  })

  it.each(["KHR_draco_mesh_compression", "EXT_meshopt_compression", "KHR_texture_basisu"])("refuses %s, which the site's security rules block", (name) => {
    expect(modelProblems(glb((g) => { g.extensionsRequired = [name] })).join()).toContain(name)
    expect(modelProblems(glb((g) => { g.extensionsUsed = [name] })).join()).toContain(name)
  })

  it("refuses a file that is not a GLB", () => {
    expect(modelProblems(Buffer.from("<html>not found</html>"))).toHaveLength(1)
    expect(modelProblems(Buffer.alloc(0))).toHaveLength(1)
    expect(modelProblems(glb().subarray(0, 60))).toHaveLength(1)
  })

  it("refuses parts kept in other files", () => {
    expect(modelProblems(glb((g) => { g.images = [{ uri: "wood.jpg" }] })).join()).toContain("wood.jpg")
    expect(modelProblems(glb((g) => { g.buffers = [{ uri: "part.bin", byteLength: 4 }] })).join()).toContain("part.bin")
    expect(modelProblems(glb((g) => { g.buffers = [{ uri: "data:application/octet-stream;base64,AAAA", byteLength: 3 }] }))).toHaveLength(1)
  })

  it("refuses a model without materials, which would show as plain grey", () => {
    expect(modelProblems(glb((g) => { delete g.materials })).join()).toContain("materials")
  })

  it("refuses a model too heavy for a phone", () => {
    expect(modelProblems(glb((g) => { g.accessors = [{ count: 3 }, { count: 900_000 }] })).join()).toContain("300,000 triangles")
    expect(modelProblems(glb(undefined, 4 * 1024 * 1024)).join()).toContain("MB")
  })

  it("counts a mesh once for every place it is used", () => {
    const wheels = glb((g) => {
      g.accessors = [{ count: 3 }, { count: 240_000 }]
      g.nodes = [{ mesh: 0 }, { mesh: 0 }, { mesh: 0 }, { mesh: 0 }]
    })
    expect(modelProblems(wheels).join()).toContain("320,000 triangles")
  })
})

describe("the models in public/models/products", () => {
  const folder = path.join(process.cwd(), "public/models/products")
  const files = fs.existsSync(folder) ? fs.readdirSync(folder) : []
  const known = SHOWCASE.map((s) => s.modelFile)

  it("has one file name for each product", () => {
    expect(new Set(known).size).toBe(SHOWCASE.length)
  })

  it("holds only files named as the viewer looks for them, all fit for the site", () => {
    for (const file of files) {
      expect(file).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*\.glb$/)
      expect(modelProblems(fs.readFileSync(path.join(folder, file))), file).toEqual([])
    }
  })
})
