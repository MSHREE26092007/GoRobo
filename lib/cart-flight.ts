/**
 * The way a part travels to the cart: straight runs and 45-degree corners, like a
 * trace on a circuit board. Pure geometry, in window pixels.
 */
export type Point = readonly [x: number, y: number]

const between = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

export function flightRoute(from: Point, to: Point, view: { width: number; height: number }): Point[] {
  const inside = ([x, y]: Point): Point => [between(x, 28, view.width - 28), between(y, 28, view.height - 28)]
  const [ax, ay] = inside(from)
  const [bx, by] = inside(to)
  // Lift the part first, then cross at one height, then lower it into the cart.
  const lane = between(Math.min(ay, by) - 70, 60, view.height - 28)
  const across = Math.abs(bx - ax)
  const dir = Math.sign(bx - ax)
  const c1 = Math.min(26, across / 2, Math.abs(ay - lane))
  const c2 = Math.min(26, across / 2, Math.abs(by - lane))
  const s1 = Math.sign(ay - lane)
  const s2 = Math.sign(by - lane)
  const route: Point[] = [[ax, ay], [ax, lane + c1 * s1], [ax + dir * c1, lane], [bx - dir * c2, lane], [bx, lane + c2 * s2], [bx, by]]
  return route.filter((p, i) => i === 0 || p[0] !== route[i - 1][0] || p[1] !== route[i - 1][1])
}

/** The point a share `t` (0 to 1) of the way along the route. */
export function routeAt(route: Point[], t: number): Point {
  const lengths = route.slice(1).map((p, i) => Math.hypot(p[0] - route[i][0], p[1] - route[i][1]))
  let left = between(t, 0, 1) * lengths.reduce((a, b) => a + b, 0)
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] && lengths[i] > 0) {
      const k = left / lengths[i]
      return [route[i][0] + (route[i + 1][0] - route[i][0]) * k, route[i][1] + (route[i + 1][1] - route[i][1]) * k]
    }
    left -= lengths[i]
  }
  return route[route.length - 1]
}

export const routePath = (route: Point[]) => "M" + route.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join("L")
