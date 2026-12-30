import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { echoMs, kitWires, reaction, signalSteps, stageParts } from "@/lib/kit-wires"
import { reachTo } from "@/lib/sonar-reach"
import { products } from "@/lib/products"
import { buildProjectFromPreset, generatePinoutConnections, SIMULATOR_PRESETS } from "@/lib/project-simulator"

const PRESETS = SIMULATOR_PRESETS.filter((p) => p.id !== "custom-sandbox")
const kit = (id: string) => buildProjectFromPreset(PRESETS.find((p) => p.id === id)!, products)
const mode = (id: string) => PRESETS.find((p) => p.id === id)!.simMode
const wires = (id: string) => kitWires(stageParts(kit(id), mode(id)), mode(id))
const names = (id: string) => wires(id).map((w) => `${w.from}>${w.to}`).sort()

describe("the five parts on show", () => {
  it("are five different parts, starting with the controller", () => {
    for (const p of PRESETS) {
      const parts = stageParts(kit(p.id), p.simMode)
      expect(new Set(parts.map((s) => s.part.instanceId)).size, p.id).toBe(5)
      expect(parts[0].part.role, p.id).toBe("brain")
    }
  })

  it("show the rover's drive motors, which its motor driver feeds", () => {
    const parts = stageParts(kit("autonomous-rover"), "rover")
    expect(parts.find((s) => s.key === "actuator")!.part.slotId).toBe(kit("autonomous-rover").find((c) => c.roleLabel === "BO Geared Drive Motors")!.slotId)
  })

  it("stay on their cards after a swap, so that it can be undone there", () => {
    const original = kit("autonomous-rover")
    const servo = original.find((c) => c.instanceId.includes("turret"))!
    const motors = stageParts(original, "rover").find((s) => s.key === "actuator")!.part
    const swapped = original.map((c) => (c.instanceId === motors.instanceId ? { ...c, product: servo.product, spec: servo.spec } : c))
    const shown = stageParts(swapped, "rover", original).find((s) => s.key === "actuator")!.part
    expect(shown.instanceId).toBe(motors.instanceId)
    expect(shown.product.id).toBe(servo.product.id)
  })

  it("survive a kit with parts missing", () => {
    expect(stageParts([], "rover")).toEqual([])
    const few = kit("autonomous-rover").filter((c) => c.role === "brain" || c.role === "sensor")
    expect(stageParts(few, "rover").map((s) => s.key)).toEqual(["brain", "sensor"])
    expect(kitWires(stageParts(few, "rover"), "rover")).toHaveLength(1)
    expect(kitWires(stageParts(few.slice(1), "rover"), "rover")).toEqual([])
  })
})

describe("the wires", () => {
  it("join the parts as the simulator's pin list does", () => {
    expect(names("autonomous-rover")).toEqual(["brain>driver", "driver>actuator", "power>brain", "sensor>brain"])
    expect(names("fpv-drone")).toEqual(["brain>driver", "driver>actuator", "power>brain", "sensor>brain"])
    expect(names("ultrasonic-radar")).toEqual(["brain>actuator", "brain>driver", "power>brain", "sensor>brain"])
  })

  it("leave no part unconnected", () => {
    for (const p of PRESETS) {
      const joined = new Set(wires(p.id).flatMap((w) => [w.from, w.to]))
      expect([...joined].sort(), p.id).toEqual(["actuator", "brain", "driver", "power", "sensor"])
    }
  })

  it("name the same pins as the pin list", () => {
    for (const p of PRESETS) {
      const list = generatePinoutConnections(p.simMode, kit(p.id)).flatMap((r) => [r.fromPin, r.toPin])
      for (const w of wires(p.id)) if (w.controllerPin) expect(list, `${p.id} ${w.from}>${w.to}`).toEqual(expect.arrayContaining([w.controllerPin, w.partPin]))
    }
    expect(wires("autonomous-rover").find((w) => w.from === "sensor")).toMatchObject({ partPin: "TRIG / ECHO", controllerPin: "D9 / D10", strands: 2 })
  })

  it("have one strand for each pin", () => {
    const strands = (id: string, from: string) => wires(id).find((w) => w.from === from)!.strands
    expect(strands("autonomous-rover", "brain")).toBe(6)
    expect(strands("fpv-drone", "brain")).toBe(4)
    expect(strands("fpv-drone", "driver")).toBe(3)
    expect(strands("rfid-door-lock", "sensor")).toBe(5)
    expect(strands("smart-garden", "sensor")).toBe(1)
  })

  // Boards whose pins we name, do not name, and that a sketch can't run on.
  it.each(["ESP32 WROOM DEVIKIT V1 30 Pins", "STM32F103C6T6 Core Board with Soldering", "Waveshare Jetson Nano Development Board", "ESP32-CAM WiFi Bluetooth Module"])(
    "have as many strands on a %s as on the kit's own board",
    (name) => {
      for (const preset of SIMULATOR_PRESETS.filter((p) => p.simMode !== "custom")) {
        const own = kit(preset.id)
        const swapped = own.map((c) => (c.role === "brain" ? { ...c, product: { ...c.product, id: "x", name } } : c))
        const strands = (parts: typeof own) => kitWires(stageParts(parts, preset.simMode), preset.simMode).map((w) => [w.from, w.to, w.strands])
        expect(strands(swapped), preset.id).toEqual(strands(own))
      }
    }
  )

  it("have two strands for the supply, in every kit", () => {
    for (const p of PRESETS) expect(wires(p.id).filter((w) => w.power).map((w) => w.strands), p.id).toEqual([2])
  })
})

