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

/** How quickly the picture catches up with the scrolling. */
const FOLLOW = 14
/** Seconds without scrolling after which the film plays by itself again. */
const QUIET = 0.2
/** Closer than this, in seconds, the picture has caught up. While playing it always trails a little. */
const NEAR = { playing: 0.1, paused: 0.01 }

/**
 * Where the visitor's scrolling takes the film. The film plays by itself, and
 * scrolling pushes it along or back on top of that, so it never stands still.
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
    if (this.playing) this.goal += dt
    this.at += (this.goal - this.at) * (1 - Math.exp(-FOLLOW * dt))
    if (this.quiet > QUIET && Math.abs(this.goal - this.at) < (this.playing ? NEAR.playing : NEAR.paused)) this.goal = null
    return this.at
  }
}
