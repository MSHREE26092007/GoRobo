/** Checks that a product's 3D model will load and run well on the site. See docs/product-models.md. */

const MAX_BYTES = 4 * 1024 * 1024
const MAX_TRIANGLES = 150_000

/** These need WebAssembly, which the site's Content-Security-Policy blocks. */
const BLOCKED = ["KHR_draco_mesh_compression", "EXT_meshopt_compression", "KHR_meshopt_compression", "KHR_texture_basisu"]

type Gltf = {
  extensionsRequired?: string[]
  extensionsUsed?: string[]
  images?: { uri?: string }[]
  buffers?: { uri?: string }[]
  materials?: unknown[]
  nodes?: { mesh?: number }[]
  meshes?: { primitives: { attributes: { POSITION: number }; indices?: number }[] }[]
  accessors?: { count: number }[]
}

function readGltf(bytes: Uint8Array): Gltf | null {
  if (bytes.length < 20) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const isGlb = view.getUint32(0, true) === 0x46546c67 && view.getUint32(4, true) === 2
  if (!isGlb || view.getUint32(8, true) !== bytes.length) return null
  try {
    return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true))))
  } catch {
    return null
  }
}

/** What stops this file from being used, in plain words. Empty when it is fine. */
export function modelProblems(bytes: Uint8Array): string[] {
  const gltf = readGltf(bytes)
  if (!gltf) return ["This is not a complete GLB (glTF 2.0) file."]
  const problems: string[] = []

  const extensions = new Set([...(gltf.extensionsRequired ?? []), ...(gltf.extensionsUsed ?? [])])
  for (const name of BLOCKED) if (extensions.has(name)) problems.push(`Export it without ${name}: the site's security rules block it.`)

  // Pictures may be written into the text as data: links, but shapes read that way are blocked.
  const loose = [...(gltf.images ?? []).filter((i) => !i.uri?.startsWith("data:")), ...(gltf.buffers ?? [])]
  for (const { uri } of loose) if (uri) problems.push(`Export it as one file: ${uri.slice(0, 40)} is kept outside its main part.`)

  if (!gltf.materials?.length) problems.push("It has no materials, so it would show as plain grey.")

  const uses = new Map<number, number>()
  for (const { mesh } of gltf.nodes ?? []) if (mesh !== undefined) uses.set(mesh, (uses.get(mesh) ?? 0) + 1)
  let corners = 0
  gltf.meshes?.forEach((mesh, i) => {
    for (const p of mesh.primitives) corners += (gltf.accessors?.[p.indices ?? p.attributes.POSITION]?.count ?? 0) * (uses.get(i) ?? 1)
  })
  const triangles = Math.round(corners / 3)
  if (triangles > MAX_TRIANGLES) problems.push(`It has ${triangles.toLocaleString("en-US")} triangles. The limit is ${MAX_TRIANGLES.toLocaleString("en-US")}.`)

  if (bytes.length > MAX_BYTES) problems.push(`It is ${(bytes.length / 1024 / 1024).toFixed(1)} MB. The limit is ${MAX_BYTES / 1024 / 1024} MB.`)
  return problems
}
