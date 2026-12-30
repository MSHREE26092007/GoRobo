import { describe, expect, it } from "vitest"
import { boxAt, cover, FAR, NEAR, onPicture, VIEWS, waves, WAVE_SPEED, groundAt, nearestTo, onBox } from "@/lib/distance-bench"

const views = Object.entries(VIEWS)

describe("the picture of the bench", () => {
  it.each(views)("has the whole range in view (%s)", (_, view) => {
    for (const x of [0, NEAR, 50, FAR, FAR + 15]) for (const y of [-10, 10]) {
      const p = onPicture(view, [x, y, 0])
      expect(p.x).toBeGreaterThan(0)
      expect(p.x).toBeLessThan(view.size[0])
      expect(p.y).toBeGreaterThan(0)
      expect(p.y).toBeLessThan(view.size[1])
    }
  })

  it.each(views)("puts larger distances further along (%s)", (_, view) => {
    for (let x = 0; x < FAR; x += 10) expect(onPicture(view, [x + 10, 0, 0]).x).toBeGreaterThan(onPicture(view, [x, 0, 0]).x)
  })
})

describe("the box", () => {
  it.each(views)("has a picture for every distance (%s)", (_, view) => {
    for (let cm = NEAR; cm <= FAR; cm++) {
      const b = boxAt(view, cm)
      expect(view.places[b.index], `${cm} cm`).toBeDefined()
      expect(b.scale).toBeGreaterThan(0.94)
      expect(b.scale).toBeLessThan(1.06)
    }
  })

  it.each(views)("stands where it was drawn at a drawn distance (%s)", (_, view) => {
    const b = boxAt(view, 30)
    expect([b.x, b.y, b.scale]).toEqual([...view.places[b.index], 1])
  })

  it.each(views)("does not jump when the next picture takes over (%s)", (_, view) => {
    // Where the foot of the box lands with either picture.
    const foot = (cm: number) => {
      const b = boxAt(view, cm)
      const drawn = onPicture(view, [NEAR + b.index * 5, 0, 0])
      const [px, py] = view.places[b.index]
      return { x: b.x + (drawn.x - px) * b.scale, y: b.y + (drawn.y - py) * b.scale }
    }
    for (let cm = NEAR + 2.5; cm < FAR; cm += 5) {
      const [a, b] = [foot(cm - 0.001), foot(cm + 0.001)]
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.1)
    }
  })
})

describe("the sound", () => {
  it("goes out to the box and no further, then comes back", () => {
    expect(waves(40, 0)).toEqual([])
    const out = waves(40, 20 / WAVE_SPEED)
    expect(out.length).toBeGreaterThan(0)
    expect(out.every((w) => !w.back && w.reach <= 40)).toBe(true)
    const back = waves(40, 60 / WAVE_SPEED)
    expect(back.length).toBeGreaterThan(0)
    expect(back.every((w) => w.back)).toBe(true)
    expect(Math.min(...back.map((w) => w.reach))).toBeCloseTo(20, 0)
    expect(waves(40, 100 / WAVE_SPEED)).toEqual([])
  })
})

describe("the picture in its frame", () => {
  it("fills it and stays centred", () => {
    const c = cover([1600, 500], 1000, 400)
    expect(c.scale).toBeCloseTo(0.8)
    expect(c.x).toBeCloseTo(-140)
    expect(c.y).toBeCloseTo(0)
  })
})

describe("taking hold of the box", () => {
  const each = Object.entries(VIEWS)
  it.each(each)("finds the spot on the bench under a point of the %s picture", (_, view) => {
    for (const [x, y] of [[20, -14], [60, 0], [95, 12]]) {
      const p = onPicture(view, [x, y, 0])
      const spot = groundAt(view, p.x, p.y)!
      expect(spot.x).toBeCloseTo(x, 3)
      expect(spot.y).toBeCloseTo(y, 3)
    }
  })
  it("finds no spot above the horizon", () => {
    expect(groundAt(VIEWS.wide, 800, -4000)).toBeNull()
  })
  it.each(each)("knows the box from the bench in the %s picture", (_, view) => {
    for (const cm of [10, 32, 90]) {
      const middle = onPicture(view, [cm + 7, 0, 9])
      expect(onBox(view, cm, middle.x, middle.y)).toBe(true)
      const ahead = onPicture(view, [cm < 50 ? cm + 45 : cm - 45, 0, 0])
      expect(onBox(view, cm, ahead.x, ahead.y)).toBe(false)
    }
  })
  it.each(each)("leaves the box where it is until the pointer moves, in the %s picture", (_, view) => {
    for (const cm of [5, 32, 60, 100]) {
      const foot = onPicture(view, [cm, 0, 0])
      expect(nearestTo(view, foot.x, foot.y)).toBe(cm)
    }
  })
})
