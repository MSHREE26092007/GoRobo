import { describe, expect, it } from "vitest"
import { armBeat, beltShift } from "./line-cycle"

const steps = Array.from({ length: 201 }, (_, i) => i / 200)

describe("assembly line timing", () => {
  it("never moves the belt while an arm is down on it", () => {
    for (const u of steps) {
      const moving = Math.abs(beltShift(Math.min(u + 0.005, 1)) - beltShift(u)) > 1e-6
      const { swing, dip } = armBeat(u)
      if (swing > 0.5 && dip > 0) expect(moving, `u=${u}`).toBe(false)
    }
  })

  it("only swings with the gripper raised", () => {
    for (const u of steps) {
      const { swing, dip } = armBeat(u)
      if (dip > 0.6) expect(Math.min(swing, 1 - swing), `u=${u}`).toBeLessThan(0.02)
    }
  })

  it("ends each cycle where the next one starts", () => {
    expect(armBeat(1).swing).toBeCloseTo(armBeat(0).swing)
    expect(armBeat(1).dip).toBeCloseTo(armBeat(0).dip)
    expect(beltShift(0)).toBe(0)
    expect(beltShift(1)).toBe(1)
  })
})
