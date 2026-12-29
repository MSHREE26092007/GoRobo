import { describe, expect, it } from "vitest"
import { flightAt, flightScale, type Point } from "./cart-flight"

const phone = { width: 390, height: 844 }
const desktop = { width: 1440, height: 900 }

const trips: [string, Point, Point, typeof phone][] = [
  ["up to the header", [500, 600], [1370, 30], desktop],
  ["down to the floating cart", [300, 200], [1180, 830], desktop],
  ["straight up", [200, 700], [200, 40], phone],
  ["on a phone", [100, 500], [300, 760], phone],
  ["no distance", [200, 300], [200, 300], phone],
]
const shares = Array.from({ length: 101 }, (_, i) => i / 100)

describe("the photo's way to the cart", () => {
  it.each(trips)("leaves from the photo and ends in the cart icon: %s", (_name, from, to) => {
    expect(flightAt(from, to, 0)).toEqual(from)
    expect(flightAt(from, to, 1)).toEqual(to)
  })

  it.each(trips)("stays on the screen: %s", (_name, from, to, view) => {
    for (const t of shares) {
      const [x, y] = flightAt(from, to, t)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(view.width)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(view.height)
    }
  })

  it.each(trips)("never jumps: %s", (_name, from, to) => {
    const whole = Math.hypot(to[0] - from[0], to[1] - from[1])
    for (const t of shares.slice(1)) {
      const [x, y] = flightAt(from, to, t)
      const [px, py] = flightAt(from, to, t - 0.01)
      expect(Math.hypot(x - px, y - py)).toBeLessThan(0.03 * whole + 6)
    }
  })

  it("is thrown: it rises before it comes down to a cart below", () => {
    const heights = shares.map((t) => flightAt([300, 400], [1180, 830], t)[1])
    expect(Math.min(...heights)).toBeLessThan(385)
  })

  it("hardly moves at first when the cart button changes size under way", () => {
    const [x, y] = flightAt([300, 200], [1180, 830], 0.2)
    const [nx, ny] = flightAt([300, 200], [1030, 830], 0.2)
    expect(Math.hypot(nx - x, ny - y)).toBeLessThan(25)
  })
})

describe("the photo's size", () => {
  it("shrinks steadily from the photo to the icon", () => {
    expect(flightScale(0, 0.08)).toBe(1)
    expect(flightScale(1, 0.08)).toBeCloseTo(0.08)
    for (const t of shares.slice(1)) expect(flightScale(t, 0.08)).toBeLessThan(flightScale(t - 0.01, 0.08))
  })

  it("is still easy to recognise half way, without covering the page", () => {
    for (const end of [0.14, 0.065]) { // a photo on a card, and one in the product window
      expect(flightScale(0.5, end)).toBeGreaterThan(0.33)
      expect(flightScale(0.5, end)).toBeLessThan(0.5)
    }
  })
})
