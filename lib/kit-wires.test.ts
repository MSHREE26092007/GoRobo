import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { echoMs, kitWires, reaction, signalSteps, stageParts } from "@/lib/kit-wires"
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
    expect(strands("rfid-door-lock", "sensor")).toBe(4)
    expect(strands("smart-garden", "sensor")).toBe(1)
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
