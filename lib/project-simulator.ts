import { BOARDS, boardOf, pinNames, PROGRAM_WIRES, type Board, type Wire } from "@/lib/board-pins"
import { products as localProducts, type Product } from "@/lib/products"

export type SlotRole =
  | "brain"
  | "sensor"
  | "driver"
  | "actuator"
  | "power"
  | "chassis"
  | "display"
  | "wiring"

export type SimulationMode =
  | "rover"
  | "drone"
  | "garden"
  | "radar"
  | "lock"
  | "safety"
  | "custom"

export interface ComponentElectricalSpec {
  voltageLabel: string
  voltageMinV: number
  voltageMaxV: number
  logicLevelV?: number
  idleCurrentMa: number
  peakCurrentMa: number
  weightGrams: number
  interfaces: string[]
  summary: string
  thrustGramsPerUnit?: number
  batteryCapacityMah?: number
  nominalVoltageV?: number
  isHighCurrentLoad?: boolean
  isDriverOrRelay?: boolean
  isPowerSource?: boolean
  isVoltageRegulator?: boolean
  isMcuOrFc?: boolean
}

export interface SimulatorPartSlot {
  slotId: string
  role: SlotRole
  roleLabel: string
  required?: boolean
  defaultQty: number
  matchTerms: string[]
  preferredCategories?: string[]
  /** Advice for this part. Its pins come from the pin list, see pinLabel, so do not write them here. */
  pinHint?: string
}

export interface SimulatorProjectPreset {
  id: string
  simMode: SimulationMode
  title: string
  shortLabel: string
  subtitle: string
  badge: string
  badgeTone: "emerald" | "sky" | "amber" | "violet" | "cyan"
  difficulty: "Beginner" | "Intermediate" | "Pro Builder"
  buildTime: string
  description: string
  slots: SimulatorPartSlot[]
}

export interface ResolvedBuildComponent {
  instanceId: string
  slotId: string
  role: SlotRole
  roleLabel: string
  product: Product
  qty: number
  spec: ComponentElectricalSpec
  /** Advice that goes with the part, without its pins. */
  pinHint: string
}

export interface DiagnosticFixAction {
  label: string
  targetRole: SlotRole
  roleLabel: string
  matchTerms: string[]
  preferredCategories?: string[]
  defaultQty: number
  pinHint: string
}

export interface DiagnosticIssue {
  id: string
  severity: "ok" | "warning" | "error"
  title: string
  detail: string
  fixAction?: DiagnosticFixAction
}

export interface EngineeringAnalysis {
  totalCost: number
  totalUnits: number
  totalWeightGrams: number
  idleCurrentMa: number
  peakCurrentMa: number
  peakPowerWatts: number
  estimatedRuntimeMins: number | null
  thrustToWeightRatio: number | null
  estimatedThrustGrams: number | null
  batteryNominalV: number | null
  diagnostics: DiagnosticIssue[]
  healthScore: number
}

export interface PinConnection {
  fromModule: string
  fromPin: string
  toModule: string
  toPin: string
  bus: "POWER" | "GND" | "PWM" | "I2C" | "SPI" | "GPIO" | "UART" | "ANALOG"
  voltage: string
  note: string
  /** How many wires run between the two ends. The texts above can't be counted: "4 PWM pins", "OUT+ / OUT-". */
  wireCount: number
}

export interface SimulationEnvironment {
  isRunning: boolean
  speedMultiplier: 1 | 2
  distanceCm: number
  moisturePct: number
  tempC: number
  gasPpm: number
  lightPct: number
  throttlePct: number
  pitchDeg: number
  servoAngleDeg: number
  motionDetected: boolean
  rfidScanState: "idle" | "authorized" | "denied"
  relayOverride: boolean | null
}

export const DEFAULT_SIMULATION_ENV: SimulationEnvironment = {
  isRunning: true,
  speedMultiplier: 1,
  distanceCm: 28,
  moisturePct: 26,
  tempC: 31,
  gasPpm: 210,
  lightPct: 68,
  throttlePct: 58,
  pitchDeg: 0,
  servoAngleDeg: 90,
  motionDetected: false,
  rfidScanState: "idle",
  relayOverride: null,
}

export const ROLE_META: Record<
  SlotRole,
  { label: string; accentClass: string; badgeClass: string; defaultPinHint: string }
> = {
  brain: {
    label: "Controller / MCU",
    accentClass: "text-emerald-400",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    defaultPinHint: "Main compute & GPIO bus master",
  },
  sensor: {
    label: "Sensors & Input",
    accentClass: "text-cyan-400",
    badgeClass: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    defaultPinHint: "VCC 3.3V/5V · Signal -> Digital/Analog/I2C",
  },
  driver: {
    label: "Drivers, ESCs & Relays",
    accentClass: "text-amber-400",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    defaultPinHint: "Logic PWM/IN from MCU -> High-Current Output",
  },
  actuator: {
    label: "Motors & Actuators",
    accentClass: "text-purple-400",
    badgeClass: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    defaultPinHint: "Driven via Motor Driver, ESC, or Relay stage",
  },
  power: {
    label: "Battery & Power Regulation",
    accentClass: "text-lime-400",
    badgeClass: "bg-lime-500/15 text-lime-300 border-lime-500/30",
    defaultPinHint: "Main battery/adapter + regulated 5V bus",
  },
  chassis: {
    label: "Frame, Chassis & Mechanics",
    accentClass: "text-sky-400",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    defaultPinHint: "Mechanical mounting platform",
  },
  display: {
    label: "Display & Audio Feedback",
    accentClass: "text-pink-400",
    badgeClass: "bg-pink-500/15 text-pink-300 border-pink-500/30",
    defaultPinHint: "I2C SDA/SCL or Digital Alarm Output",
  },
  wiring: {
    label: "Prototyping & Wiring",
    accentClass: "text-zinc-300",
    badgeClass: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
    defaultPinHint: "Solderless interconnects & power distribution",
  },
}

/**
 * Decodes common catalog HTML entities (such as `&#215;`) and normalizes whitespace
 * for matching only — always preserves the exact catalog Product record for pricing/cart.
 */
