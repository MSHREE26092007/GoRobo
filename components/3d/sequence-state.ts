/** Rover parts in the order they are fitted. Keys match pivots in rover.glb. */
export const PARTS = [
  "deck_lower", "motor_0", "motor_1", "motor_2", "motor_3", "wheel_0", "wheel_1", "wheel_2", "wheel_3",
  "battery", "posts", "deck_upper", "driver", "board", "servo", "sensor",
] as const
export type PartName = (typeof PARTS)[number]

export type SequenceState = {
  /** 0 scattered, 1 lined up in the exploded view. */
  enter: Record<PartName, number>
  /** 0 exploded, 1 fitted. */
  join: Record<PartName, number>
  arm: { arrive: number; reach: number; grip: number }
  camera: { x: number; y: number; z: number; lookY: number }
  /** 0 parked, 1 driven forward with the sensor scanning. */
  drive: number
  /** Moves the story on by this many seconds. The scene calls it each frame, once the timeline has loaded. */
  play?: (dt: number) => void
}

const each = (v: number) => Object.fromEntries(PARTS.map((p) => [p, v])) as Record<PartName, number>

export const initialSequence = (): SequenceState => ({
  enter: each(0),
  join: each(0),
  arm: { arrive: 0, reach: 0, grip: 1 },
  camera: { x: 2.2, y: 2.6, z: 8.6, lookY: 1.3 },
  drive: 0,
})
