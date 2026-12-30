import { describe, expect, it } from "vitest"
import { products } from "@/lib/products"
import {
  SIMULATOR_PRESETS,
  analyzeProjectBuild,
  buildProjectFromPreset,
  generateArduinoFirmware,
  generatePinoutConnections,
  inferComponentSpec,
  pinLabel,
  resolveCatalogProduct,
  savedPinNote,
  swapPart,
} from "@/lib/project-simulator"
import { computeAuthoritativeOrderPricing } from "@/lib/order-pricing"

describe("Project Simulator catalog resolution & validation", () => {
  it("resolves every slot across all presets to genuine catalog products", () => {
    for (const preset of SIMULATOR_PRESETS) {
      const built = buildProjectFromPreset(preset, products)
      expect(built.length).toBeGreaterThanOrEqual(preset.slots.length - 1)
      for (const comp of built) {
        expect(comp.product.id).not.toMatch(/^bom-/)
        expect(products.some((p) => p.id === comp.product.id)).toBe(true)
        expect(comp.product.price).toBeGreaterThan(0)
      }
    }
  })

  it("matches HTML-encoded product names (10&#215;4.5 and LCD 16&#215;2) cleanly", () => {
    const props = resolveCatalogProduct(products, ["10x4.5 Quadcopter Propeller Set"])
    expect(props).not.toBeNull()
    expect(props?.name).toContain("Quadcopter Propeller")

    const lcd = resolveCatalogProduct(products, ["LCD 16x2 with I2C Soldered Display"])
    expect(lcd).not.toBeNull()
    expect(lcd?.name).toContain("LCD")
  })

  it("produces verified catalog items accepted by server checkout order-pricing", async () => {
    const roverPreset = SIMULATOR_PRESETS.find((p) => p.id === "autonomous-rover")!
    const built = buildProjectFromPreset(roverPreset, products)

    const pricing = await computeAuthoritativeOrderPricing(
      built.map((c) => ({
        itemId: c.product.id,
        name: c.product.name,
        quantity: c.qty,
      }))
    )

    expect(pricing.ok).toBe(true)
    if (pricing.ok) {
      expect(pricing.items.length).toBe(built.length)
      expect(pricing.subtotal).toBeGreaterThan(0)
    }
  }, 20000)

  it("detects missing motor driver / relay when high-current loads are attached", () => {
    const mcu = resolveCatalogProduct(products, ["ESP32 WROOM DEVIKIT"])!
    const pump = resolveCatalogProduct(products, ["Mini Water Pump 3 to 6V"])!

    const analysis = analyzeProjectBuild(
      [
        {
          instanceId: "i1",
          slotId: "s1",
          role: "brain",
          roleLabel: "MCU",
          product: mcu,
          qty: 1,
          spec: inferComponentSpec(mcu, "brain"),
          pinHint: "GPIO",
        },
        {
          instanceId: "i2",
          slotId: "s2",
          role: "actuator",
          roleLabel: "Pump",
          product: pump,
          qty: 1,
          spec: inferComponentSpec(pump, "actuator"),
          pinHint: "Load",
        },
      ],
      "garden"
    )

    expect(analysis.diagnostics.some((d) => d.id === "missing-driver")).toBe(true)
    expect(analysis.healthScore).toBeLessThan(80)
  })

  it("computes thrust-to-weight ratio and complete pinouts/code for drone preset", () => {
    const dronePreset = SIMULATOR_PRESETS.find((p) => p.id === "fpv-drone")!
    const built = buildProjectFromPreset(dronePreset, products)
    const analysis = analyzeProjectBuild(built, "drone")

    expect(analysis.thrustToWeightRatio).not.toBeNull()
    expect(analysis.thrustToWeightRatio!).toBeGreaterThan(1.5)
    expect(analysis.healthScore).toBeGreaterThanOrEqual(80)

    const pinouts = generatePinoutConnections("drone", built)
    expect(pinouts.length).toBeGreaterThan(0)

    const code = generateArduinoFirmware(dronePreset.title, "drone", built)
    expect(code).toContain("m1FrontRight")
  })
})

