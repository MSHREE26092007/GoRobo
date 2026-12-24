import { describe, expect, it } from "vitest"
import { ARM, gripperPosition, solveArm, type Vec3 } from "./arm-kinematics"

describe("robot arm kinematics", () => {
  it.each<[string, Vec3, number]>([
    ["in front, tool down", [2, 0.6, 0], -Math.PI / 2],
    ["to the side, tool down", [1.2, 0.4, 1.5], -Math.PI / 2],
    ["high, tool angled", [2.2, 2.4, -0.8], -0.6],
  ])("reaches a target %s", (_name, target, pitch) => {
    const got = gripperPosition(solveArm(target, pitch))
    got.forEach((v, i) => expect(v).toBeCloseTo(target[i], 5))
  })

  it("keeps the elbow above the straight line to the wrist", () => {
    const pose = solveArm([2, 0.6, 0])
    expect(ARM.upper * Math.sin(pose.shoulder + Math.PI / 2)).toBeGreaterThan(0)
    expect(pose.elbow).toBeLessThan(Math.PI / 2)
  })

  it("returns finite angles for targets out of reach or on the axis", () => {
    for (const target of [[50, 0, 0], [0, 1, 0], [0.01, 0.01, 0.01]] as Vec3[]) {
      expect(Object.values(solveArm(target)).every(Number.isFinite)).toBe(true)
    }
  })
})
