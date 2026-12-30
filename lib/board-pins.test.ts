import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { BOARDS, boardOf, type BoardId, type Wire } from "@/lib/board-pins"
import {
  analyzeProjectBuild,
  buildProjectFromPreset,
  classifyControllerIdentity,
  generateArduinoFirmware,
  generatePinoutConnections,
  inferComponentSpec,
  pinLabel,
  SIMULATOR_PRESETS,
  swapPart,
  type SimulationMode,
} from "@/lib/project-simulator"
import { products, type Product } from "@/lib/products"

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i))
const named = (prefix: string, from: number, to: number) => range(from, to).map((n) => prefix + n)

/**
 * What the makers' own files say: the variant headers of the Arduino cores (AVR, esp32, esp8266, STM32),
 * camera_pins.h, and Espressif's board guides. `free` leaves out pins that the board itself needs:
 * flash, PSRAM, camera, USB, the serial port, and pins that stop it from starting.
 */
const FACTS: Record<BoardId, { free: string[]; pwm: string[]; analog: string[]; spi: string[]; i2c: string[] }> = {
  uno: { free: [...range(2, 13), ...named("A", 0, 5)], pwm: ["3", "5", "6", "9", "10", "11"], analog: named("A", 0, 5), spi: ["13", "11", "12"], i2c: ["A4", "A5"] },
  mega: { free: [...range(2, 13), ...range(20, 53), ...named("A", 0, 15)], pwm: range(2, 13), analog: named("A", 0, 15), spi: ["52", "51", "50"], i2c: ["20", "21"] },
  esp32: {
    free: ["4", "5", "12", "13", "14", "15", "18", "19", "21", "22", "23", "25", "26", "27", "32", "33", "34", "35"],
    pwm: ["4", "5", "12", "13", "14", "15", "18", "19", "21", "22", "23", "25", "26", "27", "32", "33"],
    analog: ["32", "33", "34", "35"],
    spi: ["18", "23", "19"],
    i2c: ["21", "22"],
  },
  // 33 to 37 serve the memory of the R8 modules, 47 and 48 run at 1.8 V on the R16V ones, 38 and 48 light the LED.
  "esp32-s3": { free: [...range(1, 2), ...range(4, 18), "21", ...range(39, 42)], pwm: [...range(1, 18), "21", ...range(39, 42)], analog: range(1, 10), spi: ["12", "11", "13"], i2c: ["8", "9"] },
  // 2 and 9 must be high at the start, which the pull-ups of an I2C bus see to on 9. 18 to 21 are USB and serial.
  "esp32-c3": { free: ["0", "1", "3", "4", "5", "6", "7", "8", "9", "10"], pwm: ["0", "1", "3", "4", "5", "6", "7", "10"], analog: range(0, 4), spi: ["4", "6", "5"], i2c: ["8", "9"] },
  // All that camera, PSRAM, flash light and serial port leave over. None of it reads analog while Wi-Fi is on.
  "esp32-cam": { free: ["2", "12", "13", "14", "15"], pwm: ["2", "12", "13", "14", "15"], analog: [], spi: [], i2c: ["26", "27"] },
  esp8266: { free: [...named("D", 0, 8), "A0"], pwm: named("D", 1, 8), analog: ["A0"], spi: ["D5", "D7", "D6"], i2c: ["D2", "D1"] },
  "blue-pill": {
    free: [...named("PA", 0, 8), "PB0", "PB1", ...named("PB", 5, 10), ...named("PB", 12, 15)],
    // The servo library takes timer 2, so its pins PA0 to PA3 are left out.
    pwm: ["PA6", "PA7", "PA8", "PB0", "PB1", ...named("PB", 6, 9)],
    analog: [...named("PA", 0, 7), "PB0", "PB1"],
    spi: ["PA5", "PA7", "PA6"],
    i2c: ["PB7", "PB6"],
  },
  "black-pill-f401": {} as never,
  "black-pill-f411": {} as never,
}
FACTS["black-pill-f401"] = FACTS["black-pill-f411"] = FACTS["blue-pill"]