describe("the pins", () => {
  const UNO = "Arduino Uno R3 ATmega328p"
  const ESP32 = "ESP32 WROOM DEVIKIT V1 30 Pins"
  const preset = (id: string) => SIMULATOR_PRESETS.find((p) => p.id === id)!
  const find = (name: string) => resolveCatalogProduct(products, [name])!
  /** A kit on the given board. */
  const kit = (id: string, board: string) => {
    const built = buildProjectFromPreset(preset(id), products)
    return built.map((c) => (c.role === "brain" ? swapPart(c, find(board), preset(id).simMode) : c))
  }
  const rows = (id: string, board: string) => generatePinoutConnections(preset(id).simMode, kit(id, board))
  const label = (id: string, board: string, slot: string) => {
    const parts = kit(id, board)
    return pinLabel(parts.find((c) => c.slotId === slot)!, parts, preset(id).simMode)
  }
  const cases = ["autonomous-rover", "smart-garden", "ultrasonic-radar", "rfid-door-lock"].flatMap((id) => [[id, UNO], [id, ESP32]])
  const NUMBERED = /\b(D\d+|A\d|GPIO ?\d+)\b/

  /** Which pin each wire goes to, first as the program has it and then as the pin list has it. */
  const inProgram = (code: string) => {
    const wire: Record<string, string> = { SS: "SDA", RELAY: "IN Signal", BUZZER: "+ Signal", SOIL: "AOUT" }
    return Object.fromEntries([
      ...[...code.matchAll(/\b(?:([A-Z]+)_PIN|(EN[AB]|IN[1-4])) = A?(\d+)/g)].map((m) => [wire[m[1]] ?? m[1] ?? m[2], m[3]]),
      ...[...code.matchAll(/\.attach\((\d+)/g)].map((m) => ["PWM Signal Wire", m[1]]),
      ...[...code.matchAll(/DHT dht\((\d+)/g)].map((m) => ["DATA", m[1]]),
    ])
  }
  const inList = (list: ReturnType<typeof rows>) =>
    Object.fromEntries(
      list.filter((r) => r.bus !== "POWER").flatMap((r) => {
        const wires = r.toPin.replace("IN1–IN4", "IN1, IN2, IN3, IN4").split(/[,/]/).map((w) => w.trim())
        const numbers = r.fromPin.replace("(ADC1)", "").match(/\d+/g) ?? []
        expect(numbers, r.toModule).toHaveLength(wires.length)
        return wires.map((w, i) => [w, numbers[i]])
      })
    )

  it.each(cases)("of the %s program are those of the pin list, wire by wire, on the %s", (id, board) => {
    const program = inProgram(generateArduinoFirmware("Test", preset(id).simMode, kit(id, board)))
    expect(Object.keys(program).length).toBeGreaterThan(2)
    expect(inList(rows(id, board))).toMatchObject(program)
  })

  it.each(cases)("on the labels of the %s are those of the pin list, on the %s", (id, board) => {
    const parts = kit(id, board)
    const list = rows(id, board).filter((r) => r.bus !== "POWER")
    const labels = parts.map((c) => pinLabel(c, parts, preset(id).simMode))
    for (const r of list) expect(labels.some((l) => l.startsWith(`${r.toPin} -> ${r.fromPin}`)), r.toModule).toBe(true)
    expect(labels.filter((l) => NUMBERED.test(l))).toHaveLength(list.length)
  })

  it("are never typed into a label by hand", () => {
    for (const p of SIMULATOR_PRESETS) for (const s of p.slots) expect(s.pinHint ?? "", s.slotId).not.toMatch(NUMBERED)
  })

  it("of the motor driver are the ones the program uses", () => {
    expect(label("autonomous-rover", UNO, "rover-driver")).toBe("IN1–IN4, ENA, ENB -> D2,D4,D5,D7 + D3/D11 PWM")
    expect(label("autonomous-rover", ESP32, "rover-driver")).toBe("IN1–IN4, ENA, ENB -> GPIO 12,14,27,26 + PWM (13/25)")
  })

  it("of the card reader are in the order of its wires, with the reset wire", () => {
    const reader = (board: string) => rows("rfid-door-lock", board).filter((r) => r.toModule.includes("RC522"))
    expect(reader(UNO)).toEqual([expect.objectContaining({ toPin: "SDA, SCK, MOSI, MISO, RST", fromPin: "D10, D13, D11, D12, D9" })])
    expect(reader(ESP32)).toEqual([expect.objectContaining({ toPin: "SDA, SCK, MOSI, MISO, RST", fromPin: "GPIO 5, 18, 23, 19, 22" })])
  })

  it("of the door lock's converter take 12 V in, and give 5 V to the 5 V pin", () => {
    const supply = rows("rfid-door-lock", UNO).filter((r) => r.bus === "POWER")
    expect(supply).toEqual([
      expect.objectContaining({ fromModule: "12V 1A Power", toModule: "LM2596 Buck Converter", toPin: "IN+ / IN-" }),
      expect.objectContaining({ fromModule: "LM2596 Buck Converter", fromPin: "OUT+ / OUT-", toPin: "5V / GND" }),
    ])
    // So the kit is not told to add the converter it already has.
    const { diagnostics } = analyzeProjectBuild(kit("rfid-door-lock", UNO), "lock")
    expect(diagnostics.map((d) => d.id)).not.toContain("step-down-needed")
  })

  it("never lead 12 V to the 5 V pin", () => {
    const parts = kit("rfid-door-lock", UNO)
    const swapped = (name: string) => parts.map((c) => (c.slotId === "lock-buck" ? swapPart(c, find(name), "lock") : c))
    const into5V = (kit: typeof parts) => generatePinoutConnections("lock", kit).filter((r) => r.toPin.includes("5V"))
    expect(find("Mini560 12V 5A DC-DC Buck Converter").name).toContain("12V")
    expect(into5V(swapped("Mini560 12V 5A DC-DC Buck Converter"))).toEqual([])
    expect(analyzeProjectBuild(swapped("Mini560 12V 5A DC-DC Buck Converter"), "lock").diagnostics.map((d) => d.id)).toContain("step-down-needed")
    expect(into5V(swapped("Mini 560 Pro 5V Buck converter"))).toHaveLength(1)
    // Many converters are set by hand and may arrive at any voltage.
    expect(into5V(parts)[0].note).toMatch(/set it to 5V before/i)
  })

  it("are not those of a converter for a speed controller called Boost", () => {
    const esc = { id: "esc", name: "Zerodrag BOOST AM32 55A 4-in-1 ESC", category: "Drone Speed Controller", price: 1, image: "", inStock: true, description: "" }
    const parts = kit("fpv-drone", "APM 2.8 Flight Controller")
    const swapped = parts.map((c) => (c.slotId === "drone-esc" ? swapPart(c, esc as (typeof products)[number], "drone") : c))
    expect(pinLabel(swapped.find((c) => c.slotId === "drone-esc")!, swapped, "drone")).toMatch(/^PWM Signal Wire -> M1/)
    expect(generatePinoutConnections("drone", swapped).some((r) => r.fromPin.startsWith("OUT+"))).toBe(false)
  })

  it("are not given to key cards, which have no wires", () => {
    expect(label("rfid-door-lock", UNO, "lock-cards")).toBe("Pre-authorized & guest 13.56MHz transponder cards")
  })

  it("keep the advice that goes with a part, until another kind of part takes its place", () => {
    const parts = kit("smart-garden", ESP32)
    const climate = parts.find((c) => c.slotId === "garden-temp")!
    const after = (name: string) => {
      const part = swapPart(climate, find(name), "garden")
      return pinLabel(part, parts, "garden")
    }
    expect(after("DHT 22 Temperature")).toBe("DATA -> GPIO 4 · 10k pull-up resistor on DATA")
    expect(after("capacitive soil moisture V2.0")).toBe("AOUT -> GPIO 34 (ADC1)")
  })

  it("keep no advice of an old part that has no pins, or another voltage", () => {
    const advice = (id: string, slot: string, name: string) =>
      swapPart(kit(id, UNO).find((c) => c.slotId === slot)!, find(name), preset(id).simMode).pinHint
    expect(advice("autonomous-rover", "rover-motors", "Mini Water Pump 3 to 6V")).toBe("")
    expect(advice("autonomous-rover", "rover-motors", "BO Motor 100 RPM DC Gear Motor")).toContain("L298N OUT1")
    expect(advice("autonomous-rover", "rover-power", "12V 1A Power Adapter")).toBe("")
    expect(advice("rfid-door-lock", "lock-solenoid", "Mini Water Pump 3 to 6V")).toBe("")
    expect(advice("autonomous-rover", "rover-brain", ESP32)).toContain("ultrasonic ping")
  })

  it("are left out while the kit has no controller", () => {
    const parts = kit("autonomous-rover", UNO).filter((c) => c.role !== "brain")
    expect(pinLabel(parts.find((c) => c.slotId === "rover-turret")!, parts, "rover")).toBe("Sweeps the ultrasonic sensor left and right")
    expect(pinLabel(parts.find((c) => c.slotId === "rover-sensor")!, parts, "rover")).toMatch(/^VCC/)
  })

  it("of a build saved with the old labels are put right", () => {
    expect(savedPinNote("rover-driver", "IN1..IN4 -> D2..D5 · ENA/ENB -> D3/D11 PWM")).toBe("")
    expect(savedPinNote("lock-relay", "IN -> D4 · Isolates 12V inductive solenoid coil")).toBe("Isolates 12V inductive solenoid coil")
    expect(savedPinNote("garden-temp", "")).toBe("")
    expect(savedPinNote("custom-sensor", "VCC 3.3V/5V · Signal -> Digital/Analog/I2C")).toBe("VCC 3.3V/5V · Signal -> Digital/Analog/I2C")
  })
})
