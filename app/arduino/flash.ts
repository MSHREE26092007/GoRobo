export type Progress = (text: string) => void
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function readHex(text: string) {
  const image = new Uint8Array(32256).fill(255)
  let length = 0,
    end = false,
    base = 0
  for (const line of text.trim().split(/\r?\n/)) {
    if (end || !/^:(?:[0-9a-f]{2}){5,}$/i.test(line)) throw Error("Invalid Intel HEX record")
    const bytes = line
      .slice(1)
      .match(/../g)!
      .map((v) => parseInt(v, 16))
    const [count, high, low, kind] = bytes
    const offset = (high << 8) | low
    if (bytes.length !== count + 5 || bytes.reduce((a, b) => a + b, 0) % 256)
      throw Error("HEX checksum error")
    if (kind === 1 && !count && !offset) end = true
    else if ((kind === 2 || kind === 4) && count === 2 && !offset)
      base = (bytes[4] * 256 + bytes[5]) * (kind === 2 ? 16 : 65536)
    else if (kind === 0 && base + offset + count <= image.length) {
      image.set(bytes.slice(4, -1), base + offset)
      length = Math.max(length, base + offset + count)
    } else throw Error("Unsupported or oversized Uno firmware")
  }
  if (!end || !length) throw Error("Incomplete Uno firmware")
  return image.slice(0, Math.ceil(length / 128) * 128)
}

type Command = (bytes: number[], count?: number, timeout?: number) => Promise<number[]>
class NoAnswer extends Error {}
/** Uno and newer Nano first, then the older Nano. */
const SPEEDS = [115200, 57600]
const OLD_NANO_LIMIT = 30720

/** Restarts the board, and does `work` with its start-up program at the first speed that gets an answer. */
async function withBootloader(port: SerialPort, work: (command: Command, speed: number) => Promise<void>) {
  for (const speed of SPEEDS) {
    try {
      await session(port, speed, (command) => work(command, speed))
      return speed
    } catch (e) {
      if (!(e instanceof NoAnswer)) throw e
    }
  }
  throw Error("The board did not answer as an Uno or Nano. Check the USB cable (some only charge), the port, and that no other program uses it.")
}

// Optiboot STK500v1 uses word addresses and 128-byte flash pages.
async function session(port: SerialPort, speed: number, work: (command: Command) => Promise<void>) {
  await port.open({ baudRate: speed })
  const reader = port.readable!.getReader()
  const writer = port.writable!.getWriter()
  const buffer: number[] = []
  let failure = ""
  const pump = (async () => {
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        for (const byte of value) if (buffer.length < 4096) buffer.push(byte)
      }
    } catch {
      failure = "USB disconnected"
    }
  })()
  const command: Command = async (bytes, count = 0, timeout = 1400) => {
    await writer.write(new Uint8Array([...bytes, 0x20]))
    const deadline = performance.now() + timeout
    while (buffer.length < count + 2) {
      if (failure || performance.now() > deadline)
        throw Error(failure || "The board stopped answering. Check the USB cable, then upload again.")
      await sleep(4)
    }
    const response = buffer.splice(0, count + 2)
    if (response.shift() !== 0x14 || response.pop() !== 0x10)
      throw Error("Unexpected Uno bootloader response")
    return response
  }
  try {
    await port.setSignals({ dataTerminalReady: false, requestToSend: false })
    await sleep(80)
    await port.setSignals({ dataTerminalReady: true, requestToSend: true })
    await sleep(100)
    for (let n = 0; n < 6; n++) {
      buffer.length = 0
      try {
        await command([0x30], 0, 110)
        break
      } catch (e) {
        if (failure) throw e
        if (n === 5) throw new NoAnswer()
      }
    }
    await command([0x50])
    const signature = await command([0x75], 3)
    if (signature.join() !== "30,149,15")
      throw Error("This board has a different chip than an Uno or Nano (ATmega328P). Nothing was written to it.")
    await work(command)
    await command([0x51])
  } finally {
    await reader.cancel().catch(() => {})
    await pump
    reader.releaseLock()
    writer.releaseLock()
    await port.close()
  }
}

/** Asks a board whether it is an Uno or Nano. This restarts the board, but writes nothing. Returns its upload speed. */
export const identify = (port: SerialPort) => withBootloader(port, async () => {})

