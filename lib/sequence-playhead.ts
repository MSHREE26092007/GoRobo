/** Seconds the build takes by itself, the finished robot drives, and it comes apart again. */
export const PLAY = 20
export const HOLD = 5
export const REWIND = 1.6
const STEPS = 5

/**
 * Where the assembly story stands, from 0 to 1. It plays by itself in a loop, and
 * scrolling pushes it along, so the scene moves whether or not the visitor does.
 */
export class Playhead {
  /** What to show now. Follows `goal` softly, so a mouse wheel does not make it jerk. */
  at = 0
  playing = true
  private goal = 0
  private held = 0
  private rewinding = false

  /** The visitor scrolled by this share of the section. */
  scroll(by: number) {
    if (!by) return
    this.rewinding = false
    this.held = 0
    this.goal = Math.min(Math.max(this.goal + by, 0), 1)
  }

  tick(dt: number) {
    if (this.playing) this.play(dt)
    this.at += (this.goal - this.at) * (1 - Math.exp(-14 * dt))
  }

  /** Jump to where it should be, for when no scene is drawing. */
  settle() {
    this.at = this.goal
  }

  get step() {
    return this.rewinding ? 0 : Math.min(STEPS - 1, Math.floor(this.at * STEPS))
  }

  private play(dt: number) {
    if (this.rewinding) {
      this.goal = Math.max(0, this.goal - dt / REWIND)
      this.rewinding = this.goal > 0
    } else if (this.goal < 1) {
      this.goal = Math.min(1, this.goal + dt / PLAY)
    } else if ((this.held += dt) >= HOLD) {
      this.held = 0
      this.rewinding = true
    }
  }
}
