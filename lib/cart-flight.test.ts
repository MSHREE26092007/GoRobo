import { describe, expect, it } from "vitest"
import { flightRoute, routeAt, routePath, type Point } from "./cart-flight"

const phone = { width: 390, height: 844 }
const desktop = { width: 1440, height: 900 }

describe("the way to the cart", () => {
  const trips: [string, Point, Point, typeof phone][] = [
    ["up to the header", [500, 600], [1370, 96], desktop],
    ["down to the floating cart", [300, 200], [1180, 830], desktop],
    ["straight up", [200, 700], [200, 96], phone],
    ["on a phone", [100, 500], [300, 700], phone],
    ["no distance", [200, 300], [200, 300], phone],
  ]

  it.each(trips)("starts at the part and ends at the cart: %s", (_name, from, to, view) => {
    const route = flightRoute(from, to, view)
    expect(routeAt(route, 0)).toEqual(from)
    expect(routeAt(route, 1)[0]).toBeCloseTo(to[0])
    expect(routeAt(route, 1)[1]).toBeCloseTo(to[1])
  })

  it("stays on the screen, even for a part that is scrolled half out of view", () => {
    for (const from of [[-80, 1200], [2000, -50], [195, 400]] as Point[]) {
      const route = flightRoute(from, [370, 20], phone)
      for (let t = 0; t <= 1; t += 0.05) {
        const [x, y] = routeAt(route, t)
        expect(x).toBeGreaterThanOrEqual(28)
        expect(x).toBeLessThanOrEqual(phone.width - 28)
        expect(y).toBeGreaterThanOrEqual(28)
        expect(y).toBeLessThanOrEqual(phone.height - 28)
      }
    }
  })

  it("never jumps along the way", () => {
    const route = flightRoute([300, 200], [1180, 830], desktop)
    let last = routeAt(route, 0)
    for (let i = 1; i <= 100; i++) {
      const next = routeAt(route, i / 100)
      expect(Math.hypot(next[0] - last[0], next[1] - last[1])).toBeLessThan(25)
      last = next
    }
    expect(routePath(route)).toMatch(/^M300 200L/)
  })
})
