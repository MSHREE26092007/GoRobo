import { generatePinoutConnections, type ResolvedBuildComponent, type SimulationMode } from "@/lib/project-simulator"

/** What the homepage's project simulator shows: five parts of a kit, the wires between them, and what a reading does. */

export type StageKey = "brain" | "sensor" | "driver" | "actuator" | "power"
export type StagePart = { key: StageKey; part: ResolvedBuildComponent }

export type KitWire = {
  /** The signal runs from here to there. */
  from: StageKey
  to: StageKey
  /** Pins on the part, and on the controller. Null when the part is fed by the driver and not by the controller. */
  partPin: string | null
  controllerPin: string | null
  strands: number
  /** Carries the supply, not a signal. */
  power: boolean
}

/** The row in the simulator's pin list for one part. The pin list matches the firmware the simulator writes. */
function pinRow(brain: ResolvedBuildComponent, part: ResolvedBuildComponent, mode: SimulationMode) {
  return generatePinoutConnections(mode, [brain, part])[0]
}

/**
 * One part for each stage. A stage the kit has nothing for is left out.
 * `original` is the kit before the visitor swapped parts. It decides which slot a card shows, so that a swap stays on its card.
 */
export function stageParts(kit: readonly ResolvedBuildComponent[], mode: SimulationMode, original = kit): StagePart[] {
  const first = (role: ResolvedBuildComponent["role"]) => original.find((c) => c.role === role)
  const brain = first("brain")
  const driver = first("driver")
  const movers = original.filter((c) => c.role === "actuator")
  // Behind a driver, show what the driver moves rather than something the controller moves by itself.
  const fed = driver && brain && movers.find((c) => !pinRow(brain, c, mode))
  const parts: [StageKey, ResolvedBuildComponent | undefined][] = [
    ["brain", brain],
    ["sensor", first("sensor")],
    ["driver", driver ?? first("display")],
    ["actuator", fed || movers[0]],
    ["power", first("power")],
  ]
  return parts.flatMap(([key, slot]) => {
    const part = slot && kit.find((c) => c.instanceId === slot.instanceId)
    return part ? [{ key, part }] : []
  })
}

const countPins = (pins: string) => pins.split(/[,/+]/).length

export function kitWires(stages: readonly StagePart[], mode: SimulationMode): KitWire[] {
  const at = (key: StageKey) => stages.find((s) => s.key === key)?.part
  const brain = at("brain")
  if (!brain) return []
  return stages.flatMap(({ key, part }): KitWire[] => {
    if (key === "brain") return []
    const row = pinRow(brain, part, mode)
    if (!row && key === "actuator" && at("driver")?.role === "driver") {
      const feed = part.spec.interfaces[0] ?? null
      return [{ from: "driver", to: key, partPin: feed, controllerPin: null, strands: /3-phase/i.test(feed ?? "") ? 3 : 2, power: false }]
    }
    const inward = key === "sensor" || key === "power"
    // The pin list writes the supply as going into the controller, everything else as leaving it.
    const [partPin, controllerPin] = !row ? [null, null] : key === "power" ? [row.fromPin, row.toPin] : [row.toPin, row.fromPin]
    return [{ from: inward ? key : "brain", to: inward ? "brain" : key, partPin, controllerPin, strands: controllerPin ? countPins(controllerPin) : 1, power: key === "power" }]
  })
}

/** The signal wires in the order in which a reading passes through them. */
export function signalSteps(wires: readonly KitWire[]): KitWire[][] {
  const signal = wires.filter((w) => !w.power)
  return [signal.filter((w) => w.from === "sensor"), signal.filter((w) => w.from === "brain"), signal.filter((w) => w.from === "driver")].filter((s) => s.length > 0)
}

/** Milliseconds that sound in air at 20 °C needs to an object and back. */
export const echoMs = (cm: number) => (2 * cm) / 34.3

export type Reaction = { text: string; /** Per cent that the driver or relay passes on. */ power: number; alert: boolean }

/** What the project does with a reading. The limits are those of the full simulator, components/simulator/SimulationArena.tsx. */
export function reaction(mode: SimulationMode, value: number, thrustToWeight = 0): Reaction {
  switch (mode) {
    case "rover":
      if (value < 25) return { text: "Too close. The rover turns right.", power: 72, alert: true }
      if (value < 50) return { text: "Something ahead. The rover slows down.", power: 58, alert: false }
      return { text: "Path clear. The rover drives on.", power: 88, alert: false }
    case "radar":
      return value < 45
        ? { text: "Object found. The buzzer sounds.", power: 0, alert: true }
        : { text: "Nothing near. The sensor keeps sweeping.", power: 0, alert: false }
    case "garden":
      return value < 35
        ? { text: "Soil is dry. The relay turns the pump on.", power: 100, alert: false }
        : { text: "Soil is wet enough. The pump stays off.", power: 0, alert: false }
    case "lock":
      return value >= 50
        ? { text: "Card accepted. The lock opens.", power: 100, alert: false }
        : { text: "No card. The door stays locked.", power: 0, alert: false }
    case "drone": {
      const lift = (value / 100) * thrustToWeight
      if (thrustToWeight <= 0) return { text: "These parts do not lift the drone.", power: value, alert: true }
      if (value < 15) return { text: "The propellers idle.", power: value, alert: false }
      if (lift >= 1.05) return { text: "Enough lift. The drone climbs.", power: value, alert: false }
      if (lift >= 0.9) return { text: "Almost enough lift to leave the ground.", power: value, alert: false }
      return { text: "Too little power. The drone stays down.", power: value, alert: false }
    }
    default:
      return { text: "The signal has arrived.", power: value, alert: false }
  }
}