const IDS = Object.keys(BOARDS) as BoardId[]
/** The ready-made kits: what the program uses, and the display. */
const KIT: Record<Exclude<SimulationMode, "custom" | "safety">, Wire[]> = {
  rover: ["trig", "echo", "servo", "ena", "in1", "in2", "enb", "in3", "in4"],
  radar: ["trig", "echo", "servo", "buzzer", "sda", "scl"],
  garden: ["soil", "dht", "relay", "sda", "scl"],
  lock: ["ss", "sck", "mosi", "miso", "rst", "relay", "buzzer"],
  drone: ["m1", "m2", "m3", "m4"],
}
const ONE_OF_EACH: Record<BoardId, string> = {
  uno: "Arduino Uno R3 ATmega328p Compaitable DIP Version",
  mega: "Arduino Mega CH340",
  esp32: "ESP32 WROOM DEVIKIT V1 30 Pins",
  "esp32-s3": "ESP32 S3 Devkit (ESP32 S3 WROOM 1 N16R8 | 16MB Flash + 8MB PSRAM)",
  "esp32-c3": "ESP32 C3- Super Mini",
  "esp32-cam": "ESP32-CAM WiFi + Bluetooth Module with OV2640 2MP Camera for Face Recognition",
  esp8266: "ESP8266 NodeMCU CP2102 Board",
  "blue-pill": "STM32F103C8T6 blue pill",
  "black-pill-f401": "STM32F401CCU6 Minimum System Board Microcomputer STM32 ARM Core Board",
  "black-pill-f411": "STM32F411CEU6 Minimum System Board Microcomputer STM32 ARM Core Board",
}

const catalogue: Product[] = []
const walk = (v: unknown) => {
  if (Array.isArray(v)) v.forEach(walk)
  else if (v && typeof v === "object") {
    const p = v as Product
    if (typeof p.name === "string" && typeof p.price === "number") catalogue.push({ ...p, category: p.category ?? "", description: p.description ?? "" })
    else Object.values(v).forEach(walk)
  }
}
for (const f of readdirSync("public/data/catalog").filter((f) => f.startsWith("index"))) walk(JSON.parse(readFileSync(`public/data/catalog/${f}`, "utf8")))
const board = (name: string): Product =>
  [...catalogue, ...products].find((p) => p.name === name) ?? { id: name, name, category: "IoT Development Boards", price: 1, image: "", inStock: true, description: "" } as unknown as Product
const kindOf = (name: string) => {
  const b = boardOf(board(name).name, classifyControllerIdentity(board(name)))
  return b.kind === "known" ? b.id : b.kind
}
const preset = (mode: SimulationMode) => SIMULATOR_PRESETS.find((p) => p.simMode === mode)!
const kitOn = (mode: SimulationMode, name: string) =>
  buildProjectFromPreset(preset(mode), products).map((c) => (c.role === "brain" ? swapPart(c, board(name), mode) : c))
const signals = (mode: SimulationMode, name: string) => generatePinoutConnections(mode, kitOn(mode, name)).filter((r) => r.bus !== "POWER")
const program = (mode: SimulationMode, name: string) => generateArduinoFirmware("Test", mode, kitOn(mode, name))
const issues = (mode: SimulationMode, name: string) => analyzeProjectBuild(kitOn(mode, name), mode).diagnostics.map((d) => d.id)

describe("the pins of each board", () => {
  it.each(IDS)("%s: exist, are free, and can do what the wire asks", (id) => {
    const { free, pwm, analog, spi, i2c } = FACTS[id]
    const pins = BOARDS[id].pins
    for (const [wire, pin] of Object.entries(pins)) expect(free, `${id} ${wire}`).toContain(pin)
    for (const wire of ["ena", "enb"] as const) if (pins[wire]) expect(pwm, `${id} ${wire}`).toContain(pins[wire])
    for (const wire of ["soil", "gas"] as const) if (pins[wire]) expect(analog, `${id} ${wire}`).toContain(pins[wire])
    if (pins.ss) expect([pins.sck, pins.mosi, pins.miso]).toEqual(spi)
    expect(!BOARDS[id].ownBus).toBe(pins.sda === i2c[0] && pins.scl === i2c[1])
  })

  it.each(IDS)("%s: are never given twice within one kit", (id) => {
    for (const [mode, wires] of Object.entries(KIT)) {
      const used = wires.map((w) => BOARDS[id].pins[w]).filter(Boolean)
      expect(new Set(used).size, `${id} ${mode}`).toBe(used.length)
    }
  })

  it("leave the relay off while an ESP8266 starts, so that the lock stays shut", () => {
    // Only D1 and D2 stay low from power-on.
    expect(["D1", "D2"]).toContain(BOARDS.esp8266.pins.relay)
  })

  it("keep the reader off the ESP8266 pin that must be low at the start", () => {
    expect([BOARDS.esp8266.pins.ss, BOARDS.esp8266.pins.rst]).not.toContain("D8")
  })
})

