/**
 * Timing for the homepage assembly line. One cycle: an arm lifts a part from
 * its tray, swings over the belt, lowers it onto the carrier and returns, while
 * the belt moves only when no arm is down on it.
 */
export const CYCLE = 1.9
/** Distance the belt advances per cycle, in metres. */
export const PITCH = 2.6

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export type ArmBeat = {
  /** 0 over the tray, 1 over the belt. */
  swing: number
  /** 0 raised, 1 lowered onto the tray or belt. */
  dip: number
  holding: boolean
}

/** What an arm does at `u`, the fraction (0 to 1) of the current cycle. */
export function armBeat(u: number): ArmBeat {
  const swing = smooth(0.12, 0.42, u) - smooth(0.68, 0.94, u)
  const down = (centre: number) => smooth(centre - 0.13, centre - 0.03, u) - smooth(centre + 0.03, centre + 0.13, u)
  return { swing, dip: Math.max(down(0), down(0.55), down(1)), holding: u < 0.55 }
}

/** How far the belt has moved in this cycle, 0 to 1. Finished before the arms come down. */
export const beltShift = (u: number) => smooth(0.02, 0.38, u)
