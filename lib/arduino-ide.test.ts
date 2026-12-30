import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { boardOf } from "@/app/arduino/boards"
import { flashUno, identify } from "@/app/arduino/flash"
import { includesLibrary, prepareSketch, serialSpeed } from "@/app/arduino/sketch"

const load = async (file: string) => readFileSync(`public/arduino-lib/${file}`, "utf8")
const lines = (text: string) => text.split("\n")

describe("a sketch that works in the desktop app", () => {
  it("may use a function that is written below loop()", async () => {
    const out = await prepareSketch("void setup() {}\nvoid loop() { blink(3); }\nvoid blink(int times) {}\n", load)
    expect(out.indexOf("void blink(int times);")).toBeGreaterThanOrEqual(0)
    expect(out.indexOf("void blink(int times);")).toBeLessThan(out.indexOf("void setup()"))
    // The compiler still counts lines as the person sees them.
    expect(lines(out)[lines(out).indexOf("void setup() {}") - 1]).toBe('#line 1 "Sketch.ino"')
  })

  it.each([
    ["it is written above its first use", "int twice(int x) { return x * 2; }\nvoid setup() { twice(2); }\nvoid loop() {}"],
    ["it is only named in a comment", "void setup() {} // calls later()\nvoid loop() {}\nvoid later() {}"],
    ["it is a template", "void setup() { biggest(1, 2); }\nvoid loop() {}\ntemplate <typename T>\nT biggest(T a, T b) { return a > b ? a : b; }"],
    ["it belongs to a class", "struct Led { void on(); };\nLed led;\nvoid setup() { led.on(); }\nvoid loop() {}\nvoid Led::on() {}"],
    ["it is already declared, after its own type", "void setup() {}\nstruct Item { int value; };\nvoid handle(Item item);\nvoid loop() { handle(Item{}); }\nvoid handle(Item item) {}"],
    ["it looks like one inside loop()", "void setup() {}\nvoid loop() { if (digitalRead(2)) { delay(1); } else if (digitalRead(3)) { delay(2); } }"],
  ])("is left as it is when %s", async (_, code) => {
    expect(await prepareSketch(code, load)).toBe(code)
  })

  it.each(["LiquidCrystal", "SoftwareSerial", "EEPROM", "Stepper"])("may include %s", async (name) => {
    const code = `#include <${name}.h>\nvoid setup() {}\nvoid loop() {}`
    const out = await prepareSketch(code, load)
    expect(out).not.toMatch(new RegExp(`#include [<"]${name}\\.h`))
    expect(out).toContain(`#line 1 "${name}.h"`)
    expect(out).toContain('#line 2 "Sketch.ino"\nvoid setup() {}')
  })

  it.each(["// #include <Stepper.h>", "/*\n#include <Stepper.h>\n*/", 'const char page[] = R"(\n#include <Stepper.h>\n)";'])("does not load a library from %j", async (line) => {
    const code = `${line}\nvoid setup() {}\nvoid loop() {}`
    expect(await prepareSketch(code, load)).toBe(code)
    expect(includesLibrary(code, "#include <Stepper.h>")).toBe(false)
  })

  it("may include the same library twice", async () => {
    const out = await prepareSketch('#include <Stepper.h>\n#include "Stepper.h"\nvoid setup() {}\nvoid loop() {}', load)
    expect(out).not.toMatch(/#include [<"]Stepper/)
    expect(out.split('#line 1 "Stepper.h"')).toHaveLength(2)
    expect(out).toContain('#line 2 "Sketch.ino"\n\nvoid setup() {}')
  })

  it("knows which libraries are included already", () => {
    expect(includesLibrary("#include <Stepper.h>\nvoid setup() {}", "#include <Stepper.h>")).toBe(true)
    expect(includesLibrary('  # include "Stepper.h" // motor', "#include <Stepper.h>")).toBe(true)
  })

  it("keeps a long text with code in it as it is", async () => {
    const page = 'const char page[] = R"x(\nvoid dummy() {}\n" // )x";\n'
    const out = await prepareSketch(page + "void setup() { later(); }\nvoid loop() {}\nvoid later() {}", load)
    expect(out.startsWith(page)).toBe(true)
    expect(out).toContain("void later();")
  })

  it("may use the extra Nano pins A6 and A7", async () => {
    expect(await prepareSketch("void setup() { analogRead(A7); }\nvoid loop() {}", load)).toContain("A6 = 20, A7 = 21")
    const own = "static const unsigned char A6 = 20, A7 = 21;\nvoid setup() { analogRead(A7); }\nvoid loop() {}"
    expect(await prepareSketch(own, load)).toBe(own)
    expect(await prepareSketch("const int A6 = 20;\nvoid setup() { analogRead(A7); }", load)).toContain("uint8_t A7 = 21;")
  })

  it("tells the Serial Monitor its speed", () => {
    expect(serialSpeed("void setup() { Serial.begin(115200); }")).toBe(115200)
    expect(serialSpeed("void setup() { Serial.begin(9600UL, SERIAL_8N1); }")).toBe(9600)
    expect(serialSpeed("void setup() { Serial.begin(speed); }")).toBeNull()
    expect(serialSpeed("void setup() { Serial.begin(115200 / 12); }")).toBeNull()
  })
})

describe("recognising a board by its USB numbers", () => {
  it.each([
    [0x2341, 0x0043, "Arduino Uno", "uno"], [0x2341, 0x0042, "Arduino Mega 2560", "other"], [0x2341, 0x8036, "Arduino Leonardo", "other"],
    [0x1a86, 0x7523, "CH340", "ask"], [0x10c4, 0xea60, "CP210x", "ask"], [0x303a, 0x1001, "ESP32", "esp"], [undefined, undefined, "serial", "ask"],
  ])("%s:%s is %s", (usbVendorId, usbProductId, name, kind) => {
    const board = boardOf({ usbVendorId, usbProductId })
    expect(board.name).toContain(name)
    expect(board.kind).toBe(kind)
  })
})

/** A board that is not there: it answers like the real start-up program (Optiboot, STK500v1) at one speed. */
function fakeBoard({ speed = 115200, signature = [0x1e, 0x95, 0x0f], broken = false } = {}) {
  const flash = new Uint8Array(32768).fill(255)
  const opened: number[] = []
  let reply!: ReadableStreamDefaultController<Uint8Array>, address = 0, input: number[] = [], baud = 0
  const answer = (...bytes: number[]) => reply.enqueue(new Uint8Array([0x14, ...bytes, 0x10]))
  const port = {
    readable: null as ReadableStream<Uint8Array> | null, writable: null as WritableStream<Uint8Array> | null,
    async open({ baudRate }: { baudRate: number }) {
      if (port.readable) throw Error("already open")
      opened.push((baud = baudRate)); input = []
      port.readable = new ReadableStream({ start: (c) => { reply = c } })
      port.writable = new WritableStream({ write(chunk) {
        if (baud !== speed) return
        input.push(...chunk)
        for (;;) {
          const size = { 0x30: 2, 0x50: 2, 0x51: 2, 0x75: 2, 0x55: 4, 0x74: 5, 0x64: 5 + (input[2] ?? 0) }[input[0]]
          if (!size || input.length < size) return
          const c = input.splice(0, size)
          if (c[0] === 0x75) answer(...signature)
          else if (c[0] === 0x55) { address = (c[1] | (c[2] << 8)) * 2; answer() }
          else if (c[0] === 0x64) { if (!broken) flash.set(c.slice(4, -1), address); answer() }
          else if (c[0] === 0x74) answer(...flash.slice(address, address + c[2]))
          else answer()
        }
      } })
    },
    async close() { port.readable = port.writable = null },
    async setSignals() {},
  }
  return { port: port as unknown as SerialPort, flash, opened, isOpen: () => !!port.readable }
}
function hexOf(size: number) {
  const out: string[] = []
  for (let at = 0; at < size; at += 16) {
    const row = [16, at >> 8, at & 255, 0, ...Array.from({ length: 16 }, (_, i) => (at + i * 7) & 255)]
    row.push(-row.reduce((a, b) => a + b, 0) & 255)
    out.push(":" + row.map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase())
  }
  return [...out, ":00000001FF"].join("\n")
}

describe("uploading", () => {
  it.each([["an Uno", 115200], ["a Nano with the old start-up program", 57600]])("writes and checks %s", async (_, speed) => {
    const board = fakeBoard({ speed })
    const said: string[] = []
    await flashUno(board.port, hexOf(512), (text) => said.push(text))
    expect(board.flash[16]).toBe(16)
    expect(board.flash[511]).toBe((496 + 105) & 255)
    expect(said.some((text) => text.startsWith("Verifying"))).toBe(true)
    expect(board.isOpen()).toBe(false)
  })

  it("names the board without writing to it", async () => {
    const nano = fakeBoard({ speed: 57600 })
    expect(await identify(nano.port)).toBe(57600)
    expect(nano.flash.every((b) => b === 255)).toBe(true)
    expect(nano.isOpen()).toBe(false)
  })

  it("stops before writing when the chip is a different one", async () => {
    const board = fakeBoard({ signature: [0x1e, 0x98, 0x01] })
    await expect(flashUno(board.port, hexOf(256), () => {})).rejects.toThrow("different chip")
    expect(board.flash.every((b) => b === 255)).toBe(true)
    expect(board.opened).toEqual([115200])
  })

  it("stops before writing when the sketch would overwrite an old Nano's start-up program", async () => {
    const nano = fakeBoard({ speed: 57600 })
    await expect(flashUno(nano.port, hexOf(31000 - (31000 % 16)), () => {})).rejects.toThrow("30,720")
    expect(nano.flash.every((b) => b === 255)).toBe(true)
  })

  it("says so when nothing answers, or when the board kept something else", async () => {
    const silent = fakeBoard({ speed: 9600 })
    await expect(flashUno(silent.port, hexOf(256), () => {})).rejects.toThrow("did not answer")
    expect(silent.opened).toEqual([115200, 57600])
    expect(silent.isOpen()).toBe(false)
    await expect(flashUno(fakeBoard({ broken: true }).port, hexOf(256), () => {})).rejects.toThrow("Verification failed")
  })
})
