import wide from "./distance-bench-wide.json"
import tall from "./distance-bench-tall.json"

/**
 * The distance test on the homepage: where things are in the rendered pictures of the bench.
 * Both JSON files come from scripts/3d/build_bench.py. Distances are centimetres from the
 * sensor's face, which is at x = 0; y runs across the bench and z upwards.
 */
export type BenchView = {
  size: number[]
  /** Three rows that turn (x, y, z, 1) into (u w, v w, w), with u and v from 0 to 1 over the picture. */
  camera: number[][]
  /** Size of one box on the sheet, and where each belongs in the picture. */
  cell: number[]
  places: number[][]
}
export const VIEWS: Record<"wide" | "tall", BenchView> = { wide, tall }

export const NEAR = 5
export const FAR = 100
const STEP = 5
/** Boxes in one row of the sheet. */
export const COLUMNS = 5

/** The place of a point on the bench in picture pixels. `w` is its distance from the camera. */
export function onPicture({ camera, size }: BenchView, [x, y, z]: readonly [number, number, number]) {
  const [u, v, w] = camera.map((r) => r[0] * x + r[1] * y + r[2] * z + r[3])
  return { x: (u / w) * size[0], y: (v / w) * size[1], w }
}

/** Which drawn box to use for a distance, and how to move and scale it so that its foot stands exactly there. */
export function boxAt(view: BenchView, cm: number) {
  const index = Math.min(view.places.length - 1, Math.max(0, Math.round((cm - NEAR) / STEP)))
  const drawn = onPicture(view, [NEAR + index * STEP, 0, 0])
  const now = onPicture(view, [cm, 0, 0])
  const scale = drawn.w / now.w
  const [x, y] = view.places[index]
  return { index, scale, x: now.x + (x - drawn.x) * scale, y: now.y + (y - drawn.y) * scale }
}

/** Centimetres a second. Real sound is about 380 times as fast. */
export const WAVE_SPEED = 90
const RINGS = 3
const GAP = 3

/** The sound waves on their way `seconds` after a ping, with a box at `cm`. `reach` is where each crosses the line of sight. */
export function waves(cm: number, seconds: number) {
  const found: { reach: number; back: boolean; ring: number }[] = []
  for (let ring = 0; ring < RINGS; ring++) {
    const gone = seconds * WAVE_SPEED - ring * GAP
    if (gone <= 0 || gone >= cm * 2) continue
    found.push(gone <= cm ? { reach: gone, back: false, ring } : { reach: cm * 2 - gone, back: true, ring })
  }
  return found
}

/** How a picture lies in a frame that it fills completely. */
export function cover(size: readonly number[], width: number, height: number) {
  const scale = Math.max(width / size[0], height / size[1])
  return { scale, x: (width - size[0] * scale) / 2, y: (height - size[1] * scale) / 2 }
}
