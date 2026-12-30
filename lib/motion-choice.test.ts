import { beforeEach, describe, expect, it, vi } from "vitest"
import { holdsStill, phaseOfDrag } from "@/lib/motion-choice"

describe("whether motion is shown", () => {
  it("follows the device until the visitor chooses", () => {
    expect(holdsStill(null, false)).toBe(false)
    expect(holdsStill(null, true)).toBe(true)
  })

  it("does what the visitor chose, whatever the device says", () => {
    expect(holdsStill("on", true)).toBe(false)
    expect(holdsStill("off", false)).toBe(true)
  })
})

describe("the remembered choice", () => {
  beforeEach(() => vi.resetModules())

  it("is kept for the next visit, and tells everyone who listens", async () => {
    const kept = new Map<string, string>()
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) })
    vi.stubGlobal("document", { documentElement: { dataset: {} } })
    const first = await import("@/lib/motion-choice")
    const heard = vi.fn()
    const stop = first.onMotionChoice(heard)
    first.chooseMotion("on")
    expect(heard).toHaveBeenCalledTimes(1)
    expect(document.documentElement.dataset.motion).toBe("on")
    stop()
    first.chooseMotion("off")
    expect(heard).toHaveBeenCalledTimes(1)
    vi.resetModules()
    expect((await import("@/lib/motion-choice")).motionChoice()).toBe("off")
    vi.unstubAllGlobals()
  })

  it("ignores a stored value it does not know, and a browser that blocks storage", async () => {
    vi.stubGlobal("document", { documentElement: { dataset: {} } })
    vi.stubGlobal("localStorage", { getItem: () => "maybe", setItem: () => {} })
    expect((await import("@/lib/motion-choice")).motionChoice()).toBeNull()
    vi.resetModules()
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked") }, setItem: () => { throw new Error("blocked") } })
    const m = await import("@/lib/motion-choice")
    expect(m.motionChoice()).toBeNull()
    m.chooseMotion("on")
    expect(m.motionChoice()).toBe("on")
    vi.unstubAllGlobals()
  })
})

describe("turning a part by hand", () => {
  // The clip starts at rest, swings one way, back through rest, the other way, and back.
  it("maps a drag to the place in the clip that shows that angle", () => {
    expect(phaseOfDrag(0, 0)).toBe(0)
    expect(phaseOfDrag(0, 1)).toBeCloseTo(0.25)
    expect(phaseOfDrag(0, -1)).toBeCloseTo(0.75)
  })

  it("carries on from where the part stands, and stops at the end of the swing", () => {
    expect(phaseOfDrag(0.4, 0)).toBeCloseTo(0.1) // same angle on the way out as on the way back
    expect(phaseOfDrag(0.25, 5)).toBeCloseTo(0.25)
    expect(phaseOfDrag(0.75, -5)).toBeCloseTo(0.75)
  })
})