describe("the board", () => {
  it.each(IDS)("%s is known by its name in the shop", (id) => {
    expect(board(ONE_OF_EACH[id]).id).not.toBe(ONE_OF_EACH[id])
    expect(kindOf(ONE_OF_EACH[id])).toBe(id)
  })

  it.each([
    ["Arduino Nano R3 CH340 Soldered", "uno"],
    ["Arduino Uno SMD R3 Compaitable", "uno"],
    ["ESP32 WROOM Nodemcu 38 Pin", "esp32"],
    ["Espressif ESP32-DevKitC-32E Development board", "esp32"],
    ["NodeMCU ESP-32S ESP-32E WiFi Development Board Serial WiFi Bluetooth Module", "esp32"],
    ["Espressif ESP32-S3-DevKitC-1-N32R16V Development Board", "esp32-s3"],
    ["Espressif  ESP32-C3-DevKitC-02 Development board", "esp32-c3"],
    ["Espressif ESP32-C3-DevKitM-1-N4X Development Board", "esp32-c3"],
    ["D1 Mini V2 NodeMcu 4M Bytes Lua WIFI Internet Of Things Development Board Based ESP8266", "esp8266"],
    ["NodeMCU ESP8266 V3 Lua WiFi Development Board (CH340) – Ideal for IoT Projects", "esp8266"],
  ])("%s has the pins of the %s", (name, id) => {
    expect(kindOf(name)).toBe(id)
  })

  it.each([
    // Other chips, other shapes, bare modules, and boards that already use their pins themselves.
    "Adafruit ESP32-C6 Feather - STEMMA QT Adafruit ESP32-C6 Feather - STEMMA QT ",
    "ESP32-H2 SuperMini Development Board MCU Programming Learning Controller Core Board",
    "ESP32 UNO D1 R3 R32 WIFI Bluetooth USB-B CH340 Development Board",
    "ESP32-WROOM-32 4M 32Mbit Flash WiFi Bluetooth Module",
    "Black ESP32 Breakout Board for 38PIN ESP32 Development Board",
    "M5Stack CoreS3 ESP32S3 loT Development Kit",
    "ESP-01 ESP8266 Serial WIFI Wireless Transceiver Module",
    "ESP8266/ ESP-12F Module/ Serial WIFI Witty Cloud Development Board + MINI nodeMCU",
    "DFRobot FireBeetle 2 Board ESP32-S3 (N16R8) AIoT Microcontroller with Camera (Wi-Fi & Bluetooth on Board)",
    "ESP32-CAM Type-c Download Module With Pin Header",
    "STM32F103CBT6 Maple Mini",
    // Half the memory, so another choice in the Arduino IDE.
    "STM32F103C6T6 Core Board with Soldering",
    "STM32F407 Discovery Kit",
    "DFRobot Beetle BLE - The Smallest Board Based on Arduino Uno with Bluetooth 4.0",
    "SeeedStudio XIAO RP2350 - Raspberry Pi RP2350",
  ])("%s is not given the pins of another board", (name) => {
    expect(kindOf(name)).toBe("unknown")
  })

  it("is a computer when it is a Jetson or a Raspberry Pi", () => {
    expect(kindOf("Waveshare Jetson Nano Development Board, Alternative Solution Of B01 Kit")).toBe("computer")
    expect(kindOf("Hiwonder PuppyPi Pro Ultimate Kit/  With Raspberry Pi 4B 4GB")).toBe("computer")
    // "Adapter" in its name hides that it is a controller.
    expect(kindOf("Waveshare Jetson Nano Development Lite Version Carrier Board without Power Adapter")).toBe("computer")
    expect(kindOf("AC8265 Wireless NIC for Jetson Nano WiFi / Bluetooth")).toBe("unknown")
  })

  it("is a flight controller when it flies", () => {
    expect(kindOf("Pixhawk 2.4.8 Flight Controller")).toBe("flight")
  })
})

