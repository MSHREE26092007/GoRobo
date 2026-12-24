/** Rolling ground for the homepage rover mission. Repeats every PERIOD metres along X. */
export const PERIOD = 40

const TAU = Math.PI * 2

export function groundHeight(x: number, z: number): number {
  const a = (x / PERIOD) * TAU
  const swell = Math.sin(a * 2 + z * 0.21) * 0.28 + Math.sin(a * 5 - z * 0.43 + 1.3) * 0.13 + Math.cos(a * 3 + z * 0.62) * 0.12
  const bumps = Math.sin(a * 11 + z * 1.9) * 0.035 + Math.cos(a * 17 - z * 2.7 + 0.6) * 0.022
  // The far ground rises into low hills; the near ground stays drivable.
  const hills = Math.max(0, -z - 9) ** 1.2 * (0.045 + 0.03 * Math.sin(a * 2 + 0.7))
  return swell + bumps + hills
}

/** Side-to-side course the rover weaves along. */
export const courseZ = (x: number) => Math.sin((x / PERIOD) * TAU * 3) * 1.15

/** Where a rover stands at `x`: height, and the angles its four wheels give it. */
export function roverPose(x: number, half = 0.62, track = 0.5) {
  const z = courseZ(x)
  const heading = Math.atan2(courseZ(x + 0.05) - courseZ(x - 0.05), 0.1)
  const cos = Math.cos(heading)
  const sin = Math.sin(heading)
  const at = (f: number, s: number) => groundHeight(x + f * cos - s * sin, z + f * sin + s * cos)
  const fl = at(half, -track)
  const fr = at(half, track)
  const rl = at(-half, -track)
  const rr = at(-half, track)
  return {
    z,
    heading: -heading,
    y: (fl + fr + rl + rr) / 4,
    pitch: Math.atan2(fl + fr - rl - rr, 4 * half),
    roll: Math.atan2(fl + rl - fr - rr, 4 * track),
  }
}
