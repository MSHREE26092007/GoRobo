// One worker per build. Only the pinned compiler archive is fetched over the network.
const archive = "https://registry.npmjs.org/@horang-corp/avr-gcc-wasm/-/avr-gcc-wasm-0.2.0.tgz"
const integrity = "N7evT4c8E/9sIKVk0VbC8V+i9UTubHgY5Frxh6LB+OR8BytXmU1cE20poIY0ndj7FwqUPzy1SQfBOAWUDNyU4A=="
const decoder = new TextDecoder()

async function loadCompiler() {
  const response = await fetch(archive, { credentials: "omit", referrerPolicy: "no-referrer" })
  if (!response.ok) throw new Error("Compiler download failed. Check your connection and retry.")
  const bytes = await response.arrayBuffer()
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-512", bytes))
  if (btoa(String.fromCharCode(...digest)) !== integrity) throw new Error("Compiler integrity check failed.")

  // This verified npm archive uses plain tar records with paths shorter than 100 bytes.
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))
  const tar = new Uint8Array(await new Response(stream).arrayBuffer())
  const files = new Map()
  for (let i = 0; tar[i];) {
    const name = decoder.decode(tar.subarray(i, i + 100)).split("\0")[0]
    const size = parseInt(decoder.decode(tar.subarray(i + 124, i + 136)), 8)
    i += 512
    files.set("/" + name.slice("package/".length), tar.subarray(i, i + size))
    i += Math.ceil(size / 512) * 512
  }

  // Resolve the package's relative ES imports from memory and serve its virtual files locally.
  const base = self.location.origin
  self.fetch = async url => {
    const path = new URL(url, base).pathname
    const data = files.get(path)
    if (!data) throw new Error("Missing compiler file " + path)
    return new Response(data, { headers: { "Content-Type": path.endsWith(".wasm") ? "application/wasm" : "application/octet-stream" } })
  }
  function moduleUrl(path) {
    const code = decoder.decode(files.get(path))
      .replaceAll("import.meta.url", JSON.stringify(base + path))
      .replace(/from "(\.\/tools\/[^"]+\.mjs)"/g, (_, name) => 'from "' + moduleUrl(name.slice(1)) + '"')
    return URL.createObjectURL(new Blob([code], { type: "text/javascript" }))
  }
  return import(moduleUrl("/firmware-builder.js"))
}

self.onmessage = async ({ data }) => {
  try {
    const { buildFirmware } = await loadCompiler()
    self.postMessage({ progress: "Compiling and linking for Arduino Uno R3…" })
    const source = '#include <Arduino.h>\n#line 1 "Sketch.ino"\n' + data + "\n"
    const { hex, flashBytes, fitsTarget, stderr } = await buildFirmware({ source, sensors: [] })
    if (!fitsTarget || !hex.startsWith(":")) throw new Error("No usable HEX file. Check the Uno flash limit of 32,256 bytes.")
    self.postMessage({ hex, flashBytes, log: stderr.join("\n") })
  } catch (error) {
    const message = String(error.message || error).replaceAll("/build/HorangFirmware.cpp", "Sketch.ino")
    const lines = message.split("\n")
    const compilerError = lines.some(line => line.includes("[cc1plus]") && line.includes("error:"))
    const diagnostics = lines.filter(line => compilerError ? line.includes("[cc1plus]") : line.includes("undefined reference"))
      .map(line => line.replace(/^.*undefined reference/, "undefined reference"))
    self.postMessage({ error: diagnostics.length ? diagnostics.join("\n") : message })
  }
}
