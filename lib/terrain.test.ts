import { describe, expect, it } from "vitest"
import { courseZ, groundHeight, PERIOD, roverPose } from "./terrain"

describe("rover terrain", () => {
  it("repeats without a seam", () => {
    for (let x = 0; x < 5; x += 0.7) for (let z = -20; z < 6; z += 1.3) {
      expect(groundHeight(x + PERIOD, z)).toBeCloseTo(groundHeight(x, z), 6)
      expect(courseZ(x + PERIOD)).toBeCloseTo(courseZ(x), 6)
    }
  })

  it("keeps the rover on the ground and upright along the whole course", () => {
    for (let x = 0; x < PERIOD; x += 0.1) {
      const p = roverPose(x)
      expect(Math.abs(p.y - groundHeight(x, p.z))).toBeLessThan(0.12)
      expect(Math.abs(p.pitch)).toBeLessThan(0.5)
      expect(Math.abs(p.roll)).toBeLessThan(0.5)
    }
  })
})
