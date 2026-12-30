import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import {
  getHardwareMotionProfile,
  getSceneProductPoster,
  resolveMotionScene,
} from "@/lib/hardware-motion"

describe("Hardware motion & product video studio", () => {
  it("gives a product a colour only, and never guesses its specs from the category", () => {
    // A guessed "5V–35V" on a TB6612 driver, which stops at 13.5V, could burn a customer's part.
    for (const [category, name] of [
      ["Motor Driver & Shield", "TB6612FNG Dual DC Motor Driver Module"],
      ["Quadcopter & Drones", "F405 Flight Controller"],
      ["Something new", "Unknown part"],
    ]) {
      expect(Object.keys(getHardwareMotionProfile(category, name)).sort()).toEqual(["accentHex", "accentName"])
    }
    expect(getHardwareMotionProfile("Quadcopter & Drones", "F405").accentHex).not.toBe(
      getHardwareMotionProfile("Motor Driver & Shield", "TB6612FNG").accentHex
    )
  })

  it("maps product media and engineering scenes cleanly without falling back to unrelated CGI robots", () => {
    expect(resolveMotionScene(undefined, undefined, true)).toBe("product")
    expect(resolveMotionScene("slam-ugv")).toBe("slam-ugv")
    expect(resolveMotionScene(undefined, "/videos/drone-build.mp4", false)).toBe("drone-build")
    expect(resolveMotionScene(undefined, "/videos/slam-ugv.mp4", false)).toBe("slam-ugv")
  })

  it("picks domain-matching poster images", () => {
    expect(getSceneProductPoster("Quadcopter & Drones", "2205 BLDC")).toBe("/images/fpv-drone-build.jpg")
    expect(getSceneProductPoster("Sensors & Modules", "VL53L0X Laser Sensor")).toBe("/images/slam-lidar-ugv-build.jpg")
    expect(getSceneProductPoster("Motors & Actuators", "4WD Rover Chassis")).toBe("/images/autonomous-rover-build.jpg")
  })

  it("passes dynamic productMedia instead of static /videos/hardware-motion.mp4 in ProductDialog", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "components/product-dialog.tsx"),
      "utf8"
    )
    expect(src).toContain('motionScene="product"')
    expect(src).toContain("productMedia={{")
    expect(src).not.toContain("/videos/hardware-motion.mp4")
  })
})
