import { describe, expect, it } from "vitest"
import { addLoss, drawingDensity, FrameGovernor, isHopeless, isModestGpu, isSoftwareGpu, motionStep, NO_LOSSES, step, PIXEL_BUDGET, QUALITY, STILLS } from "./scene-pacing"

function run(governor: FrameGovernor, ms: number | ((i: number) => number), frames: number, from = 0) {
  let now = from
  let changes = 0
  for (let i = 0; i < frames; i++) {
    now += typeof ms === "number" ? ms : ms(i)
    if (governor.frame(now)) changes++
  }
  return changes
}

describe("scene motion", () => {
  it.each([30, 60, 120, 144])("paces automatic movement independently of input at %i Hz", (hz) => {
    let elapsed = 0
    let motion = 0
    for (let i = 0; i < hz; i++) {
      elapsed += step(1 / hz)
      motion += motionStep(1 / hz)
    }
    expect(elapsed).toBeCloseTo(1)
    expect(motion).toBeCloseTo(0.6)
  })

  it("does not catch up in a burst after a background tab resumes", () => {
    expect(motionStep(30)).toBeCloseTo(motionStep(0.05))
  })
})

describe("frame governor", () => {
  it("keeps full quality at 60, 120 and 144 frames per second", () => {
    for (const ms of [16.7, 8.3, 6.9]) {
      const g = new FrameGovernor()
      run(g, ms, 2000)
      expect(g.level).toBe(0)
    }
  })

  it("ignores single hiccups", () => {
    const g = new FrameGovernor()
    run(g, (i) => (i % 12 === 0 ? 120 : 16.7), 2000)
    expect(g.level).toBe(0)
  })

  it("lowers quality step by step within a couple of seconds, and never raises it", () => {
    const g = new FrameGovernor()
    expect(run(g, 26, 70)).toBe(1)
    expect(g.level).toBe(1)
    run(g, 16.7, 1000, 5000)
    expect(g.level).toBe(1)
  })

  it("keeps a steady 30 frames per second alive, as in battery saver", () => {
    const g = new FrameGovernor()
    run(g, 33.3, 5000)
    expect(g.level).toBe(STILLS - 2)
  })

  it("keeps a slow phone moving at the lightest step instead of showing still images", () => {
    const g = new FrameGovernor()
    run(g, 90, 2000)
    expect(g.level).toBe(STILLS - 1)
  })

  it("gives up within ten seconds even at three frames per second", () => {
    const g = new FrameGovernor()
    run(g, 330, 30)
    expect(g.level).toBe(STILLS)
  })

  it("gives up on a device that needs over a second per frame", () => {
    const g = new FrameGovernor()
    run(g, 1100, 30)
    expect(g.level).toBe(STILLS)
  })

  it("counts two canvases in one frame once and forgets time in a hidden tab", () => {
    const g = new FrameGovernor()
    for (let t = 0, i = 0; i < 1000; i++) {
      t += i % 30 === 29 ? 5000 : 16.7
      g.frame(t)
      g.frame(t)
    }
    expect(g.level).toBe(0)
  })
})

describe("lost drawing contexts", () => {
  const lose = (times: number, every: number) => Array.from({ length: times }, (_, i) => i * every).reduce(addLoss, NO_LOSSES)
  it("brings scenes back however often someone switches apps", () => expect(isHopeless(lose(50, 30_000))).toBe(false))
  it("gives up when every new context is taken straight away", () => {
    expect(isHopeless(lose(4, 800))).toBe(false)
    expect(isHopeless(lose(5, 800))).toBe(true)
  })
})

describe("graphics detection", () => {
  it.each([
    "ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A8) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (AMD, AMD Radeon 780M Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "Adreno (TM) 619",
    "Mali-G57 MC2",
  ])("treats %s as modest", (name) => expect(isModestGpu(name)).toBe(true))

  it.each([
    "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)",
    "ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "",
  ])("treats %s as capable", (name) => expect(isModestGpu(name)).toBe(false))

  it("recognises software drawing", () => {
    expect(isSoftwareGpu("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)")).toBe(true)
    expect(isSoftwareGpu("ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)")).toBe(true)
  })
})

describe("drawing density", () => {
  it("never exceeds the screen's own density", () => expect(drawingDensity(600, 400, 1, "high", 0)).toBe(1))
  it("keeps large high-density screens within the pixel budget", () => {
    for (const tier of ["high", "low"] as const) {
      const d = drawingDensity(2560, 1300, 2, tier, 0)
      expect(2560 * 1300 * d * d).toBeLessThanOrEqual(PIXEL_BUDGET[tier])
      const e = drawingDensity(3840, 2160, 2, tier, 3)
      expect(3840 * 2160 * e * e).toBeLessThanOrEqual(PIXEL_BUDGET[tier])
    }
  })
  it("drops with each quality step", () => {
    const d = QUALITY.map((_, level) => drawingDensity(1200, 700, 1.25, "low", level))
    expect([...d].sort((a, b) => b - a)).toEqual(d)
    expect(new Set(d).size).toBe(QUALITY.length)
  })
})