describe("the signal", () => {
  it("runs from the sensor to the controller, then to the driver, then to what moves", () => {
    const steps = signalSteps(wires("autonomous-rover")).map((s) => s.map((w) => `${w.from}>${w.to}`))
    expect(steps).toEqual([["sensor>brain"], ["brain>driver"], ["driver>actuator"]])
    const radar = signalSteps(wires("ultrasonic-radar")).map((s) => s.map((w) => w.to).sort())
    expect(radar).toEqual([["brain"], ["actuator", "driver"]])
  })
})

describe("the echo", () => {
  it("takes as long as sound needs there and back", () => {
    expect(echoMs(32)).toBeCloseTo(1.87, 2)
    expect(echoMs(100)).toBeCloseTo(5.83, 2)
  })
})

describe("the reaction", () => {
  it("of the rover changes at 25 and 50 cm", () => {
    expect(reaction("rover", 24)).toMatchObject({ power: 72, alert: true })
    expect(reaction("rover", 25)).toMatchObject({ power: 58, alert: false })
    expect(reaction("rover", 49)).toMatchObject({ power: 58, alert: false })
    expect(reaction("rover", 50)).toMatchObject({ power: 88, alert: false })
  })

  it("of the others follows their own sensor", () => {
    expect(reaction("radar", 44).alert).toBe(true)
    expect(reaction("radar", 45).alert).toBe(false)
    expect(reaction("garden", 34).power).toBe(100)
    expect(reaction("garden", 35).power).toBe(0)
    expect(reaction("lock", 50).power).toBe(100)
    expect(reaction("lock", 49).power).toBe(0)
    expect(reaction("drone", 10, 2).text).not.toBe(reaction("drone", 90, 2).text)
    expect(reaction("drone", 90, 0).text).toContain("not lift")
  })

  it("has the same limits as the full simulator", () => {
    const arena = readFileSync("components/simulator/SimulationArena.tsx", "utf8")
    for (const rule of ["env.distanceCm < 25", "env.distanceCm < 50", "obstacleTooClose ? 72 : obstacleWarn ? 58 : 88", "env.distanceCm < 45", "env.moisturePct < 35", "effectiveLiftRatio >= 1.05", "effectiveLiftRatio >= 0.9", "activeThrottle < 15"]) expect(arena).toContain(rule)
  })
})

describe("the sound waves of the 3D rover", () => {
  it("end at the front of a crate in their way", () => {
    // The sensor is at x = 0.12 and a crate is 0.575 long. The smallest wave already starts 0.12 ahead of the sensor.
    expect(0.12 + 0.12 + reachTo(1.2, 0)).toBeCloseTo(1.2 - 0.575 / 2)
  })
  it("go on past a crate beside the rover", () => {
    expect(reachTo(1.2, 1.04)).toBe(1.5)
    expect(reachTo(-0.4, 0)).toBe(1.5)
  })
  it("never shrink to nothing", () => {
    expect(reachTo(0.6, 0)).toBeGreaterThan(0.1)
  })
})
