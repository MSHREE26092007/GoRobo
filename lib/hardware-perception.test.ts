import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import {
  DEFAULT_HARDWARE_PLAYER_MODE,
  HARDWARE_SAMPLES,
  INITIAL_HARDWARE_HUD_STATUS,
} from "@/lib/hardware-perception"

describe("Live Hardware AI defaults", () => {
  it("defaults to camera mode instead of instant samples", () => {
    expect(DEFAULT_HARDWARE_PLAYER_MODE).toBe("camera")
    expect(INITIAL_HARDWARE_HUD_STATUS).toBe("CAMERA STANDBY")
  })

  it("defines unique instant hardware samples with local product artwork", () => {
    const ids = new Set(HARDWARE_SAMPLES.map((s) => s.id))
    expect(ids.size).toBe(HARDWARE_SAMPLES.length)
    expect(HARDWARE_SAMPLES.length).toBeGreaterThan(0)
    for (const sample of HARDWARE_SAMPLES) {
      expect(sample.image.startsWith("/images/products/")).toBe(true)
    }
  })

  it("keeps camera strictly opt-in behind customer confirmation", () => {
    const playerSource = fs.readFileSync(
      path.join(process.cwd(), "components/motion-home/AstraCinematicPlayer.tsx"),
      "utf8"
    )
    expect(playerSource).toContain("Do you want to turn on the camera?")
    expect(playerSource).toContain("Yes, Turn On Camera")
    expect(playerSource).toContain("Turn Off Camera")
    expect(playerSource).not.toContain("permissions.query")
  })

  it("provides mobile menu trigger, bottom bar, and slide-over drawer", () => {
    const headerSource = fs.readFileSync(
      path.join(process.cwd(), "components/location/BlinkitLocationHeader.tsx"),
      "utf8"
    )
    const mobileNavSource = fs.readFileSync(
      path.join(process.cwd(), "components/mobile-nav.tsx"),
      "utf8"
    )
    expect(headerSource).toContain('aria-label="Open menu"')
    expect(mobileNavSource).toContain('aria-label="Mobile menu bar"')
    expect(mobileNavSource).toContain('id="mobile-menu-drawer"')
  })

  it("allows same-origin camera, microphone, and geolocation in Permissions-Policy", async () => {
    const mod = await import("../next.config.mjs")
    const config = mod.default
    const headerRules = await config.headers()
    const rootRule = headerRules.find((r: { source: string }) => r.source.startsWith("/:path"))
    const policyHeader = rootRule?.headers?.find(
      (h: { key: string; value: string }) => h.key === "Permissions-Policy"
    )
    expect(policyHeader?.value).toContain("camera=(self)")
    expect(policyHeader?.value).toContain("microphone=(self)")
    expect(policyHeader?.value).toContain("geolocation=(self)")
  })
})
