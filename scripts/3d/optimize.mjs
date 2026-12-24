// Shrinks Blender's GLB output without needing a decoder in the browser.
//
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
//   node optimize.mjs IN_DIR OUT_DIR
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

const [, , src, out] = process.argv
mkdirSync(out, { recursive: true })
const io = new NodeIO().registerExtensions([KHRMeshQuantization])
let total = 0
for (const file of readdirSync(src).filter((f) => f.endsWith(".glb"))) {
  const doc = await io.read(join(src, file))
  for (const mesh of doc.getRoot().listMeshes()) mesh.setName("")
  compactColors(doc)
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
