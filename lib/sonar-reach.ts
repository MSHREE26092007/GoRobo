/** Where things are in the 3D rover preview, in its own units. The rover's sensor is at x = SENSOR and looks along +x. */
const SENSOR = 0.12
const CRATE = 0.5 * 1.15
/** The smallest wave is this far from the sensor already, see SonarPings. */
const FIRST = 0.12
const FREE = 1.5

/** How far the sound waves may grow: up to the front of a crate in their way. `aside` is how far the crate is beside the beam. */
export function reachTo(crate: number, aside: number) {
  const front = crate - CRATE / 2 - SENSOR
  if (front <= 0 || Math.abs(aside) > CRATE / 2 + 0.15) return FREE
  return Math.min(FREE, Math.max(0.2, front - FIRST))
}