describe("a kit on each board", () => {
  const modes = Object.keys(KIT) as Exclude<SimulationMode, "custom" | "safety">[]
  const TOO_SMALL = ["esp32-cam rover", "esp32-cam garden", "esp32-cam lock", "esp32-cam radar"]
  const cases = modes.flatMap((mode) => IDS.map((id) => [mode, id] as const))
  const WIRE: Record<string, string> = { SS: "SDA", RELAY: "IN Signal", BUZZER: "+ Signal", SOIL: "AOUT" }
  const PIN = "([A-Z]*\\d+)"
  const PROGRAM: Record<(typeof modes)[number], string[]> = {
    rover: ["TRIG", "ECHO", "IN1", "IN2", "IN3", "IN4", "ENA", "ENB", "PWM Signal Wire"],
    drone: ["M1", "M2", "M3", "M4"],
    garden: ["AOUT", "DATA", "IN Signal"],
    radar: ["TRIG", "ECHO", "PWM Signal Wire", "+ Signal"],
    lock: ["SDA", "RST", "IN Signal", "+ Signal"],
  }

  /** Which pin each wire goes to in the program. */
  const inProgram = (code: string) => {
    const spi = code.match(/SPI\.begin\((\w+), (\w+), (\w+), (\w+)\)/)
    return Object.fromEntries([
      ...[...code.matchAll(new RegExp(`\\b(?:([A-Z]+)_PIN|(EN[AB]|IN[1-4])) = ${PIN}`, "g"))].map((m) => [WIRE[m[1]] ?? m[1] ?? m[2], m[3]]),
      ...[...code.matchAll(new RegExp(`\\.attach\\(${PIN}`, "g"))].map((m, i, all) => [all.length > 1 ? `M${i + 1}` : "PWM Signal Wire", m[1]]),
      ...[...code.matchAll(new RegExp(`DHT dht\\(${PIN}`, "g"))].map((m) => ["DATA", m[1]]),
      ...(spi ? [["SCK", spi[1]], ["MISO", spi[2]], ["MOSI", spi[3]], ["SDA", spi[4]]] : []),
    ])
  }
  /** The same from the pin list, written as the program writes it. */
  const inList = (mode: SimulationMode, name: string) =>
    Object.fromEntries(
      signals(mode, name).filter((r) => r.bus !== "UART").flatMap((r) => {
        const pins = r.fromPin.replace(/GPIO /g, "").replace(/\bD(\d+)/g, boardOf(name, classifyControllerIdentity(board(name))).kind === "known" && kindOf(name) === "esp8266" ? "D$1" : "$1").split(/[,/]/).map((p) => p.trim())
        const wires = pins.length === 4 ? ["M1", "M2", "M3", "M4"] : r.toPin.replace("IN1–IN4", "IN1, IN2, IN3, IN4").split(/[,/]/).map((w) => w.trim())
        expect(pins, r.toModule).toHaveLength(wires.length)
        return wires.map((w, i) => [w, pins[i]])
      })
    )

  it.each(cases)("%s on %s: program and pin list agree, wire by wire", (mode, id) => {
    const name = ONE_OF_EACH[id]
    const code = program(mode, name)
    if (TOO_SMALL.includes(`${id} ${mode}`)) {
      expect(code).not.toContain("void setup")
      expect(code).toMatch(/too few free pins/i)
      expect(issues(mode, name)).toContain("too-few-pins")
      return
    }
    const wires = inProgram(code)
    // The ESP32 family can put the reader's bus on any pin, so its programs name those too.
    const bus = mode === "lock" && id.startsWith("esp32") ? ["SCK", "MISO", "MOSI"] : []
    expect(Object.keys(wires).sort()).toEqual([...PROGRAM[mode], ...bus].sort())
    expect(inList(mode, name)).toMatchObject(wires)
    expect(code).toContain(`Board in the Arduino IDE: ${BOARDS[id].ide}`)
    expect(issues(mode, name)).not.toContain("too-few-pins")
    expect(issues(mode, name)).not.toContain("shared-pins")
  })

  it("says how to start a display that is not on the usual pins", () => {
    const display = (id: BoardId) => signals("garden", ONE_OF_EACH[id]).find((r) => r.bus === "I2C")!
    expect(display("esp8266")).toMatchObject({ fromPin: "D3 / D4", note: "Start the bus with Wire.begin(D3, D4)" })
    expect(display("esp32").note).not.toContain("Wire.begin")
  })

  it("loads the servo library that the board has", () => {
    expect(program("radar", ONE_OF_EACH["esp32-c3"])).toContain("#include <ESP32Servo.h>")
    for (const id of ["uno", "mega", "esp8266", "blue-pill"] as const) expect(program("radar", ONE_OF_EACH[id]), id).toContain("#include <Servo.h>")
  })

  it("reads the soil in the steps of the board's own converter", () => {
    expect(program("garden", ONE_OF_EACH["esp32-s3"])).toContain("4095")
    for (const id of ["uno", "mega", "esp8266", "blue-pill"] as const) expect(program("garden", ONE_OF_EACH[id]), id).toContain("1023")
  })

  it("asks for a divider on the echo wire of every 3.3 V board", () => {
    const echo = (id: BoardId) => signals("radar", ONE_OF_EACH[id]).find((r) => r.toPin === "TRIG / ECHO")!.voltage
    for (const id of IDS) expect(/divider/.test(echo(id)), id).toBe(id !== "uno" && id !== "mega")
  })

  it("says which kind of pin each wire needs when the board is not known, and gives no numbers", () => {
    const name = "M5Stack CoreS3 ESP32S3 loT Development Kit"
    for (const mode of modes) {
      for (const r of signals(mode, name).filter((r) => r.bus !== "UART")) expect(r.fromPin, `${mode} ${r.toModule}`).toMatch(/pin/)
      const text = signals(mode, name).map((r) => r.fromPin).join() + program(mode, name)
      expect(text, mode).not.toMatch(/GPIO ?\d|\bD\d+\b|_PIN = \d|attach\(\d/)
      expect(program(mode, name), mode).toContain("YOUR_PIN")
      expect(program(mode, name), mode).not.toContain("Pins match")
      expect(issues(mode, name), mode).toContain("unknown-pins")
    }
  })

  it("does not offer an Arduino sketch for a computer", () => {
    const name = "Waveshare Jetson Nano Development Board, Alternative Solution Of B01 Kit"
    for (const mode of [...modes, "custom"] as const) {
      expect(program(mode, name), mode).not.toContain("void setup")
      expect(program(mode, name), mode).toMatch(/Linux/)
      expect(issues(mode, name), mode).toContain("no-sketch-board")
    }
    for (const r of signals("rover", name)) expect(r.fromPin).toBe("via an Arduino or ESP32")
  })

  it("keeps the flight controller's own names, and tests the motors from an Arduino", () => {
    const kit = buildProjectFromPreset(preset("drone"), products)
    const rows = generatePinoutConnections("drone", kit)
    expect(rows.find((r) => r.toPin === "PWM Signal Wire")!.fromPin).toBe("M1 / M2 / M3 / M4")
    const code = generateArduinoFirmware("Test", "drone", kit)
    expect(code).toMatch(/separate Arduino Uno/)
    expect([...code.matchAll(/attach\((\d+)/g)].map((m) => m[1])).toEqual(["3", "5", "6", "9"])
    expect(analyzeProjectBuild(kit, "drone").diagnostics.map((d) => d.id)).not.toContain("unknown-pins")
  })
})

describe("the supply", () => {
  const into = (mode: SimulationMode, name: string, supply?: string) => {
    const kit = kitOn(mode, name).map((c) => (supply && c.role === "power" ? { ...c, product: board(supply), spec: inferComponentSpec(board(supply), "power") } : c))
    return generatePinoutConnections(mode, kit).filter((r) => r.bus === "POWER").at(-1)!
  }

  it("goes to VIN only on a board that has one, and never above 5 V to a 5 V pin", () => {
    expect(into("rover", ONE_OF_EACH.uno).toPin).toBe("VIN / GND")
    expect(into("rover", ONE_OF_EACH.mega).toPin).toBe("VIN / GND")
    for (const id of IDS.filter((id) => id !== "uno" && id !== "mega")) {
      expect(into("rover", ONE_OF_EACH[id]).toPin, id).toBe("Converter first")
      expect(into("rover", ONE_OF_EACH[id]).note, id).toMatch(/5V/)
    }
  })

  it("of 5 V goes to the 5 V pin", () => {
    for (const id of IDS) expect(into("garden", ONE_OF_EACH[id]).toPin, id).toBe(`${BOARDS[id].power5v} / GND`)
  })

  it("that needs a converter is pointed out, with the part that solves it", () => {
    const issue = (kit: ReturnType<typeof kitOn>) => analyzeProjectBuild(kit, "radar").diagnostics.find((d) => d.id === "converter-needed")
    const radar = kitOn("radar", ONE_OF_EACH["esp32-s3"])
    expect(issue(radar)?.fixAction?.matchTerms).toEqual(["LM2596 Buck Converter Module"])
    const buck = buildProjectFromPreset(preset("lock"), products).find((c) => c.slotId === "lock-buck")!
    expect(issue([...radar, buck])).toBeUndefined()
    expect(issue(kitOn("radar", ONE_OF_EACH.uno))).toBeUndefined()
    // The motor driver of the rover gives 5 V itself.
    expect(analyzeProjectBuild(kitOn("rover", ONE_OF_EACH["esp32-s3"]), "rover").diagnostics.map((d) => d.id)).not.toContain("converter-needed")
  })

  it("is not asked for twice in a door lock without its converter", () => {
    const lock = kitOn("lock", ONE_OF_EACH.esp32).filter((c) => c.slotId !== "lock-buck")
    const fixes = analyzeProjectBuild(lock, "lock").diagnostics.filter((d) => d.fixAction?.label.includes("LM2596"))
    expect(fixes.map((d) => d.id)).toEqual(["step-down-needed"])
  })

  it("is never the controller itself, whatever its name says", () => {
    const kit = kitOn("rover", "Waveshare Jetson Nano Development Lite Version Carrier Board without Power Adapter")
    expect(pinLabel(kit.find((c) => c.slotId === "rover-sensor")!, kit, "rover")).toBe("TRIG / ECHO -> via an Arduino or ESP32")
    expect(generatePinoutConnections("rover", kit).filter((r) => r.bus === "POWER").map((r) => r.fromModule)).toEqual(["Combo – 2"])
  })

  it("reaches a flight controller through its power port", () => {
    expect(into("drone", "Pixhawk 2.4.8 Flight Controller")).toMatchObject({ toPin: "Power port", note: expect.stringMatching(/power module/i) })
  })
})

describe("two parts on one pin", () => {
  it("are pointed out", () => {
    const relay = buildProjectFromPreset(preset("garden"), products).find((c) => c.role === "driver")!
    const kit = [...buildProjectFromPreset(preset("rover"), products), relay]
    const issue = analyzeProjectBuild(kit, "rover").diagnostics.find((d) => d.id === "shared-pins")
    expect(issue?.detail).toMatch(/D7/)
  })

  it("are fine on a shared I2C bus", () => {
    const oled = board("0.96 inch OLED display")
    const rover = buildProjectFromPreset(preset("rover"), products)
    const display = (n: number) => ({ ...rover[1], instanceId: `d${n}`, slotId: `d${n}`, role: "display" as const, product: { ...oled, id: `o${n}` }, spec: inferComponentSpec(oled, "display") })
    expect(analyzeProjectBuild([...rover, display(1), display(2)], "rover").diagnostics.map((d) => d.id)).not.toContain("shared-pins")
  })

  it("do not happen in any kit as the shop sells it", () => {
    for (const p of SIMULATOR_PRESETS) {
      const ids = analyzeProjectBuild(buildProjectFromPreset(p, products), p.simMode).diagnostics.map((d) => d.id)
      for (const id of ["shared-pins", "unknown-pins", "too-few-pins", "no-sketch-board"]) expect(ids, p.id).not.toContain(id)
    }
  })
})

describe("the pin table on the page", () => {
  it("shows the voltage of each wire, where the echo divider is named", () => {
    expect(readFileSync("components/simulator/SimulationArena.tsx", "utf8")).toContain("row.voltage")
  })

  it("writes names as people read them", () => {
    const kit = buildProjectFromPreset(preset("radar"), products)
    const rows = generatePinoutConnections("radar", kit)
    expect(rows.map((r) => r.toModule)).toContain("LCD 16×2 with")
    expect(generateArduinoFirmware("Test", "radar", kit)).not.toMatch(/&#?\w+;/)
  })
})

describe("the rover guide on the projects page", () => {
  const page = readFileSync("app/projects/page.tsx", "utf8")
  it("takes its pins from this table, and types none", () => {
    const rover = page.slice(page.indexOf('id: "autonomous-obstacle-rover"'))
    const tips = rover.slice(rover.indexOf("pinoutTips"), rover.indexOf("catalogCategory"))
    expect(tips).not.toMatch(/(pins? |GPIO )\d/i)
    expect(tips.match(/pinNames\(BOARDS\.(esp32|uno)/g)?.length).toBeGreaterThanOrEqual(3)
  })
})
