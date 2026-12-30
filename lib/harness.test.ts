import { describe, expect, it } from "vitest"
import { harness, type Card } from "@/lib/harness"
import type { KitWire } from "@/lib/kit-wires"

const wire = (from: KitWire["from"], to: KitWire["to"], strands = 2, power = false): KitWire => ({ from, to, strands, power, partPin: null, controllerPin: null })
const ROVER = [wire("sensor", "brain"), wire("brain", "driver", 6), wire("driver", "actuator"), wire("power", "brain", 2, true)]
const ORDER = ["brain", "sensor", "driver", "actuator", "power"] as const
const row: Card[] = ORDER.map((key, i) => ({ key, x: i * 205, y: 0, width: 190, height: 240 }))
const stack: Card[] = ORDER.map((key, i) => ({ key, x: 44, y: i * 150, width: 264, height: 138 }))

/** Points along a cable, from its own numbers. */
const points = (c: { curve: number[] }) => Array.from({ length: 41 }, (_, i) => {
  const t = i / 40, [a, b, d, e, f, g, h, k] = c.curve, s = 1 - t
  return { x: s ** 3 * a + 3 * s * s * t * d + 3 * s * t * t * f + t ** 3 * h, y: s ** 3 * b + 3 * s * s * t * e + 3 * s * t * t * g + t ** 3 * k }
})

describe("cables below a row of cards", () => {
  const cables = harness(row, ROVER, 116)

  it("end on the lower edge of the two cards they join", () => {
    for (const c of cables) for (const [key, x, y] of [[c.wire.from, c.start.x, c.start.y], [c.wire.to, c.end.x, c.end.y]] as const) {
      const card = row.find((r) => r.key === key)!
      expect(y).toBe(card.height)
      expect(x).toBeGreaterThan(card.x + 12)
      expect(x).toBeLessThan(card.x + card.width - 12)
    }
  })

  it("stay in the space below the cards", () => {
    for (const c of cables) for (const s of c.strands) for (const p of points(s)) {
      expect(p.y).toBeGreaterThanOrEqual(240)
      expect(p.y).toBeLessThanOrEqual(240 + 116)
    }
  })

  it("do not cross each other", () => {
    for (const a of cables) for (const b of cables) {
      if (a === b) continue
      const [a0, a1] = [a.start.x, a.end.x].sort((x, y) => x - y)
      const [b0, b1] = [b.start.x, b.end.x].sort((x, y) => x - y)
      const nested = (a0 < b0 && b1 < a1) || (b0 < a0 && a1 < b1)
      expect(nested || a1 < b0 || b1 < a0, `${a.wire.from}>${a.wire.to} and ${b.wire.from}>${b.wire.to}`).toBe(true)
      if (a0 < b0 && b1 < a1) expect(a.depth).toBeGreaterThan(b.depth)
    }
  })

  it("run in the direction of the signal and have all their strands", () => {
    const [sensor, driver] = cables
    expect(sensor.start.x).toBeGreaterThan(sensor.end.x)
    expect(driver.start.x).toBeLessThan(driver.end.x)
    expect(cables.map((c) => c.strands.length)).toEqual([2, 6, 2, 2])
  })
})

describe("cables beside a stack of cards", () => {
  it("run in the space on the left", () => {
    for (const c of harness(stack, ROVER, 40)) {
      expect(c.start.x).toBe(44)
      for (const s of c.strands) for (const p of points(s)) {
        expect(p.x).toBeGreaterThanOrEqual(4)
        expect(p.x).toBeLessThanOrEqual(44)
      }
    }
  })
})

it("draws nothing for a card that is not there", () => {
  expect(harness(row.slice(0, 2), ROVER, 116)).toHaveLength(1)
  expect(harness([], ROVER, 116)).toEqual([])
})