export function normalizeCatalogText(value: string): string {
  return value
    .replace(/&#215;|&times;|×/gi, "x")
    .replace(/&#8243;|&Prime;/gi, '"')
    .replace(/&amp;/gi, "&")
    .replace(/–|—/g, "-")
    .toLowerCase()
    .replace(/[^a-z0-9.+/-]+/g, " ")
    .trim()
}

/** Cleaning up the text of thousands of products takes long, so it is done once for each product. */
const cleanTexts = new WeakMap<Product, { name: string; category: string; description: string }>()
function cleanText(prod: Product) {
  let text = cleanTexts.get(prod)
  if (!text) {
    text = { name: normalizeCatalogText(prod.name), category: prod.category.toLowerCase(), description: normalizeCatalogText(prod.description || "") }
    cleanTexts.set(prod, text)
  }
  return text
}
/** What was found in a product list. A new list, with new prices or stock, starts empty. */
const found = new WeakMap<Product[], Map<string, Product | null>>()

/**
 * Resolves a real verified Product from the active catalog using ranked phrase/token matching.
 * Never returns synthetic non-catalog SKUs so backend order pricing always succeeds.
 */
export function resolveCatalogProduct(
  catalog: Product[],
  matchTerms: string[],
  preferredCategories: string[] = []
): Product | null {
  let known = found.get(catalog)
  if (!known) found.set(catalog, (known = new Map()))
  const key = JSON.stringify([matchTerms, preferredCategories])
  let match = known.get(key)
  if (match === undefined) known.set(key, (match = searchCatalog(catalog, matchTerms, preferredCategories)))
  return match
}

function searchCatalog(catalog: Product[], matchTerms: string[], preferredCategories: string[]): Product | null {
  const pool = catalog.length > 0 ? catalog : localProducts
  const normalizedTerms = matchTerms.map(normalizeCatalogText).filter(Boolean)
  if (normalizedTerms.length === 0) return null

  const prefCats = preferredCategories.map((c) => c.toLowerCase())

  const searchInPool = (list: Product[]): Product | null => {
    let bestProduct: Product | null = null
    let bestScore = -1

    for (const prod of list) {
      const { name: nameNorm, category: catNorm, description: descNorm } = cleanText(prod)

      let score = 0
      let primaryHit = false

      for (let i = 0; i < normalizedTerms.length; i++) {
        const term = normalizedTerms[i]
        const weight = i === 0 ? 90 : Math.max(30, 75 - i * 10)
        if (nameNorm === term) {
          score += weight + 120
          primaryHit = true
        } else if (nameNorm.includes(term)) {
          score += weight
          primaryHit = true
        } else {
          const tokens = term.split(" ").filter((t) => t.length >= 2)
          if (tokens.length > 0 && tokens.every((t) => nameNorm.includes(t))) {
            score += Math.round(weight * 0.85)
            primaryHit = true
          } else if (tokens.length > 1) {
            const hits = tokens.filter((t) => nameNorm.includes(t) || descNorm.includes(t)).length
            if (hits === tokens.length) {
              score += Math.round(weight * 0.5)
              primaryHit = true
            }
          }
        }
      }

      if (!primaryHit) continue

      if (prefCats.length > 0 && prefCats.some((c) => catNorm.includes(c))) {
        score += 45
      }
      if (prod.inStock) {
        score += 30
      } else {
        score -= 40
      }
      // Prefer single components over multi-pack combos unless explicitly requested
      const wantsCombo = normalizedTerms.some((t) => t.includes("combo") || t.includes("kit"))
      if (!wantsCombo && nameNorm.startsWith("combo ")) {
        score -= 18
      }

      if (score > bestScore) {
        bestScore = score
        bestProduct = prod
      }
    }

    return bestProduct
  }

  return searchInPool(pool) || (pool !== localProducts ? searchInPool(localProducts) : null)
}

export type ControllerBoardKind =
  | "fc"
  | "jetson"
  | "esp32-cam"
  | "esp32"
  | "esp8266"
  | "arduino-mega"
  | "arduino"
  | "stm32"

/**
 * Identifies true microcontroller / flight-controller boards while ignoring cables,
 * power adapters, relays, shields, sensors, or compatibility clauses ("for Arduino").
 */
export function classifyControllerIdentity(product: Product): ControllerBoardKind | null {
  const rawName = normalizeCatalogText(product.name || "")
  const cat = normalizeCatalogText(product.category || "")
  // Strip compatibility phrases like "for arduino raspberry pi esp32"
  const primarySubject = rawName.split(/\b(?:for|compatible with|ideal for)\b/)[0]?.trim() || rawName

  if (
    /\b(adaptor|adapter|power supply|battery charger|charger|usb cable|cable|connector|jack|jumper|breadboard|relay|sensor|ultrasonic|rfid|gps|display|oled|lcd|motor|servo|solenoid|valve|buzzer|chassis|frame|propeller|esc|programmer|expansion board|expansion|shield)\b/.test(
      primarySubject
    )
  ) {
    return null
  }

  if (
    (/\b(pixhawk|apm 2\.8|f405|f722)\b/.test(primarySubject) ||
      primarySubject.includes("flight controller")) &&
    !primarySubject.includes("gps")
  ) {
    return "fc"
  }
  if (primarySubject.includes("jetson") || /\braspberry pi\b/.test(primarySubject)) {
    return "jetson"
  }
  if (primarySubject.includes("esp32-cam") || (primarySubject.includes("esp32") && primarySubject.includes("cam"))) {
    return "esp32-cam"
  }
  if (primarySubject.includes("esp32")) {
    return "esp32"
  }
  if (primarySubject.includes("esp8266") || primarySubject.includes("nodemcu") || primarySubject.includes("esp-01")) {
    return "esp8266"
  }
  if (primarySubject.includes("stm32")) {
    return "stm32"
  }
  if (primarySubject.includes("arduino mega") || primarySubject.includes("mega 2560")) {
    return "arduino-mega"
  }
  if (
    cat.includes("arduino board") ||
    /\barduino\s+(uno|nano|mega|leonardo|pro mini|due|micro)\b/.test(primarySubject)
  ) {
    return "arduino"
  }
  return null
}

/** The voltage a converter's name says it gives out. Undefined for one that is set by hand. */
function fixedOutputV(product: Product): number | undefined {
  const volts = [...normalizeCatalogText(product.name).matchAll(/(\d+(?:\.\d+)?) ?v\b/g)]
  return volts.length > 0 ? Number(volts[volts.length - 1][1]) : undefined
}

/**
 * Classifies any Go RoBo catalog product with electrical, mechanical, and pin-bus specs.
 */
export function inferComponentSpec(product: Product, roleHint?: SlotRole): ComponentElectricalSpec {
  const s = normalizeCatalogText(`${product.name} ${product.category} ${product.description || ""}`)
  const controllerKind = classifyControllerIdentity(product)

  // Controllers / MCUs / Flight Controllers
  if (controllerKind === "fc") {
    return {
      voltageLabel: "5V Power Module / BEC",
      voltageMinV: 4.8,
      voltageMaxV: 5.5,
      logicLevelV: 3.3,
      idleCurrentMa: 280,
      peakCurrentMa: 480,
      weightGrams: s.includes("pixhawk") ? 38 : 28,
      interfaces: ["PWM x8", "UART/GPS", "I2C", "MAVLink"],
      summary: "Autonomous UAV flight computer with built-in IMU & barometer",
      isMcuOrFc: true,
    }
  }
  if (controllerKind === "jetson") {
    return {
      voltageLabel: "5V–19V DC Barrel / USB-C",
      voltageMinV: 5,
      voltageMaxV: 19,
      logicLevelV: 3.3,
      idleCurrentMa: 1500,
      peakCurrentMa: 4000,
      weightGrams: 185,
      interfaces: ["GPIO 40-Pin", "CSI Camera", "UART", "I2C", "PCIe"],
      summary: "GPU-accelerated Edge AI & ROS2 robotics computer",
      isMcuOrFc: true,
    }
  }
  if (controllerKind === "esp32-cam") {
    return {
      voltageLabel: "5V Regulated (2A Recommended)",
      voltageMinV: 4.8,
      voltageMaxV: 5.2,
      logicLevelV: 3.3,
      idleCurrentMa: 180,
      peakCurrentMa: 450,
      weightGrams: 12,
      interfaces: ["Wi-Fi", "BLE", "OV2640 Camera", "UART", "microSD"],
      summary: "ESP32-S edge vision camera node with onboard flash LED",
      isMcuOrFc: true,
    }
  }
  if (controllerKind === "esp32") {
    return {
      voltageLabel: "5V USB / 3.3V Logic",
      voltageMinV: 3.3,
      voltageMaxV: 5.5,
      logicLevelV: 3.3,
      idleCurrentMa: 85,
      peakCurrentMa: 260,
      weightGrams: 11,
      interfaces: ["Wi-Fi", "BLE", "30/38 GPIO", "PWM", "ADC", "I2C", "SPI"],
      summary: "Dual-core 240MHz MCU with integrated Wi-Fi & Bluetooth LE",
      isMcuOrFc: true,
    }
  }
  if (controllerKind === "esp8266") {
    return {
      voltageLabel: "5V USB / 3.3V Logic",
      voltageMinV: 3.3,
      voltageMaxV: 5.5,
      logicLevelV: 3.3,
      idleCurrentMa: 70,
      peakCurrentMa: 210,
      weightGrams: 10,
      interfaces: ["Wi-Fi 2.4GHz", "GPIO", "PWM", "I2C", "1x ADC"],
      summary: "Low-cost Wi-Fi IoT microcontroller for telemetry & relay automation",
      isMcuOrFc: true,
    }
  }
  if (controllerKind === "arduino-mega") {
    return {
      voltageLabel: "7–12V Vin / 5V USB",
      voltageMinV: 5,
      voltageMaxV: 12,
      logicLevelV: 5,
      idleCurrentMa: 75,
      peakCurrentMa: 200,
      weightGrams: 37,
      interfaces: ["54 Digital I/O", "16 Analog", "4x UART", "PWM x15", "I2C"],
      summary: "ATmega2560 extended I/O board for complex robotics",
      isMcuOrFc: true,
    }
  }
  if (controllerKind === "arduino" || controllerKind === "stm32") {
    return {
      voltageLabel: controllerKind === "stm32" ? "3.3V / 5V USB" : "5V USB / 7–12V Vin",
      voltageMinV: 5,
      voltageMaxV: 12,
      logicLevelV: controllerKind === "stm32" ? 3.3 : 5,
      idleCurrentMa: 45,
      peakCurrentMa: 120,
      weightGrams: s.includes("nano") || controllerKind === "stm32" ? 8 : 25,
      interfaces: ["Digital I/O", "PWM", "ADC", "I2C", "SPI", "UART"],
      summary: "Reliable 5V/3.3V microcontroller board for sensors & actuation",
      isMcuOrFc: true,
    }
  }

  // Power Sources & Regulators
  if (s.includes("lipo") || s.includes("3s")) {
    return {
      voltageLabel: "11.1V (3S) Nominal",
      voltageMinV: 10.5,
      voltageMaxV: 12.6,
      idleCurrentMa: 0,
      peakCurrentMa: 0,
      weightGrams: 185,
      interfaces: ["XT60 Discharge", "JST-XH Balance"],
      summary: "High-discharge 3S LiPo battery pack for drones & high-current robots",
      batteryCapacityMah: 2200,
      nominalVoltageV: 11.1,
      isPowerSource: true,
    }
  }
  if (s.includes("18650")) {
    const is2Cell = s.includes("2 cell")
    const is3Cell = s.includes("3 cell")
    const nominalV = is3Cell ? 11.1 : is2Cell ? 7.4 : 3.7
    return {
      voltageLabel: `${nominalV}V Li-Ion${is2Cell ? " (2S)" : is3Cell ? " (3S)" : " (1S)"}`,
      voltageMinV: is3Cell ? 9.6 : is2Cell ? 6.4 : 3.2,
      voltageMaxV: is3Cell ? 12.6 : is2Cell ? 8.4 : 4.2,
      idleCurrentMa: 0,
      peakCurrentMa: 0,
      weightGrams: is3Cell ? 155 : is2Cell ? 105 : 52,
      interfaces: ["Wire Leads", "DC Rail"],
      summary: "Rechargeable 18650 lithium-ion cell energy pack",
      batteryCapacityMah: 2200,
      nominalVoltageV: nominalV,
      isPowerSource: true,
    }
  }
  if (s.includes("9v") && (s.includes("battery") || s.includes("adaptor") || s.includes("adapter"))) {
    return {
      voltageLabel: "9V DC",
      voltageMinV: 8.5,
      voltageMaxV: 9.5,
      idleCurrentMa: 0,
      peakCurrentMa: 0,
      weightGrams: s.includes("adapter") ? 85 : 46,
      interfaces: ["DC Barrel / Snap"],
      summary: "Portable 9V DC supply for light microcontroller & sensor rigs",
      batteryCapacityMah: s.includes("adapter") ? 10000 : 500,
      nominalVoltageV: 9,
      isPowerSource: true,
    }
  }
  // Before the supplies: the shop files converters under "Power Supply & Converters".
  // A converter with another fixed output, such as 12 V, is a supply like any other and must not feed a 5 V pin.
  const isBuck = s.includes("buck") || s.includes("lm2596") || s.includes("mini360") || s.includes("mini560") || s.includes("xl4015") || s.includes("7805")
  if (isBuck && [undefined, 5].includes(fixedOutputV(product))) {
    return {
      voltageLabel: "Step-Down ➔ 5V / 3.3V (3A)",
      voltageMinV: 5,
      voltageMaxV: 35,
      idleCurrentMa: 8,
      peakCurrentMa: 25,
      weightGrams: 12,
      interfaces: ["IN+/IN-", "Regulated OUT+/OUT-"],
      summary: "High-efficiency buck regulator protecting 5V logic from 7.4V–24V packs",
      isVoltageRegulator: true,
    }
  }
  if (s.includes("adaptor") || s.includes("adapter") || s.includes("powerbank") || s.includes("power supply")) {
    const is12v = s.includes("12v")
    return {
      voltageLabel: is12v ? "12V DC Regulated" : "5V DC Regulated",
      voltageMinV: is12v ? 11.8 : 4.9,
      voltageMaxV: is12v ? 12.2 : 5.2,
      idleCurrentMa: 0,
      peakCurrentMa: 0,
      weightGrams: 95,
      interfaces: ["DC Barrel 2.1mm"],
      summary: "Continuous mains-powered DC power supply for stationary systems",
      batteryCapacityMah: 12000,
      nominalVoltageV: is12v ? 12 : 5,
      isPowerSource: true,
    }
  }
  if (s.includes("boost") || s.includes("mt3608") || s.includes("xl6009") || s.includes("tp4056") || s.includes("bms")) {
    return {
      voltageLabel: s.includes("tp4056") ? "5V USB-C ➔ 4.2V Charge" : "Step-Up / BMS",
      voltageMinV: 3.3,
      voltageMaxV: 12,
      idleCurrentMa: 5,
      peakCurrentMa: 20,
      weightGrams: 10,
      interfaces: ["B+/B-", "OUT+/OUT-"],
      summary: "Lithium charging, protection, or DC voltage boost module",
    }
  }

  // Motor Drivers, ESCs & Relays
  if (s.includes("esc") || s.includes("blheli") || s.includes("simonk")) {
    const amps = s.includes("40a") ? 40 : s.includes("35a") ? 35 : 30
    return {
      voltageLabel: "2S–4S LiPo (7.4V–16.8V)",
      voltageMinV: 7.4,
      voltageMaxV: 16.8,
      idleCurrentMa: 35,
      peakCurrentMa: amps * 250,
      weightGrams: 28,
      interfaces: ["PWM/Throttle Signal", "3-Phase BLDC"],
      summary: `${amps}A brushless speed controller translating FC throttle into 3-phase drive`,
      isDriverOrRelay: true,
    }
  }
  if (s.includes("l298n") || s.includes("l293d") || s.includes("tb6612") || s.includes("bts7960") || s.includes("pca9685") || s.includes("a4988") || s.includes("drv8825") || s.includes("mx1508")) {
    return {
      voltageLabel: s.includes("pca9685") ? "5V Logic + V+ Servo Rail" : "5V–24V Dual H-Bridge",
      voltageMinV: 5,
      voltageMaxV: 24,
      idleCurrentMa: 35,
      peakCurrentMa: 180,
      weightGrams: s.includes("l298n") || s.includes("bts7960") ? 28 : 10,
      interfaces: s.includes("pca9685") ? ["I2C", "16x PWM"] : ["PWM ENA/ENB", "IN1–IN4", "OUT A/B"],
      summary: "H-bridge / driver isolating inductive motor currents from MCU GPIO pins",
      isDriverOrRelay: true,
    }
  }
  if (s.includes("relay")) {
    return {
      voltageLabel: s.includes("12v") ? "12V Coil · 10A Switch" : "5V Trigger · 10A/250VAC Switch",
      voltageMinV: 5,
      voltageMaxV: 12,
      idleCurrentMa: 15,
      peakCurrentMa: 85,
      weightGrams: 22,
      interfaces: ["Digital IN", "COM / NO / NC"],
      summary: "Opto-isolated electromagnetic relay for safe pump, lock, or appliance switching",
      isDriverOrRelay: true,
    }
  }

  // Motors & Actuators
  if (s.includes("bldc") || s.includes("920kv") || s.includes("1000kv") || s.includes("2212")) {
    return {
      voltageLabel: "11.1V 3S Brushless",
      voltageMinV: 7.4,
      voltageMaxV: 14.8,
      idleCurrentMa: 350,
      peakCurrentMa: 6500,
      weightGrams: 56,
      interfaces: ["3-Phase via ESC"],
      summary: "High-efficiency brushless outrunner producing ~780g thrust with 10x4.5 prop",
      thrustGramsPerUnit: s.includes("1000kv") ? 820 : 780,
      isHighCurrentLoad: true,
    }
  }
  if (s.includes("propeller")) {
    return {
      voltageLabel: "Passive Aero Blade",
      voltageMinV: 0,
      voltageMaxV: 0,
      idleCurrentMa: 0,
      peakCurrentMa: 0,
      weightGrams: 24,
      interfaces: ["5mm/6mm Motor Shaft"],
      summary: "Balanced CW/CCW aerodynamic blades converting motor torque into lift",
    }
  }
  if (s.includes("servo") || s.includes("sg90") || s.includes("sg92") || s.includes("mg995")) {
    const heavy = s.includes("mg995")
    return {
      voltageLabel: "4.8V–6V PWM",
      voltageMinV: 4.8,
      voltageMaxV: 6.5,
      idleCurrentMa: 12,
      peakCurrentMa: heavy ? 850 : 380,
      weightGrams: heavy ? 55 : 9,
      interfaces: ["PWM 50Hz (500–2500µs)"],
      summary: "Closed-loop angular actuator (0°–180°) for radar turrets, arms & steering",
    }
  }
  if (s.includes("bo motor") || s.includes("n20") || s.includes("stepper") || s.includes("gear motor")) {
    return {
      voltageLabel: "6V–12V Geared DC",
      voltageMinV: 5,
      voltageMaxV: 12,
      idleCurrentMa: 90,
      peakCurrentMa: 520,
      weightGrams: 34,
      interfaces: ["2-Wire Reversible DC"],
      summary: "High-torque geared drive motor for robotic wheels and conveyors",
      isHighCurrentLoad: true,
    }
  }
  if (s.includes("water pump") || s.includes("solenoid")) {
    const is12v = s.includes("12v") || s.includes("solenoid")
    return {
      voltageLabel: is12v ? "12V DC Driven via Relay" : "3V–6V DC Driven via Relay",
      voltageMinV: is12v ? 11 : 3,
      voltageMaxV: is12v ? 12.6 : 6,
      idleCurrentMa: 0,
      peakCurrentMa: is12v ? 950 : 420,
      weightGrams: is12v ? 140 : 48,
      interfaces: ["Relay Switched Rail"],
      summary: is12v
        ? "High-torque electro-mechanical lock / valve controlled through relay contact"
        : "Submersible micro centrifugal pump (120 L/H) for automated plant irrigation",
      isHighCurrentLoad: true,
    }
  }

  // Chassis & Frames
  if (s.includes("frame") || s.includes("chassis") || s.includes("suspension kit")) {
    const isDroneFrame = s.includes("drone frame") || s.includes("f550")
    return {
      voltageLabel: "Mechanical Frame",
      voltageMinV: 0,
      voltageMaxV: 0,
      idleCurrentMa: 0,
      peakCurrentMa: 0,
      weightGrams: isDroneFrame ? 390 : s.includes("4wd") ? 280 : 190,
      interfaces: ["M3 Standoffs & Mounts"],
      summary: isDroneFrame
        ? "Rigid airframe with integrated PCB distribution & landing skid mount"
        : "Pre-drilled rover deck with motor brackets and caster/4WD geometry",
    }
  }
  if (s.includes("wheel")) {
    return {
      voltageLabel: "Mechanical Drive",
      voltageMinV: 0,
      voltageMaxV: 0,
      idleCurrentMa: 0,
      peakCurrentMa: 0,
      weightGrams: 32,
      interfaces: ["BO / Mecanum Shaft Coupling"],
      summary: "High-traction robotics drive wheel",
    }
  }

  // Displays & Buzzers
  if (s.includes("oled") || s.includes("lcd") || s.includes("tft") || s.includes("7 segment")) {
    return {
      voltageLabel: "3.3V–5V I2C / SPI",
      voltageMinV: 3.3,
      voltageMaxV: 5,
      idleCurrentMa: 18,
      peakCurrentMa: 45,
      weightGrams: s.includes("16") || s.includes("20") ? 36 : 8,
      interfaces: ["I2C (0x3C / 0x27)", "SDA / SCL"],
      summary: "Live alphanumeric / graphical telemetry display over 2-wire I2C bus",
    }
  }
  if (s.includes("buzzer")) {
    return {
      voltageLabel: s.includes("12v") ? "9V–12V Alarm" : "3.3V–5V Digital",
      voltageMinV: 3.3,
      voltageMaxV: 12,
      idleCurrentMa: 2,
      peakCurrentMa: 30,
      weightGrams: 6,
      interfaces: ["PWM / Digital Pin"],
      summary: "Audible piezoelectric alarm transducer for threshold alerts",
    }
  }

  // Sensors
  if (s.includes("ultrasonic") || s.includes("hc-sr04") || s.includes("vl53l0x")) {
    return {
      voltageLabel: s.includes("vl53") ? "3.3V–5V I2C ToF" : "5V Trigger / Echo",
      voltageMinV: 3.3,
      voltageMaxV: 5,
      idleCurrentMa: 15,
      peakCurrentMa: 30,
      weightGrams: 9,
      interfaces: s.includes("vl53") ? ["I2C SDA/SCL"] : ["TRIG", "ECHO"],
      summary: "Non-contact distance measurement (2cm–400cm obstacle ranging)",
    }
  }
  if (s.includes("rfid") || s.includes("rc522")) {
    return {
      voltageLabel: "3.3V SPI Strict",
      voltageMinV: 3.0,
      voltageMaxV: 3.6,
      idleCurrentMa: 20,
      peakCurrentMa: 45,
      weightGrams: 11,
      interfaces: ["SPI (MOSI/MISO/SCK/SS)", "13.56MHz RF"],
      summary: "13.56MHz contactless MIFARE smartcard reader & authenticator",
    }
  }
  if (s.includes("dht") || s.includes("bme280") || s.includes("bmp") || s.includes("soil") || s.includes("mq") || s.includes("flame") || s.includes("pir") || s.includes("ldr") || s.includes("gps") || s.includes("mpu") || s.includes("ir ")) {
    return {
      voltageLabel: "3.3V–5V",
      voltageMinV: 3.3,
      voltageMaxV: 5.5,
      idleCurrentMa: s.includes("mq") ? 140 : 25,
      peakCurrentMa: s.includes("mq") ? 160 : 55,
      weightGrams: 10,
      interfaces: s.includes("mpu") || s.includes("bme") ? ["I2C SDA/SCL"] : s.includes("gps") ? ["UART TX/RX"] : ["Analog / Digital Pin"],
      summary: "Real-time environmental, motion, or gas sensing transducer",
    }
  }

  // Wiring / Passive / General fallback
  const fallbackWeight = roleHint === "wiring" ? 25 : 18
  return {
    voltageLabel: roleHint === "wiring" ? "Passive Bus" : "3.3V–5V DC",
    voltageMinV: 3.3,
    voltageMaxV: 5,
    idleCurrentMa: roleHint === "wiring" ? 0 : 12,
    peakCurrentMa: roleHint === "wiring" ? 0 : 35,
    weightGrams: fallbackWeight,
    interfaces: roleHint === "wiring" ? ["Breadboard / Dupont Bus"] : ["GPIO"],
    summary: product.description || "Robotics part from the Go RoBo catalogue",
  }
}

export const SIMULATOR_PRESETS: SimulatorProjectPreset[] = [
  {
    id: "autonomous-rover",
    simMode: "rover",
    title: "Autonomous Obstacle-Avoidance 4WD Rover",
    shortLabel: "Obstacle Rover",
    subtitle: "Ultrasonic servo scanner + L298N H-bridge + dual geared drive",
    badge: "Good First Build",
    badgeTone: "emerald",
    difficulty: "Beginner",
    buildTime: "2–3 Hours",
    description:
      "Build, tune obstacle thresholds in the live 2D arena, inspect auto-generated Arduino/ESP32 firmware, and order the parts pack.",
    slots: [
      {
        slotId: "rover-brain",
        role: "brain",
        roleLabel: "Controller / MCU",
        required: true,
        defaultQty: 1,
        matchTerms: ["Arduino Uno R3 ATmega328p", "ESP32 WROOM DEVIKIT"],
        preferredCategories: ["Arduino Boards", "ESP Boards & Shields"],
        pinHint: "Runs ultrasonic ping & steers L298N PWM pins",
      },
      {
        slotId: "rover-sensor",
        role: "sensor",
        roleLabel: "Distance Sensor",
        required: true,
        defaultQty: 1,
        matchTerms: ["HC-SR04 Ultrasonic sensor", "VL53L0X Time-of-Flight"],
        preferredCategories: ["Sensors & Modules"],
      },
      {
        slotId: "rover-turret",
        role: "actuator",
        roleLabel: "Scanner Turret Servo",
        defaultQty: 1,
        matchTerms: ["TowerPro SG90 180 Servo Motor"],
        preferredCategories: ["Motors & Actuators"],
        pinHint: "Sweeps the ultrasonic sensor left and right",
      },
      {
        slotId: "rover-driver",
        role: "driver",
        roleLabel: "Motor Driver Bridge",
        required: true,
        defaultQty: 1,
        matchTerms: ["L298N Dual H-Bridge Motor Driver Module", "L293D Motor Driver"],
        preferredCategories: ["Motor Driver & Shield"],
      },
      {
        slotId: "rover-motors",
        role: "actuator",
        roleLabel: "BO Geared Drive Motors",
        required: true,
        defaultQty: 2,
        matchTerms: ["BO Motor 100 RPM DC Gear Motor", "BO Motor 300 RPM"],
        preferredCategories: ["Motors & Actuators"],
        pinHint: "Left & Right channels wired to L298N OUT1–OUT4",
      },
      {
        slotId: "rover-chassis",
        role: "chassis",
        roleLabel: "Robot Chassis & Wheels",
        defaultQty: 1,
        matchTerms: ["4WD Robot Chassis Kit", "2WD Robot Chassis Kit"],
        preferredCategories: ["Robotic Kits"],
        pinHint: "Mechanical mounting deck with brackets",
      },
      {
        slotId: "rover-power",
        role: "power",
        roleLabel: "Rechargeable Battery Pack",
        required: true,
        defaultQty: 1,
        matchTerms: ["Combo - 2 Cell 18650 Rechargeable Li-ion Battery", "18650 Lithium Ion Battery 2200mah"],
        preferredCategories: ["Combo Products", "Power Supply & Converters"],
        pinHint: "7.4V to L298N +12V terminal; 5V out powers MCU",
      },
      {
        slotId: "rover-wiring",
        role: "wiring",
        roleLabel: "Jumper Wires",
        defaultQty: 1,
        matchTerms: ["Male to Female Jumper Wires - 40 PCS"],
        preferredCategories: ["Accesories & Cables"],
        pinHint: "Direct sensor-to-MCU and driver signal harnesses",
      },
    ],
  },
  {
    id: "fpv-drone",
    simMode: "drone",
    title: "Brushless Quadcopter UAV System",
    shortLabel: "Brushless Drone",
    subtitle: "Flight controller + 920KV brushless motors + 30A ESCs + 3S LiPo",
    badge: "UAV Powertrain",
    badgeTone: "sky",
    difficulty: "Pro Builder",
    buildTime: "4–6 Hours",
    description:
      "Test throttle curve, live rotor RPM, total thrust-to-weight ratio, and flight endurance before buying matched avionics, ESCs, props, and LiPo power.",
    slots: [
      {
        slotId: "drone-fc",
        role: "brain",
        roleLabel: "Flight Controller",
        required: true,
        defaultQty: 1,
        matchTerms: ["APM 2.8 Flight Controller", "Pixhawk 2.4.8 Flight Controller"],
        preferredCategories: ["Quadcopter & Drones"],
        pinHint: "Outputs M1–M4 PWM signals & reads IMU attitude",
      },
      {
        slotId: "drone-gps",
        role: "sensor",
        roleLabel: "GPS / Telemetry Sensor",
        defaultQty: 1,
        matchTerms: ["GPS NEO 6M with Patch Antenna", "gps pixhawk"],
        preferredCategories: ["Sensors & Modules", "Quadcopter & Drones"],
        pinHint: "GPS port of the flight controller, for position hold",
      },
      {
        slotId: "drone-esc",
        role: "driver",
        roleLabel: "30A Brushless ESCs",
        required: true,
        defaultQty: 4,
        matchTerms: ["30A Simonk ESC Brushless Motor Speed Controller"],
        preferredCategories: ["Quadcopter & Drones"],
        pinHint: "3-phase wires to BLDCs",
      },
      {
        slotId: "drone-motors",
        role: "actuator",
        roleLabel: "Brushless BLDC Motors",
        required: true,
        defaultQty: 4,
        matchTerms: ["1000KV BLDC Brushless Motor", "920KV 2212 BLDC Motor"],
        preferredCategories: ["Quadcopter & Drones"],
        pinHint: "4 corners (2 CW / 2 CCW rotation; swap 2 phase wires if reversed)",
      },
      {
        slotId: "drone-props",
        role: "actuator",
        roleLabel: "Propeller Sets",
        defaultQty: 2,
        matchTerms: ["10x4.5 Quadcopter Propeller Set"],
        preferredCategories: ["Quadcopter & Drones"],
        pinHint: "Match tractor blades to motor spin direction",
      },
      {
        slotId: "drone-frame",
        role: "chassis",
        roleLabel: "Multi-Rotor Frame",
        defaultQty: 1,
        matchTerms: ["F550 Drone Frame with landing gears"],
        preferredCategories: ["Quadcopter & Drones"],
        pinHint: "Built-in PDB bus & high clearance landing skids",
      },
      {
        slotId: "drone-battery",
        role: "power",
        roleLabel: "3S LiPo Flight Battery",
        required: true,
        defaultQty: 1,
        matchTerms: ["11.1V 2200mAh 3S LiPo Rechargeable Battery"],
        preferredCategories: ["Power Supply & Converters"],
        pinHint: "11.1V high-C discharge pack via XT60 main bus",
      },
      {
        slotId: "drone-xt60",
        role: "wiring",
        roleLabel: "XT60 Power Connectors",
        defaultQty: 1,
        matchTerms: ["XT60 Connector Set"],
        preferredCategories: ["Power Supply & Converters"],
        pinHint: "High-current battery lead harness",
      },
    ],
  },
  {
    id: "smart-garden",
    simMode: "garden",
    title: "ESP32 IoT Automated Smart Garden",
    shortLabel: "Smart Garden",
    subtitle: "Soil moisture + climate telemetry + opto-relay irrigation pump",
    badge: "IoT Favorite",
    badgeTone: "cyan",
    difficulty: "Beginner",
    buildTime: "1–2 Hours",
    description:
      "Simulate live soil moisture dry-out thresholds & temperature telemetry: trigger the 5V relay to activate irrigation and preview OLED dashboard readouts.",
    slots: [
      {
        slotId: "garden-mcu",
        role: "brain",
        roleLabel: "ESP32 Wi-Fi Brain",
        required: true,
        defaultQty: 1,
        matchTerms: ["ESP32 WROOM DEVIKIT V1 30 Pins", "NodeMCU ESP8266"],
        preferredCategories: ["ESP Boards & Shields"],
        pinHint: "Reads the soil & climate sensors and switches the pump relay",
      },
      {
        slotId: "garden-soil",
        role: "sensor",
        roleLabel: "Soil Moisture Sensor",
        required: true,
        defaultQty: 1,
        matchTerms: ["capacitive soil moisture V2.0", "Soil Moisture Sensor Module"],
        preferredCategories: ["Sensors & Modules"],
      },
      {
        slotId: "garden-temp",
        role: "sensor",
        roleLabel: "Climate Sensor (Temp/Hum)",
        defaultQty: 1,
        matchTerms: ["DHT11 Temperature and Humidity Sensor", "DHT 22 Temperature"],
        preferredCategories: ["Sensors & Modules"],
        pinHint: "10k pull-up resistor on DATA",
      },
      {
        slotId: "garden-relay",
        role: "driver",
        roleLabel: "5V Opto Relay Switch",
        required: true,
        defaultQty: 1,
        matchTerms: ["1 Channel 5V Relay Module"],
        preferredCategories: ["Relays"],
        pinHint: "COM/NO switches pump 5V rail",
      },
      {
        slotId: "garden-pump",
        role: "actuator",
        roleLabel: "Submersible Water Pump",
        required: true,
        defaultQty: 1,
        matchTerms: ["Mini Water Pump 3 to 6V Submersible"],
        preferredCategories: ["Motors & Actuators"],
        pinHint: "Switched through Relay NO terminal",
      },
      {
        slotId: "garden-oled",
        role: "display",
        roleLabel: "0.96\" OLED I2C Display",
        defaultQty: 1,
        matchTerms: ["0.96 Inch OLED Display Module"],
        preferredCategories: ["Display Board & LED"],
      },
      {
        slotId: "garden-power",
        role: "power",
        roleLabel: "Regulated 5V Supply",
        required: true,
        defaultQty: 1,
        matchTerms: ["5V 1A Power Adapter", "TP4056 Micro USB Lithium Battery Charging"],
        preferredCategories: ["Power Supply & Converters"],
        pinHint: "Provides clean 5V rail for ESP32, relay & pump",
      },
      {
        slotId: "garden-wiring",
        role: "wiring",
        roleLabel: "Breadboard & Wires",
        defaultQty: 1,
        matchTerms: ["Breadboard 400 Points"],
        preferredCategories: ["Accesories & Cables"],
        pinHint: "Common 5V/GND bus for sensors & display",
      },
    ],
  },
  {
    id: "ultrasonic-radar",
    simMode: "radar",
    title: "180° Sweeping Ultrasonic Sonar Radar",
    shortLabel: "Sonar Radar",
    subtitle: "Interactive 180° PPI sweep scope + servo gimbal + LCD & alarm",
    badge: "Visual STEM",
    badgeTone: "violet",
    difficulty: "Beginner",
    buildTime: "1–2 Hours",
    description:
      "Control sweep targets on a real-time 180° sonar PPI display while driving a TowerPro SG90 turret, 16x2 I2C LCD coordinate readout, and proximity alarm.",
    slots: [
      {
        slotId: "radar-mcu",
        role: "brain",
        roleLabel: "Arduino Controller",
        required: true,
        defaultQty: 1,
        matchTerms: ["Arduino Uno R3 ATmega328p", "Arduino Nano R3 CH340"],
        preferredCategories: ["Arduino Boards"],
        pinHint: "Coordinates servo angle sweep & echo pulse timing",
      },
      {
        slotId: "radar-sensor",
        role: "sensor",
        roleLabel: "Ultrasonic Sonar",
        required: true,
        defaultQty: 1,
        matchTerms: ["HC-SR04 Ultrasonic sensor"],
        preferredCategories: ["Sensors & Modules"],
      },
      {
        slotId: "radar-servo",
        role: "actuator",
        roleLabel: "180° Sweep Servo",
        required: true,
        defaultQty: 1,
        matchTerms: ["TowerPro SG90 180 Servo Motor"],
        preferredCategories: ["Motors & Actuators"],
        pinHint: "Sweeps 15°–165°",
      },
      {
        slotId: "radar-lcd",
        role: "display",
        roleLabel: "16x2 I2C LCD Readout",
        defaultQty: 1,
        matchTerms: ["LCD 16x2 with I2C Soldered Display", "0.96 Inch OLED Display Module"],
        preferredCategories: ["Display Board & LED"],
      },
      {
        slotId: "radar-buzzer",
        role: "display",
        roleLabel: "Piezo Proximity Buzzer",
        defaultQty: 1,
        matchTerms: ["Buzzer Small - 5V Piezo Beeper"],
        preferredCategories: ["Sensors & Modules"],
        pinHint: "Sounds when target < 30cm",
      },
      {
        slotId: "radar-power",
        role: "power",
        roleLabel: "Arduino USB / 9V Power",
        required: true,
        defaultQty: 1,
        matchTerms: ["Arduino 9V Battery Connector", "9V HW Battery"],
        preferredCategories: ["Accesories & Cables", "Power Supply & Converters"],
        pinHint: "Portable barrel power or USB host feed",
      },
      {
        slotId: "radar-wiring",
        role: "wiring",
        roleLabel: "Breadboard & Wires",
        defaultQty: 1,
        matchTerms: ["Male to Male Jumper Wires - 40 PCS"],
        preferredCategories: ["Accesories & Cables"],
        pinHint: "Connects servo, HC-SR04, LCD & piezo",
      },
    ],
  },
  {
    id: "rfid-door-lock",
    simMode: "lock",
    title: "RFID Smart Security Solenoid Door Lock",
    shortLabel: "RFID Door Lock",
    subtitle: "RC522 13.56MHz card auth + opto-relay + 12V electric bolt",
    badge: "Access Control",
    badgeTone: "amber",
    difficulty: "Intermediate",
    buildTime: "2–3 Hours",
    description:
      "Simulate Authorized vs Unauthorized RFID card scans, verify 3.3V SPI wiring & 12V-to-5V buck power regulation, and buy the complete access-control kit.",
    slots: [
      {
        slotId: "lock-mcu",
        role: "brain",
        roleLabel: "Controller Board",
        required: true,
        defaultQty: 1,
        matchTerms: ["Arduino Nano R3 CH340 Soldered", "Arduino Uno R3 ATmega328p"],
        preferredCategories: ["Arduino Boards"],
        pinHint: "Reads RC522 SPI UID & triggers relay latch timer",
      },
      {
        slotId: "lock-rfid",
        role: "sensor",
        roleLabel: "RC522 RFID Reader",
        required: true,
        defaultQty: 1,
        matchTerms: ["RC522 RFID Module for Arduino"],
        preferredCategories: ["Sensors & Modules"],
        pinHint: "3.3V ONLY!",
      },
      {
        slotId: "lock-cards",
        role: "sensor",
        roleLabel: "MIFARE 1K Keycards",
        defaultQty: 2,
        matchTerms: ["RC522 RFID Cards 13.56MHz MIFARE Classic 1K"],
        preferredCategories: ["Accesories & Cables"],
        pinHint: "Pre-authorized & guest 13.56MHz transponder cards",
      },
      {
        slotId: "lock-relay",
        role: "driver",
        roleLabel: "5V Relay Isolation Stage",
        required: true,
        defaultQty: 1,
        matchTerms: ["1 Channel 5V Relay Module"],
        preferredCategories: ["Relays"],
        pinHint: "Isolates 12V inductive solenoid coil",
      },
      {
        slotId: "lock-solenoid",
        role: "actuator",
        roleLabel: "12V Electric Solenoid Lock",
        required: true,
        defaultQty: 1,
        matchTerms: ["12V Electric Solenoid Lock"],
        preferredCategories: ["Sensors & Modules", "Motors & Actuators"],
        pinHint: "12V switched across Relay COM/NO with flyback protection",
      },
      {
        slotId: "lock-buzzer",
        role: "display",
        roleLabel: "Status Buzzer",
        defaultQty: 1,
        matchTerms: ["Buzzer Small - 5V Piezo Beeper"],
        preferredCategories: ["Sensors & Modules"],
        pinHint: "Short beep on grant, long beep on deny",
      },
      {
        slotId: "lock-buck",
        role: "power",
        roleLabel: "LM2596 12V➔5V Regulator",
        required: true,
        defaultQty: 1,
        matchTerms: ["LM2596 Buck Converter Module"],
        preferredCategories: ["Power Supply & Converters"],
        pinHint: "Steps 12V down to 5V. Check its output before you connect the controller",
      },
      {
        slotId: "lock-psu",
        role: "power",
        roleLabel: "12V 1A Power Adapter",
        required: true,
        defaultQty: 1,
        matchTerms: ["12V 1A Power Adapter Reliable DC Adaptor"],
        preferredCategories: ["Power Supply & Converters"],
        pinHint: "Drives 12V solenoid & buck converter input",
      },
    ],
  },
  {
    id: "custom-sandbox",
    simMode: "custom",
    title: "Custom Scratch Hardware Sandbox",
    shortLabel: "Custom Sandbox",
    subtitle: "Start with an MCU & breadboard — attach any parts from the catalogue",
    badge: "Open Workbench",
    badgeTone: "cyan",
    difficulty: "Intermediate",
    buildTime: "Your Design",
    description:
      "Design your own project from scratch using real Go RoBo catalog parts. Swap controllers, add any sensor, motor driver, display, or battery, test live I/O signals, and buy immediately.",
    slots: [
      {
        slotId: "custom-mcu",
        role: "brain",
        roleLabel: "Controller / MCU",
        required: true,
        defaultQty: 1,
        matchTerms: ["ESP32 WROOM DEVIKIT V1 30 Pins", "Arduino Uno R3 ATmega328p"],
        preferredCategories: ["ESP Boards & Shields", "Arduino Boards"],
        pinHint: "Primary logic & I/O controller",
      },
      {
        slotId: "custom-wiring",
        role: "wiring",
        roleLabel: "Prototyping Breadboard",
        defaultQty: 1,
        matchTerms: ["800 Point Solderless Breadboard"],
        preferredCategories: ["Accesories & Cables"],
        pinHint: "Full-size 800-point prototyping canvas",
      },
      {
        slotId: "custom-wires",
        role: "wiring",
        roleLabel: "All-Type Jumper Kit",
        defaultQty: 1,
        matchTerms: ["Combo - Jumper Wires All Types"],
        preferredCategories: ["Combo Products", "Accesories & Cables"],
        pinHint: "M-M, M-F, and F-F breadboard interconnects",
      },
    ],
  },
]

export function buildProjectFromPreset(
  preset: SimulatorProjectPreset,
  catalog: Product[]
): ResolvedBuildComponent[] {
  const result: ResolvedBuildComponent[] = []
  preset.slots.forEach((slot, idx) => {
    const product = resolveCatalogProduct(catalog, slot.matchTerms, slot.preferredCategories)
    if (!product) return
    result.push({
      instanceId: `${slot.slotId}-${product.id}-${idx}`,
      slotId: slot.slotId,
      role: slot.role,
      roleLabel: slot.roleLabel,
      product,
      qty: slot.defaultQty,
      spec: inferComponentSpec(product, slot.role),
      pinHint: slot.pinHint ?? "",
    })
  })
  return result
}

export function inferRoleFromProduct(product: Product): SlotRole {
  if (classifyControllerIdentity(product)) {
    return "brain"
  }
  const s = normalizeCatalogText(`${product.name} ${product.category}`)
  if (
    s.includes("l298n") ||
    s.includes("l293d") ||
    s.includes("driver") ||
    s.includes("esc") ||
    s.includes("relay") ||
    s.includes("pca9685") ||
    s.includes("mosfet")
  ) {
    return "driver"
  }
  if (
    s.includes("battery") ||
    s.includes("lipo") ||
    s.includes("18650") ||
    s.includes("adaptor") ||
    s.includes("adapter") ||
    s.includes("buck") ||
    s.includes("boost") ||
    s.includes("tp4056") ||
    s.includes("bms") ||
    s.includes("solar")
  ) {
    return "power"
  }
  if (
    s.includes("motor") ||
    s.includes("servo") ||
    s.includes("pump") ||
    s.includes("solenoid") ||
    s.includes("propeller") ||
    s.includes("actuator")
  ) {
    return "actuator"
  }
  if (s.includes("chassis") || s.includes("frame") || s.includes("wheel") || s.includes("suspension")) {
    return "chassis"
  }
  if (s.includes("oled") || s.includes("lcd") || s.includes("tft") || s.includes("display") || s.includes("buzzer") || s.includes("led")) {
    return "display"
  }
  if (s.includes("breadboard") || s.includes("jumper") || s.includes("wire") || s.includes("cable") || s.includes("connector") || s.includes("xt60")) {
    return "wiring"
  }
  return "sensor"
}

export function analyzeProjectBuild(
  components: ResolvedBuildComponent[],
  simMode: SimulationMode
): EngineeringAnalysis {
  let totalCost = 0
  let totalUnits = 0
  let totalWeightGrams = 0
  let idleCurrentMa = 0
  let peakCurrentMa = 0
  let totalThrustGrams = 0
  let bldcMotorCount = 0
  let escChannelCapacity = 0
  let propUnitCount = 0

  let hasMcu = false
  let hasPowerSource = false
  let hasHighCurrentLoad = false
  let hasDriverOrRelay = false
  let hasVoltageRegulator = false
  let hasWiring = false
  let has12VLoadOrSupply = false
  let has5vElectronics = false
  let totalBatteryMah = 0
  let batteryNominalV = 5

  for (const c of components) {
    const qty = Math.max(1, c.qty)
    totalCost += c.product.price * qty
    totalUnits += qty
    totalWeightGrams += c.spec.weightGrams * qty
    idleCurrentMa += c.spec.idleCurrentMa * qty
    peakCurrentMa += c.spec.peakCurrentMa * qty

    if (c.spec.isMcuOrFc || c.role === "brain") {
      hasMcu = true
      has5vElectronics = true
    }
    if (c.role === "sensor" || c.role === "display") {
      has5vElectronics = true
    }
    if (c.spec.isPowerSource) {
      hasPowerSource = true
      totalBatteryMah += c.spec.batteryCapacityMah || 0
      if (c.spec.nominalVoltageV && c.spec.nominalVoltageV > batteryNominalV) {
        batteryNominalV = c.spec.nominalVoltageV
      }
      if ((c.spec.nominalVoltageV || 0) >= 11) {
        has12VLoadOrSupply = true
      }
    }
    if (c.spec.isVoltageRegulator) {
      hasVoltageRegulator = true
    }
    if (c.spec.isHighCurrentLoad) {
      hasHighCurrentLoad = true
    }
    if (c.spec.isDriverOrRelay || c.role === "driver") {
      hasDriverOrRelay = true
    }
    if (c.role === "wiring") {
      hasWiring = true
    }
    if (c.spec.nominalVoltageV === undefined && c.spec.voltageMaxV >= 11 && c.spec.voltageMinV >= 9) {
      has12VLoadOrSupply = true
    }

    const nameNorm = normalizeCatalogText(c.product.name)
    if (c.spec.thrustGramsPerUnit) {
      totalThrustGrams += c.spec.thrustGramsPerUnit * qty
      bldcMotorCount += qty
    }
    if (nameNorm.includes("esc")) {
      escChannelCapacity += nameNorm.includes("4 in 1") || nameNorm.includes("4-in-1") ? 4 * qty : qty
    }
    if (nameNorm.includes("propeller")) {
      // Packaged sets typically hold 2 or 4 blades
      propUnitCount += qty * 2
    }
  }

  const effectiveVoltageV = hasPowerSource ? batteryNominalV : 5
  const peakPowerWatts = Math.round(((peakCurrentMa / 1000) * effectiveVoltageV) * 10) / 10

  // Estimate battery runtime at realistic ~45% duty load
  const avgLoadMa = Math.max(80, Math.round(idleCurrentMa + (peakCurrentMa - idleCurrentMa) * 0.4))
  const estimatedRuntimeMins =
    hasPowerSource && totalBatteryMah > 0
      ? Math.max(4, Math.min(480, Math.round((totalBatteryMah * 0.85 / avgLoadMa) * 60)))
      : null

  const thrustToWeightRatio =
    simMode === "drone" && totalWeightGrams > 0 && totalThrustGrams > 0
      ? Math.round((totalThrustGrams / totalWeightGrams) * 100) / 100
      : null

  const diagnostics: DiagnosticIssue[] = []
  let penalty = 0

  if (!hasMcu) {
    penalty += 30
    diagnostics.push({
      id: "missing-mcu",
      severity: "error",
      title: "Missing Microcontroller or Flight Controller",
      detail: "Add an ESP32, Arduino Uno/Nano, or Flight Controller to execute your project logic.",
      fixAction: {
        label: "+ Add ESP32 WROOM DevKit",
        targetRole: "brain",
        roleLabel: "Controller / MCU",
        matchTerms: ["ESP32 WROOM DEVIKIT V1 30 Pins", "Arduino Uno R3"],
        preferredCategories: ["ESP Boards & Shields", "Arduino Boards"],
        defaultQty: 1,
        pinHint: "Main Wi-Fi + BLE dual-core controller",
      },
    })
  }

  if (hasHighCurrentLoad && !hasDriverOrRelay) {
    penalty += 28
    const isDroneMotor = bldcMotorCount > 0 || simMode === "drone"
    diagnostics.push({
      id: "missing-driver",
      severity: "error",
      title: isDroneMotor ? "Brushless Motors Need ESC Controllers" : "Motors / Coils Need a Driver or Relay Stage",
      detail: isDroneMotor
        ? "BLDC motors cannot run directly from flight controller pins — add 30A ESCs."
        : "Connecting motors, pumps, or solenoid locks directly to MCU pins will damage GPIO silicon. Insert an L298N driver or 5V Relay.",
      fixAction: isDroneMotor
        ? {
            label: "+ Add 30A SimonK ESC (x4)",
            targetRole: "driver",
            roleLabel: "Brushless ESC",
            matchTerms: ["30A Simonk ESC Brushless Motor Speed Controller"],
            preferredCategories: ["Quadcopter & Drones"],
            defaultQty: 4,
            pinHint: "Flight controller PWM throttle -> BLDC 3-phase leads",
          }
        : simMode === "garden" || simMode === "lock"
          ? {
              label: "+ Add 1-Channel 5V Relay",
              targetRole: "driver",
              roleLabel: "5V Relay Module",
              matchTerms: ["1 Channel 5V Relay Module"],
              preferredCategories: ["Relays"],
              defaultQty: 1,
              pinHint: "MCU GPIO triggers opto-isolated pump/solenoid load",
            }
          : {
              label: "+ Add L298N Dual Motor Driver",
              targetRole: "driver",
              roleLabel: "Motor Driver Bridge",
              matchTerms: ["L298N Dual H-Bridge Motor Driver Module"],
              preferredCategories: ["Motor Driver & Shield"],
              defaultQty: 1,
              pinHint: "Isolates motor inductive loads from MCU GPIO",
            },
    })
  }

  if (!hasPowerSource && components.length > 0) {
    penalty += 18
    diagnostics.push({
      id: "missing-power",
      severity: "warning",
      title: "No Dedicated Power Supply Attached",
      detail: "Add a battery pack or regulated DC adapter for untethered operation outside USB.",
      fixAction:
        simMode === "drone"
          ? {
              label: "+ Add 11.1V 3S LiPo Pack",
              targetRole: "power",
              roleLabel: "3S LiPo Flight Battery",
              matchTerms: ["11.1V 2200mAh 3S LiPo Rechargeable Battery"],
              preferredCategories: ["Power Supply & Converters"],
              defaultQty: 1,
              pinHint: "Main 11.1V 3S flight battery",
            }
          : {
              label: "+ Add 2-Cell 18650 Battery Combo",
              targetRole: "power",
              roleLabel: "Rechargeable Battery Pack",
              matchTerms: ["Combo - 2 Cell 18650 Rechargeable Li-ion Battery", "5V 1A Power Adapter"],
              preferredCategories: ["Combo Products", "Power Supply & Converters"],
              defaultQty: 1,
              pinHint: "7.4V Li-ion dual cell supply + holder",
            },
    })
  }

  if (has12VLoadOrSupply && has5vElectronics && !hasVoltageRegulator && simMode !== "drone") {
    // Note: L298N includes an onboard 5V regulator jumper up to 12V, so only flag as a gentle notice if >12V or solenoid
    const hasRelayOnly = components.some((c) => normalizeCatalogText(c.product.name).includes("solenoid"))
    if (hasRelayOnly) {
      penalty += 12
      diagnostics.push({
        id: "step-down-needed",
        severity: "warning",
        title: "12V Supply Needs 5V Buck Regulation for MCU Logic",
        detail: "Use an LM2596 buck converter to step 12V cleanly down to 5V for Arduino/ESP32 & relay coils.",
        fixAction: {
          label: "+ Add LM2596 Buck Converter",
          targetRole: "power",
          roleLabel: "Step-Down Regulator",
          matchTerms: ["LM2596 Buck Converter Module"],
          preferredCategories: ["Power Supply & Converters"],
          defaultQty: 1,
          pinHint: "12V IN -> Regulated 5V OUT to MCU & Sensors",
        },
      })
    }
  }

  if (simMode === "drone" && bldcMotorCount > 0) {
    if (escChannelCapacity > 0 && escChannelCapacity < bldcMotorCount) {
      penalty += 15
      diagnostics.push({
        id: "esc-mismatch",
        severity: "warning",
        title: `ESC Count (${escChannelCapacity}) < Motors (${bldcMotorCount})`,
        detail: "Each brushless motor requires an independent ESC channel.",
      })
    }
    if (propUnitCount === 0) {
      penalty += 10
      diagnostics.push({
        id: "missing-props",
        severity: "warning",
        title: "Propeller Blades Missing",
        detail: "Add matched CW/CCW 10x4.5 quadcopter propellers for lift.",
        fixAction: {
          label: "+ Add 10x4.5 Propellers (2 Sets)",
          targetRole: "actuator",
          roleLabel: "Propeller Sets",
          matchTerms: ["10x4.5 Quadcopter Propeller Set"],
          preferredCategories: ["Quadcopter & Drones"],
          defaultQty: 2,
          pinHint: "Balanced CW/CCW lift blades",
        },
      })
    }
    if (thrustToWeightRatio !== null && thrustToWeightRatio < 1.6) {
      penalty += 12
      diagnostics.push({
        id: "low-twr",
        severity: "warning",
        title: `Low Thrust-to-Weight Ratio (${thrustToWeightRatio}:1)`,
        detail: "For stable hover and agile climb, aim for >= 2.0:1 total thrust vs all-up weight.",
      })
    }
  }

  if (!hasWiring && components.length >= 2) {
    penalty += 5
    diagnostics.push({
      id: "add-wires",
      severity: "warning",
      title: "Wiring & Breadboard Interconnects Optional",
      detail: "Make sure you have jumper wires on your bench or add a 40-piece pack directly.",
      fixAction: {
        label: "+ Add Jumper Wires (40 PCS)",
        targetRole: "wiring",
        roleLabel: "Jumper Wires",
        matchTerms: ["Male to Female Jumper Wires - 40 PCS"],
        preferredCategories: ["Accesories & Cables"],
        defaultQty: 1,
        pinHint: "Interconnects sensors, drivers & MCU headers",
      },
    })
  }

  const outOfStockItems = components.filter((c) => !c.product.inStock)
  if (outOfStockItems.length > 0) {
    penalty += 10
    diagnostics.push({
      id: "out-of-stock",
      severity: "warning",
      title: `${outOfStockItems.length} Selected Part${outOfStockItems.length > 1 ? "s" : ""} Currently Unavailable`,
      detail: `Use "Swap Part" on ${outOfStockItems[0].product.name} to substitute an available alternative.`,
    })
  }

  for (const { penalty: cost, ...issue } of pinIssues(simMode, components)) {
    // A door lock without its converter has been told so already.
    if (issue.id === "converter-needed" && diagnostics.some((d) => d.id === "step-down-needed")) continue
    penalty += cost
    diagnostics.push(issue)
  }

  if (diagnostics.length === 0 && components.length > 0) {
    diagnostics.push({
      id: "all-clear",
      severity: "ok",
      title: "Circuit Architecture Verified",
      detail: "Logic levels, driver isolation, power rails, and interconnects look balanced and ready to build.",
    })
  }

  const healthScore = Math.max(15, Math.min(100, 100 - penalty))

  return {
    totalCost,
    totalUnits,
    totalWeightGrams,
    idleCurrentMa,
    peakCurrentMa,
    peakPowerWatts,
    estimatedRuntimeMins,
    thrustToWeightRatio,
    estimatedThrustGrams: totalThrustGrams > 0 ? totalThrustGrams : null,
    batteryNominalV: hasPowerSource ? batteryNominalV : null,
    diagnostics,
    healthScore,
  }
}

/** RFID cards and tags carry the reader's name, but have no wires. */
const isKeyCard = (name: string) => /\b(cards?|tags?|fobs?)\b/.test(name) && !/\b(module|reader)\b/.test(name)

const plainName = (product: Product) => product.name.replace(/&#215;|&times;/gi, "×").replace(/&#8243;|&Prime;/gi, '"').replace(/&amp;/gi, "&")
const shortName = (c: ResolvedBuildComponent) => plainName(c.product).split(" ").slice(0, 3).join(" ")

/** The board of a kit. A kit without a controller is shown for an Arduino Uno. */
function boardIn(components: readonly ResolvedBuildComponent[]): Board {
  const mcu = components.find((c) => c.role === "brain")
  return mcu ? boardOf(mcu.product.name, classifyControllerIdentity(mcu.product)) : boardOf("Arduino Uno", "arduino")
}

type Hookup = Omit<PinConnection, "fromModule" | "fromPin" | "wireCount"> & {
  wires: readonly Wire[]
  /** What the controller must offer, for a board whose pins we do not know. */
  needs: string
}

/** How a part is wired to a controller. Undefined for a part that is not. */
function hookupOf(c: ResolvedBuildComponent, simMode: SimulationMode, is3v3: boolean): Hookup | undefined {
  if (c.role === "brain" || c.role === "power" || c.role === "chassis" || c.role === "wiring") return undefined
  const n = normalizeCatalogText(c.product.name)

  if (n.includes("ultrasonic") || n.includes("hc-sr04")) {
    return {
      wires: ["trig", "echo"],
      needs: "2 digital pins",
      toModule: "HC-SR04 Ultrasonic",
      toPin: "TRIG / ECHO",
      bus: "GPIO",
      voltage: is3v3 ? "5V VCC (1k/2k divider on ECHO)" : "5V TTL",
      note: "Triggers 10µs pulse and measures echo travel duration",
    }
  }
  if (n.includes("vl53") || n.includes("oled") || n.includes("lcd") || n.includes("mpu") || n.includes("bme280")) {
    return {
      wires: ["sda", "scl"],
      needs: "SDA / SCL pins",
      toModule: shortName(c),
      toPin: "SDA / SCL",
      bus: "I2C",
      voltage: "3.3V / 5V",
      note: "Shared 2-wire I2C bus (unique device addresses)",
    }
  }
  if ((n.includes("rfid") || n.includes("rc522")) && !isKeyCard(n)) {
    return {
      wires: ["ss", "sck", "mosi", "miso", "rst"],
      needs: "SPI pins + 2 digital pins",
      toModule: "RC522 RFID Reader",
      toPin: "SDA, SCK, MOSI, MISO, RST",
      bus: "SPI",
      voltage: "3.3V STRICT",
      note: "Connect RC522 VCC ONLY to 3.3V pin (never 5V)",
    }
  }
  if (n.includes("soil")) {
    return {
      wires: ["soil"],
      needs: "1 analog pin",
      toModule: "Soil Moisture Sensor",
      toPin: "AOUT",
      bus: "ANALOG",
      voltage: "3.3V–5V",
      note: "Continuous volumetric soil moisture analog sampling",
    }
  }
  if (n.includes("dht")) {
    return {
      wires: ["dht"],
      needs: "1 digital pin",
      toModule: shortName(c),
      toPin: "DATA",
      bus: "GPIO",
      voltage: "3.3V–5V",
      note: "Single-wire digital temperature & humidity bus",
    }
  }
  if (n.includes("mq")) {
    return {
      wires: ["gas"],
      needs: "1 analog pin",
      toModule: shortName(c),
      toPin: "AOUT",
      bus: "ANALOG",
      voltage: "5V Heater + ADC",
      note: "Measures smoke / LPG gas PPM concentration",
    }
  }
  if (n.includes("l298n") || n.includes("l293d") || n.includes("tb6612")) {
    return {
      wires: ["in1", "in2", "in3", "in4", "ena", "enb"],
      needs: "4 digital pins + 2 PWM pins",
      toModule: shortName(c),
      toPin: "IN1–IN4, ENA, ENB",
      bus: "PWM",
      voltage: "5V Logic · Motor V+",
      note: "Directional H-bridge control & PWM speed modulation",
    }
  }
  if (n.includes("relay")) {
    return {
      wires: ["relay"],
      needs: "1 digital pin",
      toModule: shortName(c),
      toPin: "IN Signal",
      bus: "GPIO",
      voltage: "5V",
      note: "Switches Pump / Solenoid / Fan via COM & NO contacts",
    }
  }
  if (n.includes("servo") || n.includes("esc")) {
    const isDrone = simMode === "drone"
    return {
      wires: isDrone ? ["m1", "m2", "m3", "m4"] : ["servo"],
      needs: isDrone ? "4 PWM pins" : "1 PWM pin",
      toModule: shortName(c),
      toPin: "PWM Signal Wire",
      bus: "PWM",
      voltage: "50Hz–400Hz PWM",
      note: isDrone ? "Throttle control bus to brushless ESCs" : "Angular position control (0°–180°)",
    }
  }
  if (n.includes("buzzer")) {
    return {
      wires: ["buzzer"],
      needs: "1 digital pin",
      toModule: "Piezo Buzzer",
      toPin: "+ Signal",
      bus: "GPIO",
      voltage: "3.3V–5V",
      note: "Audible tone / alert trigger",
    }
  }
  if (n.includes("gps")) {
    return {
      wires: [],
      needs: "UART RX / TX",
      toModule: "GPS NEO-6M",
      toPin: "TX / RX",
      bus: "UART",
      voltage: "3.3V–5V",
      note: "9600–38400 baud NMEA / UBX satellite coordinates",
    }
  }
  return undefined
}

const NO_FREE_PIN = "No free pin"

/** The controller's end of a part's wires. */
function controllerEnd(board: Board, { wires, needs, bus }: Hookup): string {
  if (board.kind === "computer") return "via an Arduino or ESP32"
  if (wires.length === 0) return needs
  if (board.kind === "known") return pinNames(board, wires, wires.length === 2 ? " / " : ", ") ?? NO_FREE_PIN
  if (board.kind === "flight") return wires.includes("m1") ? "M1 / M2 / M3 / M4" : bus === "I2C" ? "I2C port" : "See its manual"
  return needs
}

const hasL298n = (components: readonly ResolvedBuildComponent[]) => components.some((c) => normalizeCatalogText(c.product.name).includes("l298n"))
const CONVERTER_FIRST = "Converter first"

/** Where the supply goes on the controller. `driverGives5V`: the kit has an L298N, which has a 5 V output. */
function supplyEnd(board: Board, supplyV: number | undefined, driverGives5V: boolean): Pick<PinConnection, "toPin" | "note"> {
  if (board.kind === "flight") return { toPin: "Power port", note: "Through a power module. Never connect the battery straight to the board" }
  if (board.kind === "computer") return { toPin: "Its own power input", note: "Use the power supply that the maker names" }
  const volts = supplyV ?? 0
  if (volts >= 4.5 && volts <= 5.5) return { toPin: `${board.kind === "known" ? board.power5v : "5V"} / GND`, note: "Primary power distribution rail" }
  if (board.kind === "known" && board.vin && volts >= 7 && volts <= 12) return { toPin: "VIN / GND", note: "Primary power distribution rail" }
  return {
    toPin: CONVERTER_FIRST,
    note: `${board.kind === "known" ? "This board takes" : "Most boards take"} 5V. Use a converter${driverGives5V ? ", or the 5V output of the L298N" : ""}`,
  }
}

export function generatePinoutConnections(
  simMode: SimulationMode,
  components: ResolvedBuildComponent[]
): PinConnection[] {
  const mcu = components.find((c) => c.role === "brain")
  const mcuName = mcu ? shortName(mcu) : "Microcontroller"
  const board = boardIn(components)
  const rows: PinConnection[] = []

  const powerSrc = components.find((c) => c.role !== "brain" && c.spec.isPowerSource)
  const buck = components.find((c) => c.role !== "brain" && c.spec.isVoltageRegulator)
  if (powerSrc && buck) {
    rows.push({
      fromModule: shortName(powerSrc),
      fromPin: "+V / GND",
      toModule: shortName(buck),
      toPin: "IN+ / IN-",
      bus: "POWER",
      voltage: powerSrc.spec.voltageLabel,
      note: "Steps battery/adapter pack down safely to 5V regulated logic rail",
      wireCount: 2,
    })
  }
  if (buck) {
    const end = supplyEnd(board, 5, false)
    rows.push({
      fromModule: shortName(buck),
      fromPin: "OUT+ / OUT-",
      toModule: mcuName,
      toPin: end.toPin,
      bus: "POWER",
      voltage: "5.0V",
      note:
        board.kind === "flight" || board.kind === "computer"
          ? end.note
          : fixedOutputV(buck.product)
            ? "Clean regulated power rail shared with sensors"
            : "If the output is adjustable, set it to 5V before you connect the controller",
      wireCount: 2,
    })
  } else if (powerSrc) {
    rows.push({
      fromModule: shortName(powerSrc),
      fromPin: "VCC / GND",
      toModule: mcuName,
      bus: "POWER",
      voltage: powerSrc.spec.voltageLabel,
      wireCount: 2,
      ...supplyEnd(board, powerSrc.spec.nominalVoltageV, hasL298n(components)),
    })
  }

  for (const c of components) {
    const hookup = hookupOf(c, simMode, mcu?.spec.logicLevelV === 3.3)
    if (!hookup) continue
    const { toModule, toPin, bus, voltage } = hookup
    const ownBus = bus === "I2C" && board.kind === "known" && board.ownBus
    const note = ownBus ? `Start the bus with Wire.begin(${board.pins.sda}, ${board.pins.scl})` : hookup.note
    rows.push({ fromModule: mcuName, fromPin: controllerEnd(board, hookup), toModule, toPin, bus, voltage, note, wireCount: hookup.wires.length || 2 }) // A GPS has no wire in the table: TX and RX.
  }

  return rows
}

/** Why this kit's program can't run on its controller. Undefined when it can. */
function noProgramReason(board: Board, simMode: SimulationMode): string | undefined {
  if (board.kind === "computer") return "is a small computer. It runs Linux and can't run an Arduino sketch."
  if (board.kind === "flight" && simMode !== "drone") return "is a flight controller. It runs its own firmware and can't run this sketch."
  if (board.kind === "known" && PROGRAM_WIRES[simMode]?.some((w) => !board.pins[w])) return "has too few free pins for this kit."
  return undefined
}

/** What is wrong between the controller and the parts of a kit. */
function pinIssues(simMode: SimulationMode, components: readonly ResolvedBuildComponent[]): (DiagnosticIssue & { penalty: number })[] {
  const mcu = components.find((c) => c.role === "brain")
  if (!mcu) return []
  const board = boardIn(components)
  const reason = noProgramReason(board, simMode)
  const warn = (id: string, penalty: number, title: string, detail: string) => ({ id, severity: "warning" as const, title, detail, penalty })
  const swap = 'Use "Swap Part" on the controller to choose an ESP32 DevKit or an Arduino Uno.'

  if (board.kind === "computer" || (board.kind === "flight" && reason)) {
    return [warn("no-sketch-board", 15, "This Controller Can't Run the Arduino Program", `${shortName(mcu)} ${reason} Let an Arduino or ESP32 read the sensors and drive the motors. ${swap}`)]
  }
  const issues: (DiagnosticIssue & { penalty: number })[] = []
  const supply = components.find((c) => c.role !== "brain" && c.spec.isPowerSource)
  if (generatePinoutConnections(simMode, [...components]).some((r) => r.toPin === CONVERTER_FIRST) && !hasL298n(components) && (supply?.spec.nominalVoltageV ?? 0) > 5.5) {
    issues.push({
      ...warn("converter-needed", 12, "This Controller Needs a 5V Converter", `${shortName(supply!)} gives more than the 5V that the controller takes. Put a step-down converter between them.`),
      fixAction: {
        label: "+ Add LM2596 Buck Converter",
        targetRole: "power",
        roleLabel: "Step-Down Regulator",
        matchTerms: ["LM2596 Buck Converter Module"],
        preferredCategories: ["Power Supply & Converters"],
        defaultQty: 1,
        pinHint: "Steps the supply down to 5V. Check its output before you connect the controller",
      },
    })
  }
  const hookups = components.flatMap((c) => {
    const hookup = hookupOf(c, simMode, false)
    return hookup && hookup.wires.length > 0 ? [{ part: c, hookup }] : []
  })
  if (board.kind === "unknown" && hookups.length > 0) {
    issues.push(warn("unknown-pins", 5, "No Pin Numbers for This Controller", "The pinout table says which kind of pin each wire needs. Look up the numbers in the maker's pin drawing."))
  }
  if (board.kind !== "known") return issues

  if (reason || hookups.some(({ hookup }) => hookup.wires.some((w) => !board.pins[w]))) {
    issues.push(warn("too-few-pins", 20, "Too Few Free Pins on This Controller", `${shortName(mcu)} can't connect every part of this kit. ${swap}`))
  }
  const users = new Map<string, { part: ResolvedBuildComponent; bus: PinConnection["bus"] }[]>()
  for (const { part, hookup } of hookups) {
    for (const pin of new Set(hookup.wires.map((w) => board.pins[w]))) {
      if (pin) users.set(pin, [...(users.get(pin) ?? []), { part, bus: hookup.bus }])
    }
  }
  const shared = [...users].filter(([, by]) => by.length > 1 && by.some((u) => u.bus !== "I2C"))
  if (shared.length > 0) {
    const [[, by]] = shared
    const pins = shared.map(([pin]) => (/^\d/.test(pin) ? board.prefix + pin : pin)).join(", ")
    issues.push(warn("shared-pins", 10, "Two Parts Want the Same Pin", `${pins}: ${by.map((u) => shortName(u.part)).join(" and ")}. Move one to a free pin, on the board and in the program.`))
  }
  return issues
}

/** The pin list's row for one part. Undefined for a part with no wire to the controller. */
export function pinRow(
  brain: ResolvedBuildComponent,
  part: ResolvedBuildComponent,
  simMode: SimulationMode
): PinConnection | undefined {
  return generatePinoutConnections(simMode, [brain, part])[0]
}

/** What the parts list says about a part: its pins as in the pin list for the kit's controller, then the advice. */
export function pinLabel(
  part: ResolvedBuildComponent,
  kit: readonly ResolvedBuildComponent[],
  simMode: SimulationMode
): string {
  const brain = kit.find((c) => c.role === "brain")
  const row = brain && part.role !== "power" ? pinRow(brain, part, simMode) : undefined
  return [row && `${row.toPin} -> ${row.fromPin}`, part.pinHint].filter(Boolean).join(" · ") || ROLE_META[part.role].defaultPinHint
}

/** Puts another product in a part's place. The advice stays only if the new one is of the same kind: wrong advice is worse than none. */
export function swapPart(part: ResolvedBuildComponent, product: Product, simMode: SimulationMode): ResolvedBuildComponent {
  const next = { ...part, product, spec: inferComponentSpec(product, part.role) }
  const kind = (c: ResolvedBuildComponent) =>
    c.role === "brain"
      ? String(c.spec.isMcuOrFc)
      : [generatePinoutConnections(simMode, [c])[0]?.toPin, c.spec.voltageLabel, ...c.spec.interfaces].join("|")
  return kind(part) === kind(next) ? next : { ...next, pinHint: "" }
}

/** The advice for a part of a saved build. Older ones hold labels with pins typed in, some of them wrong. */
export function savedPinNote(slotId: string, saved: string): string {
  const slot = SIMULATOR_PRESETS.flatMap((p) => p.slots).find((s) => s.slotId === slotId)
  return saved && slot ? (slot.pinHint ?? "") : saved
}

export function generateArduinoFirmware(
  title: string,
  simMode: SimulationMode,
  components: ResolvedBuildComponent[]
): string {
  const mcu = components.find((c) => c.role === "brain")
  const mcuName = mcu ? plainName(mcu.product) : "Arduino Uno"
  const board = boardIn(components)
  const reason = noProgramReason(board, simMode)
  if (reason) {
    return `// Go RoBo Simulator
// Project: ${title}
// ${mcuName} ${reason}
// Use an Arduino Uno or an ESP32 DevKit for the sensors and motors.
// Swap the controller for one of those to see its pins and its program.`
  }

  // A flight controller keeps its firmware, so its motors are tested from an Arduino Uno.
  const target = board.kind === "known" ? board : board.kind === "flight" ? BOARDS.uno : undefined
  const pin = (wire: Wire) => target?.pins[wire] ?? "YOUR_PIN"
  const isEsp32 = target ? target.prefix === "GPIO " : !!mcu && !!classifyControllerIdentity(mcu.product)?.startsWith("esp32")
  const servoInclude = isEsp32 ? "#include <ESP32Servo.h>" : "#include <Servo.h>"
  const partsComment = [
    ...(board.kind === "flight" ? ["// Runs on a separate Arduino Uno, to test the motors on the bench. The flight controller keeps its own firmware."] : []),
    ...(target
      ? [`// Board in the Arduino IDE: ${target.ide}`]
      : ["// We have no pin numbers for this board. Replace each YOUR_PIN with a free pin from the maker's pin drawing."]),
    ...(target?.note ? [`// ${target.note}`] : []),
    ...components.map((c) => `// - ${plainName(c.product)} (x${c.qty})`),
  ].join("\n")

  if (simMode === "rover") {
    return `// Go RoBo Simulator — Auto-Generated Starter Sketch
// Project: ${title}
// Target MCU: ${mcuName}${target ? " (Pins match Pinout Wiring Table)" : ""}
${partsComment}

${servoInclude}

const int TRIG_PIN = ${pin("trig")};
const int ECHO_PIN = ${pin("echo")};
const int ENA = ${pin("ena")}, IN1 = ${pin("in1")}, IN2 = ${pin("in2")};
const int ENB = ${pin("enb")}, IN3 = ${pin("in3")}, IN4 = ${pin("in4")};
Servo scannerServo;

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(ENB, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  scannerServo.attach(${pin("servo")});
  scannerServo.write(90);
}

long readDistanceCm() {
  digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  return pulseIn(ECHO_PIN, HIGH, 25000) * 0.034 / 2;
}

void setMotors(int leftDir, int rightDir, int pwmSpeed) {
  analogWrite(ENA, pwmSpeed);
  analogWrite(ENB, pwmSpeed);
  digitalWrite(IN1, leftDir > 0); digitalWrite(IN2, leftDir < 0);
  digitalWrite(IN3, rightDir > 0); digitalWrite(IN4, rightDir < 0);
}

void loop() {
  long dist = readDistanceCm();
  Serial.print("DIST_CM="); Serial.println(dist);
  if (dist > 0 && dist < 25) {
    setMotors(-1, -1, 175); // Reverse clear
    delay(280);
    setMotors(1, -1, 195);  // Turn right
    delay(320);
  } else {
    setMotors(1, 1, 210);   // Cruise forward
  }
  delay(60);
}`
  }

  if (simMode === "drone") {
    return `// Go RoBo Simulator — UAV ESC Calibration & Mixer Reference
// Project: ${title}
// Target Avionics: ${mcuName}
${partsComment}

${servoInclude}

// M1..M4 Motor Channels (Quad-X Layout)
Servo m1FrontRight, m2RearLeft, m3FrontLeft, m4RearRight;
int baseThrottleUs = 1150; // Range: 1000us (idle) .. 2000us (full)

void setup() {
  Serial.begin(115200);
  m1FrontRight.attach(${pin("m1")}, 1000, 2000);
  m2RearLeft.attach(${pin("m2")}, 1000, 2000);
  m3FrontLeft.attach(${pin("m3")}, 1000, 2000);
  m4RearRight.attach(${pin("m4")}, 1000, 2000);
  delay(2000); // Arm ESCs safely (props removed on bench!)
}

void loop() {
  // Replace baseThrottleUs with RC Receiver CH3 + PID Attitude Correction
  int throttle = constrain(baseThrottleUs, 1000, 1900);
  m1FrontRight.writeMicroseconds(throttle);
  m2RearLeft.writeMicroseconds(throttle);
  m3FrontLeft.writeMicroseconds(throttle);
  m4RearRight.writeMicroseconds(throttle);
  Serial.print("PWM_US="); Serial.println(throttle);
  delay(20);
}`
  }

  if (simMode === "garden") {
    const maxAdc = isEsp32 ? 4095 : 1023
    const wetAdc = isEsp32 ? 1200 : mcu?.spec.logicLevelV === 3.3 ? 300 : 350
    return `// Go RoBo Simulator — IoT Smart Irrigation Controller
// Project: ${title}
// Target MCU: ${mcuName}${target ? " (Pins match Pinout Wiring Table)" : ""}
${partsComment}

#include <DHT.h>
const int SOIL_PIN = ${pin("soil")};     // Analog moisture sensor
const int RELAY_PIN = ${pin("relay")};    // Opto-isolated pump relay
const int DRY_THRESHOLD = 35;
DHT dht(${pin("dht")}, DHT11);

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);
  dht.begin();
}

void loop() {
  int rawSoil = analogRead(SOIL_PIN);
  int moisturePct = map(rawSoil, ${maxAdc}, ${wetAdc}, 0, 100);
  float tempC = dht.readTemperature();

  bool pumpOn = moisturePct < DRY_THRESHOLD;
  digitalWrite(RELAY_PIN, pumpOn ? HIGH : LOW);

  Serial.print("MOISTURE="); Serial.print(moisturePct);
  Serial.print("% TEMP="); Serial.print(tempC, 1);
  Serial.print("C PUMP="); Serial.println(pumpOn ? "ACTIVE" : "IDLE");
  delay(1000);
}`
  }

  if (simMode === "radar") {
    return `// Go RoBo Simulator — 180° Sweeping Sonar Radar Sketch
// Project: ${title}
// Target MCU: ${mcuName}${target ? " (Pins match Pinout Wiring Table)" : ""}
${partsComment}

${servoInclude}
const int TRIG_PIN = ${pin("trig")}, ECHO_PIN = ${pin("echo")}, BUZZER_PIN = ${pin("buzzer")};
Servo radarServo;

int measureCm() {
  digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  return pulseIn(ECHO_PIN, HIGH, 20000) * 0.034 / 2;
}

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT); pinMode(ECHO_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  radarServo.attach(${pin("servo")});
}

void loop() {
  for (int angle = 15; angle <= 165; angle += 5) {
    radarServo.write(angle);
    delay(35);
    int dist = measureCm();
    digitalWrite(BUZZER_PIN, (dist > 0 && dist < 30) ? HIGH : LOW);
    Serial.print(angle); Serial.print(","); Serial.println(dist);
  }
}`
  }

  if (simMode === "lock") {
    return `// Go RoBo Simulator — RFID Solenoid Door Access Sketch
// Project: ${title}
// Target MCU: ${mcuName}${target ? " (Pins match Pinout Wiring Table)" : ""}
${partsComment}

#include <SPI.h>
#include <MFRC522.h>
const int SS_PIN = ${pin("ss")}, RST_PIN = ${pin("rst")}, RELAY_PIN = ${pin("relay")}, BUZZER_PIN = ${pin("buzzer")};
MFRC522 rfid(SS_PIN, RST_PIN);
String AUTHORIZED_UID = "A4 7E 21 C9";

void setup() {
  Serial.begin(115200);
  ${isEsp32 && target ? `SPI.begin(${pin("sck")}, ${pin("miso")}, ${pin("mosi")}, ${pin("ss")}); // SCK, MISO, MOSI, SS` : "SPI.begin();"}
  rfid.PCD_Init();
  pinMode(RELAY_PIN, OUTPUT); pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW); // Locked by default
}

void loop() {
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return;
  String uid = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    uid += String(rfid.uid.uidByte[i], HEX);
    if (i < rfid.uid.size - 1) uid += " ";
  }
  uid.toUpperCase();
  if (uid == AUTHORIZED_UID) {
    digitalWrite(BUZZER_PIN, HIGH); delay(140); digitalWrite(BUZZER_PIN, LOW);
    digitalWrite(RELAY_PIN, HIGH); // Unlock 12V Solenoid
    delay(3000);
    digitalWrite(RELAY_PIN, LOW);
  } else {
    digitalWrite(BUZZER_PIN, HIGH); delay(400); digitalWrite(BUZZER_PIN, LOW); // Access denied beep
  }
  rfid.PICC_HaltA();
}`
  }

  // Generic Custom Sandbox Firmware
  return `// Go RoBo Simulator — Custom Workbench Hardware Sketch
// Project: ${title}
// Target MCU: ${mcuName}
${partsComment}

const int STATUS_LED = ${target?.led ?? "YOUR_PIN"};

void setup() {
  Serial.begin(115200);
  pinMode(STATUS_LED, OUTPUT);
  Serial.println("Go RoBo Custom Hardware System Initialized");
}

void loop() {
  digitalWrite(STATUS_LED, HIGH);
  Serial.println("TELEMETRY: Bus OK · Sensors & Actuators Polling...");
  delay(500);
  digitalWrite(STATUS_LED, LOW);
  delay(500);
}`
}
