/** The way a product photo travels into the cart icon. Pure geometry, in window pixels. */
export type Point = readonly [x: number, y: number]

/** Where the middle of the photo is after a share `t` (0 to 1) of the way: a throw that rises a little first. */
export function flightAt(from: Point, to: Point, t: number): Point {
  const rise = Math.min(140, Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.28)
  // Bends near the start, so a cart button that changes size under way hardly moves the photo.
  const bend: Point = [from[0] + (to[0] - from[0]) * 0.3, Math.max(40, Math.min(from[1], to[1]) - rise)]
  const at = (i: 0 | 1) => (1 - t) ** 2 * from[i] + 2 * t * (1 - t) * bend[i] + t ** 2 * to[i]
  return [at(0), at(1)]
}

/** The photo's size on the way, as a share of its size on the page. Shrinks more towards the end, so it can be recognised for longer. */
export const flightScale = (t: number, end: number) => end ** (t ** 1.4)