export async function flashUno(port: SerialPort, hex: string, report: Progress) {
  const data = readHex(hex)
  report("Connecting to the board…")
  await withBootloader(port, async (command, speed) => {
    if (speed === 57600 && data.length > OLD_NANO_LIMIT)
      throw Error("This sketch is too large for this Nano. Its limit is 30,720 bytes. Nothing was written.")
    for (const verify of [false, true]) {
      for (let i = 0; i < data.length; i += 128) {
        report((verify ? "Verifying " : "Writing ") + Math.floor((100 * i) / data.length) + "%")
        await command([0x55, (i >> 1) & 255, i >> 9])
        const page = data.subarray(i, i + 128)
        if (!verify) await command([0x64, 0, 128, 0x46, ...page])
        else {
          const actual = await command([0x74, 0, 128, 0x46], 128)
          if (!page.every((v, j) => v === actual[j])) throw Error("Verification failed at byte " + i)
        }
      }
    }
  })
}

// Arduino-ESP32 default 4 MB merged image. Skip padding and the NVS region.
export function espSegments(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const invalid = () => {
    throw Error("Use a classic ESP32 Dev Module 4 MB merged.bin with the default partition layout.")
  }
  if (bytes.length < 0x10100 || bytes.length > 0x400000) invalid()
  function image(start: number, limit: number) {
    const count = bytes[start + 1]
    if (bytes[start] !== 0xe9 || !count || count > 16 || view.getUint16(start + 12, true) !== 0) invalid()
    let pos = start + 24,
      checksum = 0xef
    for (let i = 0; i < count; i++) {
      if (pos + 8 > bytes.length) invalid()
      const len = view.getUint32(pos + 4, true)
      pos += 8
      if (pos + len > Math.min(bytes.length, limit)) invalid()
      for (const b of bytes.subarray(pos, pos + len)) checksum ^= b
      pos += len
    }
    pos = Math.ceil((pos + 1) / 16) * 16
    if (bytes[pos - 1] !== checksum) invalid()
    if (bytes[start + 23] === 1) pos += 32
    if (pos > Math.min(limit, bytes.length)) invalid()
    return { address: start, data: bytes.slice(start, pos) }
  }
  let app = false,
    ota = false
  for (let p = 0x8000; p < 0x8c00 && view.getUint16(p, true) === 0x50aa; p += 32) {
    const offset = view.getUint32(p + 4, true),
      size = view.getUint32(p + 8, true)
    if (bytes[p + 2] === 0 && bytes[p + 3] === 16 && offset === 0x10000 && size === 0x140000) app = true
    if (bytes[p + 2] === 1 && bytes[p + 3] === 0 && offset === 0xe000 && size === 8192) ota = true
  }
  if (!app || !ota || bytes[0x1003] >> 4 !== 2) invalid()
  return [
    image(0x1000, 0x8000),
    { address: 0x8000, data: bytes.slice(0x8000, 0x9000) },
    { address: 0xe000, data: bytes.slice(0xe000, 0x10000) },
    image(0x10000, 0x150000),
  ]
}

export async function flashEsp(port: SerialPort, bytes: Uint8Array, report: Progress) {
  const fileArray = espSegments(bytes)
  const { ESPLoader, Transport } = await import("esptool-js")
  const { md5 } = await import("js-md5")
  const transport = new Transport(port)
  const loader = new ESPLoader({ transport, baudrate: 115200, romBaudrate: 115200 })
  try {
    report("Connecting… Hold BOOT if needed, then release when writing starts.")
    await loader.main()
    if (
      loader.chip.CHIP_NAME !== "ESP32" ||
      loader.secureDownloadMode ||
      (await loader.detectFlashSize()) !== "4MB"
    )
      throw Error("Expected a classic ESP32 with 4 MB flash. No firmware written.")
    await loader.writeFlash({
      fileArray,
      flashSize: "keep",
      flashMode: "keep",
      flashFreq: "keep",
      eraseAll: false,
      compress: true,
      calculateMD5Hash: (data) => md5(data),
      reportProgress: (index, written, total) =>
        report("Writing part " + (index + 1) + " / 4 · " + Math.round((written * 100) / total) + "%"),
    })
    await loader.after("hard_reset")
  } finally {
    if (port.readable || port.writable) await transport.disconnect()
  }
}
