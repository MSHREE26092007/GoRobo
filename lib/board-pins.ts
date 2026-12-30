import type { ControllerBoardKind } from "@/lib/project-simulator"

/**
 * The pins the project simulator uses on each controller board, for its pin list and for the program it writes.
 * They follow the makers' own files: the variant headers of the Arduino cores and Espressif's board guides.
 * A board that is not listed here gets no pin numbers, because a wrong number can damage it.
 */

export type Wire =
  | "trig" | "echo" | "sda" | "scl" | "ss" | "sck" | "mosi" | "miso" | "rst" | "soil" | "gas" | "dht"
  | "ena" | "in1" | "in2" | "enb" | "in3" | "in4" | "relay" | "servo" | "buzzer" | "m1" | "m2" | "m3" | "m4"

export type BoardId =
  | "uno" | "mega" | "esp32" | "esp32-s3" | "esp32-c3" | "esp32-cam" | "esp8266" | "blue-pill" | "black-pill-f401" | "black-pill-f411"

export interface BoardPins {
  /** The board to choose in the Arduino IDE. */
  ide: string
  /** Pins as a program writes them. A wire the board has no free pin for is left out. */
  pins: Partial<Record<Wire, string>>
  /** Goes before a bare number when people read it: "D" for D9, "GPIO " for GPIO 5. */
  prefix: "D" | "GPIO " | ""
  /** The pin that takes 5 V. */
  power5v: string
  /** Has a VIN pin that takes 7 to 12 V. */
  vin?: boolean
  /** The I2C pins are not the ones that the Wire library takes by itself. */
  ownBus?: boolean
  /** The LED on the board, as a program writes it. */
  led: string
  /** What the builder must know besides. */
  note?: string
}

const STM32_PILL = {
  prefix: "",
  power5v: "5V",
  led: "LED_BUILTIN",
  pins: {
    trig: "PB8", echo: "PB9", sda: "PB7", scl: "PB6", ss: "PA4", sck: "PA5", mosi: "PA7", miso: "PA6", rst: "PA0",
    soil: "PA1", gas: "PA2", dht: "PA3", ena: "PB0", in1: "PB12", in2: "PB13", enb: "PB1", in3: "PB14", in4: "PB15",
    relay: "PB10", servo: "PA8", buzzer: "PB5", m1: "PB6", m2: "PB7", m3: "PB8", m4: "PB9",
  },
} satisfies Partial<BoardPins>

export const BOARDS: Record<BoardId, BoardPins> = {
  uno: {
    ide: "Arduino UNO, or Arduino Nano",
    prefix: "D",
    power5v: "5V",
    vin: true,
    led: "LED_BUILTIN",
    pins: {
      trig: "9", echo: "10", sda: "A4", scl: "A5", ss: "10", sck: "13", mosi: "11", miso: "12", rst: "9",
      soil: "A0", gas: "A1", dht: "4", ena: "3", in1: "2", in2: "4", enb: "11", in3: "5", in4: "7",
      relay: "7", servo: "6", buzzer: "8", m1: "3", m2: "5", m3: "6", m4: "9",
    },
  },
  mega: {
    ide: "Arduino Mega or Mega 2560",
    prefix: "D",
    power5v: "5V",
    vin: true,
    led: "LED_BUILTIN",
    pins: {
      trig: "9", echo: "10", sda: "20", scl: "21", ss: "53", sck: "52", mosi: "51", miso: "50", rst: "49",
      soil: "A0", gas: "A1", dht: "4", ena: "11", in1: "22", in2: "23", enb: "12", in3: "24", in4: "25",
      relay: "7", servo: "6", buzzer: "8", m1: "3", m2: "5", m3: "6", m4: "9",
    },
  },
  esp32: {
    ide: "ESP32 Dev Module",
    prefix: "GPIO ",
    power5v: "VIN (5V)",
    led: "2",
    pins: {
      trig: "5", echo: "18", sda: "21", scl: "22", ss: "5", sck: "18", mosi: "23", miso: "19", rst: "22",
      soil: "34", gas: "35", dht: "4", ena: "13", in1: "12", in2: "14", enb: "25", in3: "27", in4: "26",
      relay: "26", servo: "19", buzzer: "15", m1: "13", m2: "12", m3: "14", m4: "27",
    },
  },
  "esp32-s3": {
    ide: "ESP32S3 Dev Module",
    prefix: "GPIO ",
    power5v: "5V",
    led: "LED_BUILTIN",
    pins: {
      trig: "4", echo: "5", sda: "8", scl: "9", ss: "10", sck: "12", mosi: "11", miso: "13", rst: "14",
      soil: "1", gas: "2", dht: "7", ena: "15", in1: "16", in2: "17", enb: "42", in3: "18", in4: "21",
      relay: "41", servo: "6", buzzer: "40", m1: "15", m2: "16", m3: "17", m4: "18",
    },
  },
  "esp32-c3": {
    ide: "ESP32C3 Dev Module",
    prefix: "GPIO ",
    power5v: "5V",
    led: "LED_BUILTIN",
    pins: {
      trig: "10", echo: "3", sda: "8", scl: "9", ss: "7", sck: "4", mosi: "6", miso: "5", rst: "10",
      soil: "0", gas: "1", dht: "10", ena: "0", in1: "4", in2: "5", enb: "1", in3: "6", in4: "8",
      relay: "3", servo: "7", buzzer: "1", m1: "4", m2: "5", m3: "6", m4: "7",
    },
  },
  "esp32-cam": {
    ide: "AI Thinker ESP32-CAM",
    prefix: "GPIO ",
    power5v: "5V",
    led: "33",
    note: "These pins belong to the microSD slot too, so leave the slot empty.",
    ownBus: true,
    pins: { trig: "13", echo: "12", servo: "2", relay: "2", dht: "13", sda: "15", scl: "14", m1: "13", m2: "14", m3: "15", m4: "2" },
  },
  esp8266: {
    ide: "NodeMCU 1.0 (ESP-12E Module), or LOLIN(WEMOS) D1 R2 & mini",
    prefix: "",
    power5v: "VIN (5V)",
    led: "LED_BUILTIN",
    // D1 and D2, the usual bus, are the only pins that stay low while the board starts. The relay and the buzzer need those.
    ownBus: true,
    pins: {
      trig: "D5", echo: "D6", sda: "D3", scl: "D4", ss: "D4", sck: "D5", mosi: "D7", miso: "D6", rst: "D3",
      soil: "A0", gas: "A0", dht: "D5", ena: "D1", in1: "D0", in2: "D3", enb: "D2", in3: "D4", in4: "D8",
      relay: "D1", servo: "D7", buzzer: "D2", m1: "D1", m2: "D2", m3: "D5", m4: "D6",
    },
  },
  "blue-pill": { ...STM32_PILL, ide: "Generic STM32F1 series, part number BluePill F103C8" },
  "black-pill-f401": { ...STM32_PILL, ide: "Generic STM32F4 series, part number BlackPill F401CC" },
  "black-pill-f411": { ...STM32_PILL, ide: "Generic STM32F4 series, part number BlackPill F411CE" },
}

