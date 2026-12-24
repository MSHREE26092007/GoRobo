// Shrinks Blender's GLB output without needing a decoder in the browser.
//
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
//   node optimize.mjs IN_DIR OUT_DIR [LOOKS_JSON]
//
// The site's Content-Security-Policy blocks the WebAssembly that Draco and
// Meshopt need, so this uses KHR_mesh_quantization, which three.js reads natively.
import { readdirSync, mkdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { gzipSync } from "node:zlib"
import { readFileSync } from "node:fs"
import { NodeIO } from "@gltf-transform/core"
import { KHRMeshQuantization } from "@gltf-transform/extensions"
import { dedup, prune, quantize, weld } from "@gltf-transform/functions"

/** Baked occlusion and wear need 8 bits, not Blender's 16. */
function compactColors(doc) {
  const seen = new Set()
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const color = prim.getAttribute("COLOR_0")
    if (!color || seen.has(color)) continue
    seen.add(color)
    const n = color.getCount()
    const bytes = new Uint8Array(n * 4)
    const c = []
    for (let i = 0; i < n; i++) {
      color.getElement(i, c)
      // Two dozen shades of occlusion are plenty and let more vertices merge.
      bytes[i * 4] = Math.round(Math.round(c[0] * 24) / 24 * 255)
      bytes[i * 4 + 1] = Math.round(c[1] * 255)
      bytes[i * 4 + 3] = 255
    }
    color.setArray(bytes).setNormalized(true).setType("VEC4")
  }
}

/**
 * Joins the untextured pieces of each part into one, so a part is one draw call
 * instead of one per material. The blue vertex colour says which look a vertex
 * has: its place in components/3d/looks.json, which materials.ts reads back.
 */
function joinLooks(doc) {
  const looks = JSON.parse(readFileSync(looksFile, "utf8"))
  const buffer = doc.getRoot().listBuffers()[0]
  const solid = doc.createMaterial("solid")
  const make = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer)
  for (const mesh of doc.getRoot().listMeshes()) {
    const parts = mesh.listPrimitives().filter((p) => !p.getMaterial().getName().startsWith("tex_"))
    if (!parts.length) continue
    const at = (p, name) => p.getAttribute(name)
    const count = parts.reduce((n, p) => n + at(p, "POSITION").getCount(), 0)
    const position = new Float32Array(count * 3)
    const normal = new Float32Array(count * 3)
    const color = new Uint8Array(count * 4)
    const index = []
    let start = 0
    for (const p of parts) {
      const look = looks.indexOf(p.getMaterial().getName())
      if (look < 0) throw new Error(`"${p.getMaterial().getName()}" is missing from looks.json`)
      const v = []
      const n = at(p, "POSITION").getCount()
      for (let i = 0; i < n; i++) {
        position.set(at(p, "POSITION").getElement(i, v).slice(0, 3), (start + i) * 3)
        normal.set(at(p, "NORMAL").getElement(i, v).slice(0, 3), (start + i) * 3)
      }
      color.set(at(p, "COLOR_0").getArray(), start * 4)
      for (let i = 0; i < n; i++) color[(start + i) * 4 + 2] = look
      const order = p.getIndices()
      for (let i = 0; i < (order ? order.getCount() : n); i++) index.push(start + (order ? order.getScalar(i) : i))
      start += n
      mesh.removePrimitive(p)
    }
    mesh.addPrimitive(doc.createPrimitive().setMaterial(solid)
      .setAttribute("POSITION", make("VEC3", position)).setAttribute("NORMAL", make("VEC3", normal)).setAttribute("COLOR_0", make("VEC4", color, true))
      .setIndices(make("SCALAR", new Uint32Array(index))))
  }
}

const [, , src, out, looksFile = new URL("../../components/3d/looks.json", import.meta.url)] = process.argv
mkdirSync(out, { recursive: true })
const io = new NodeIO().registerExtensions([KHRMeshQuantization])
let total = 0
for (const file of readdirSync(src).filter((f) => f.endsWith(".glb"))) {
  const doc = await io.read(join(src, file))
  for (const mesh of doc.getRoot().listMeshes()) mesh.setName("")
  compactColors(doc)
  joinLooks(doc)
  await doc.transform(
    dedup(),
    weld(),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }),
    dedup(),
    prune({ keepAttributes: true, keepLeaves: true }),
  )
  await io.write(join(out, file), doc)
  const kb = (n) => Math.round(n / 1024)
  const bytes = statSync(join(out, file)).size
  total += bytes
  console.log(`${file}: ${kb(statSync(join(src, file)).size)} -> ${kb(bytes)} KB (${kb(gzipSync(readFileSync(join(out, file))).length)} KB gzip)`)
}
console.log("total", Math.round(total / 1024), "KB")
