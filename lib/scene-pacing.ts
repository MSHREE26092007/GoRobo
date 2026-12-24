/** Decisions that keep the homepage's 3D scenes smooth. No DOM or three.js, so they can be tested alone. */

export type QualityStep = {
  /** Share of the full drawing resolution. */
  resolution: number
  /** Redraw shadows every n frames. */
  shadowEvery: number
  /** Whether scenes that start from now on may use real shadows and extra set dressing. */
  rich: boolean
}

export const QUALITY: readonly QualityStep[] = [
  { resolution: 1, shadowEvery: 1, rich: true },
  { resolution: 0.82, shadowEvery: 2, rich: true },
  { resolution: 0.68, shadowEvery: 2, rich: false },
  { resolution: 0.55, shadowEvery: 3, rich: false },
]
/** One past the last step: this device shows still images. */
export const STILLS = QUALITY.length

const WINDOW = 40
/** A device that is struggling shows it in fewer frames: judge after this long, in milliseconds. */
const LONGEST_WINDOW = 1200
const FEWEST = 5
/** Time ignored after a change, while the browser settles. */
const SETTLE = 400
/** Milliseconds per frame. A 60 Hz screen takes 16.7. */
const SMOOTH = 21
const SLOW = 40

/**
 * Watches frame times and lowers quality one step at a time until motion is
 * smooth. It uses the median, so a single hiccup never costs quality, and it
 * never raises quality again during a visit, so the picture does not pulse.
 */
export class FrameGovernor {
  private last = -1
  private skip = SETTLE
  private readonly times: number[] = []

  constructor(public level = 0) {}

  /** Forget the current measurement: after a pause in drawing, or while another scene starts. */
  rest() {
    this.last = -1
    this.skip = SETTLE
    this.times.length = 0
  }

  /** Feed the time of each drawn frame. Returns true when the level changed. */
  frame(now: number): boolean {
    if (now === this.last) return false // a second canvas in the same frame
    const took = now - this.last
    const first = this.last < 0
    this.last = now
    if (first || this.level >= STILLS) return false
    if (this.skip > 0) {
      this.skip -= took
      return false
    }
    this.times.push(took)
    const enough = this.times.length >= FEWEST && this.times.reduce((a, b) => a + b, 0) >= LONGEST_WINDOW
    if (this.times.length < WINDOW && !enough) return false
    const median = [...this.times].sort((a, b) => a - b)[this.times.length >> 1]
    this.times.length = 0
    if (median <= SMOOTH) return false
    const lowest = STILLS - 1
    if (this.level === lowest) {
      // Still images only for devices that cannot animate at all. Phones in
      // battery saver run steadily at 30 frames per second and keep the scene.
      if (median <= SLOW) return false
      this.level = STILLS
    } else this.level = Math.min(lowest, this.level + (median > SLOW ? 2 : 1))
    this.skip = SETTLE
    return true
  }
}

/**
 * Graphics built into the processor, and phone chips. They share memory with
 * everything else on the page, so they get the lighter scenes however many
 * processor cores there are.
 */
export function isModestGpu(renderer: string): boolean {
  if (/Intel.*\bArc\b.*\b[AB]\d{3}/i.test(renderer)) return false
  return /Intel|\bUHD\b|\bIris\b|Mali|Adreno|PowerVR|VideoCore|Radeon(\(TM\)| TM)? (Vega \d+ |\d{3}M |R\d )?Graphics|Radeon(\(TM\))? \d{3}M\b/i.test(renderer)
}

export const isSoftwareGpu = (renderer: string) => /SwiftShader|llvmpipe|softpipe|Basic Render/i.test(renderer)

/** Pixels a scene may draw per frame, whatever the size and density of the screen. */
export const PIXEL_BUDGET = { high: 1_900_000, low: 1_000_000 }
const DENSITY = { high: 1.5, low: 1.25 }

export function drawingDensity(width: number, height: number, screen: number, tier: "high" | "low", level: number): number {
  const fits = Math.sqrt(PIXEL_BUDGET[tier] / Math.max(width * height, 1))
  const step = QUALITY[Math.min(level, QUALITY.length - 1)]
  const wanted = Math.max(0.5, Math.min(screen, DENSITY[tier], fits) * step.resolution)
  return Math.floor(Math.min(wanted, fits) * 100) / 100 // rounded down, to stay within the budget
}