/** What a kit's program needs. */
export const PROGRAM_WIRES: Record<string, readonly Wire[]> = {
  rover: ["trig", "echo", "servo", "ena", "in1", "in2", "enb", "in3", "in4"],
  drone: ["m1", "m2", "m3", "m4"],
  garden: ["soil", "dht", "relay"],
  radar: ["trig", "echo", "servo", "buzzer"],
  lock: ["ss", "sck", "mosi", "miso", "rst", "relay", "buzzer"],
}

export type Board =
  | ({ kind: "known"; id: BoardId } & BoardPins)
  /** Runs its own firmware, and has named ports. */
  | { kind: "flight" }
  /** Runs Linux, not Arduino sketches. */
  | { kind: "computer" }
  | { kind: "unknown" }

/** Which board a product is. Only names that are sure to mean a common board count. */
export function boardOf(name: string, controller: ControllerBoardKind | null): Board {
  const n = name.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim()
  const known = (id: BoardId): Board => ({ kind: "known", id, ...BOARDS[id] })

  if (controller === "fc") return { kind: "flight" }
  if (controller === "jetson" || /\bjetson\b/.test(n.split(/ (?:for|compatible with) /)[0])) return { kind: /rp2350|rp2040|\bpico\b|vision ai module/.test(n) ? "unknown" : "computer" }

  if (controller === "arduino-mega") return known("mega")
  if (controller === "arduino" && /\b(uno|nano)\b/.test(n) && !/nucleo|robot|beetle|canbed|every|\b33\b|\br4\b/.test(n)) return known("uno")

  if (controller === "stm32" && !/maple|gd32/.test(n)) {
    if (/stm32f103c[8b]t6/.test(n)) return known("blue-pill")
    if (/stm32f401c[ce]u6/.test(n)) return known("black-pill-f401")
    if (/stm32f411ceu6/.test(n)) return known("black-pill-f411")
  }

  if (/breakout|backboard|base ?board|expansion|fixture|download|robot/.test(n)) return { kind: "unknown" }
  if (controller === "esp32-cam" && /^esp32 cam\b/.test(n)) return known("esp32-cam")
  if (controller === "esp32") {
    if (/\bs3\b/.test(n) && /s3 devkit|yd esp32 s3|^esp32 s3 wroom 1 n16 r8 development board/.test(n)) return known("esp32-s3")
    if (/\bc3\b/.test(n) && /super ?mini|c3 devkit[cm]/.test(n)) return known("esp32-c3")
  }
  const isClassic = !/esp32 ?[schp]\d/.test(n)
  if ((controller === "esp32" && isClassic && /devi?kit ?v1|devkitc|nodemcu|\b(30|38) ?pins?\b|^esp32 development board/.test(n)) || /nodemcu esp 32s\b/.test(n)) return known("esp32")
  if (controller === "esp8266" && /nodemcu|\bd1 mini\b|\bd1 r2\b/.test(n) && !/18650|witty/.test(n)) return known("esp8266")

  return { kind: "unknown" }
}

/** Pins as people read them, such as "D9" or "GPIO 5". Undefined when the board has no free pin for one of the wires. */
export function pinNames(board: BoardPins, wires: readonly Wire[], separator = ", "): string | undefined {
  const names = wires.map((w) => {
    const pin = board.pins[w]
    return pin && (/^\d/.test(pin) ? board.prefix + pin : pin)
  })
  if (names.some((n) => !n)) return undefined
  const text = names.join(separator)
  return separator === ", " ? text.replace(/, GPIO /g, ", ") : text
}
