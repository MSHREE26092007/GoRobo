type Cut = {
  src: string
  /** The first frame, shown until the film plays. */
  poster: string
  /** What visitors see who get no film. */
  still: string
}

/**
 * The film of "From parts to a working robot", in one version for wide screens
 * and one for phones held upright. See docs/homepage-video.md for replacing it.
 */
export const BUILD_FILM: { label: string; wide: Cut; tall: Cut; steps: readonly number[]; finish: number } = {
  label: "A four-wheel robot rover being assembled from separate parts by a robot arm, then driving",
  wide: { src: "/videos/build-story-wide.mp4", poster: "/videos/build-story-wide.webp", still: "/videos/build-story-wide-still.webp" },
  tall: { src: "/videos/build-story-tall.mp4", poster: "/videos/build-story-tall.webp", still: "/videos/build-story-tall-still.webp" },
  /** The second at which each caption in SEQUENCE_STEPS starts. */
  steps: [0, 2.7, 5.7, 8.7, 11.7],
  /** The second at which the robot is finished. Scrolling to the end stops here; the film plays on and starts again. */
  finish: 15.5,
}

export const stepAt = (time: number) => Math.max(0, BUILD_FILM.steps.findLastIndex((from) => from <= time))

/** Stretch both 17.5-second cuts to a 30-second loop. Captions still use media time. */
export const BUILD_PLAYBACK_RATE = 17.5 / 30

/** Ease a wheel tick and take at least two seconds to traverse the full build. */
const FOLLOW = 7
const MAX_SPEED = 0.5
/** Seconds without scrolling after which the film plays by itself again. */
const QUIET = 0.6
/** Close enough to resume normal playback, in media seconds. */
const NEAR = 0.04

/**
 * Scrolling takes control of the film until the picture catches up.
 * The video player handles autoplay on either side of the scroll.
 */
export class FilmHead {
  playing = true
  private at = 0
  /** The second the film is on its way to, or null while it plays by itself. */
  private goal: number | null = null
  private quiet = 0

  constructor(private readonly end: number) {}

  get scrubbing() {
    return this.goal !== null
  }

  /** The visitor scrolled by this share of the section while the film showed second `now`. */
  scroll(by: number, now: number) {
    const from = this.goal ?? now
    if (!by || (by > 0 && from >= this.end)) return
    if (this.goal === null) this.at = now
    this.goal = Math.min(Math.max(Math.min(from, this.end) + by * this.end, 0), this.end)
    this.quiet = 0
  }

  /** The second to show now, or null when the film should play by itself. */
  tick(dt: number): number | null {
    if (this.goal === null) return null
    this.quiet += dt
    const change = (this.goal - this.at) * (1 - Math.exp(-FOLLOW * dt))
    const limit = this.end * MAX_SPEED * dt
    this.at += Math.max(-limit, Math.min(limit, change))
    if (this.quiet >= QUIET && Math.abs(this.goal - this.at) < NEAR) {
      this.at = this.goal
      this.goal = null
    }
    return this.at
  }
}
