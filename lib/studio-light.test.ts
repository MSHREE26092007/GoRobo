import { describe, expect, it } from "vitest"
import { studioLights } from "./studio-light"

describe("studio light for product shadows", () => {
  const lights = studioLights(126)

  it("comes equally from every side, so the shadow may turn with the product", () => {
    expect(lights).toHaveLength(126)
    const [x, z] = lights.reduce(([a, b], [x, z]) => [a + x / 126, b + z / 126], [0, 0])
    expect(Math.hypot(x, z)).toBeLessThan(0.05)
    for (let turn = 0; turn < 6; turn++) {
      const a = (turn * Math.PI) / 6
      const spread = Math.sqrt(lights.reduce((n, [x, z]) => n + (x * Math.cos(a) + z * Math.sin(a)) ** 2, 0) / 126)
      expect(spread).toBeCloseTo(0.65, 1)
    }
  })

  it("is mostly overhead and never so low that a shadow runs off the table", () => {
    const leans = lights.map(([x, z]) => Math.hypot(x, z))
    expect(Math.max(...leans)).toBeLessThanOrEqual(1.75)
    expect(leans.filter((l) => l < 1).length).toBeGreaterThan(63)
  })
})
