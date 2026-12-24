/**
 * Inverse kinematics for the homepage robot arm (public/models/robot-arm.glb).
 *
 * The arm yaws at its base, then pitches at the shoulder, elbow and wrist in a
 * single vertical plane, so two links solve exactly with the cosine rule.
 * Lengths are the pivot distances authored in scripts/3d/build_models.py.
 */
export const ARM = {
  shoulderHeight: 0.52 + 0.72,
  upper: 1.7,
  fore: Math.hypot(1.56, 0.17),
  /** The wrist pivot sits slightly above the forearm axis. */
  foreOffset: Math.atan2(0.17, 1.56),
  /** Wrist pivot to the middle of the gripper pads. */
  tool: 0.33 + 0.3 + 0.27,
} as const

export type ArmPose = { yaw: number; shoulder: number; elbow: number; wrist: number }
export type Vec3 = readonly [number, number, number]

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Joint angles (radians, three.js convention) that put the gripper at `target`
 * in the arm's own space. `toolPitch` is the gripper direction from horizontal;
 * -PI / 2 points straight down. Unreachable targets clamp to the nearest pose.
 */
export function solveArm(target: Vec3, toolPitch = -Math.PI / 2): ArmPose {
  const [x, y, z] = target
  const yaw = Math.atan2(-z, x)
  const r = Math.hypot(x, z) - ARM.tool * Math.cos(toolPitch)
  const h = y - ARM.tool * Math.sin(toolPitch) - ARM.shoulderHeight

  const raw = Math.hypot(r, h)
  const d = clamp(raw, ARM.upper - ARM.fore + 0.05, ARM.upper + ARM.fore - 0.01)
  const dir = Math.atan2(h, r)
  const bend = Math.acos(clamp((ARM.upper ** 2 + d ** 2 - ARM.fore ** 2) / (2 * ARM.upper * d), -1, 1))
  const upperAngle = dir + bend
  const ex = ARM.upper * Math.cos(upperAngle)
  const ey = ARM.upper * Math.sin(upperAngle)
  const foreAngle = Math.atan2(d * Math.sin(dir) - ey, d * Math.cos(dir) - ex)

  const shoulder = upperAngle - Math.PI / 2
  const elbow = foreAngle - ARM.foreOffset - shoulder
  return { yaw, shoulder, elbow, wrist: toolPitch - (elbow + shoulder) }
}

/** Forward kinematics: where the gripper ends up for a pose. */
export function gripperPosition(pose: ArmPose): Vec3 {
  const a1 = pose.shoulder + Math.PI / 2
  const a2 = pose.shoulder + pose.elbow
  const a3 = a2 + pose.wrist
  const r = ARM.upper * Math.cos(a1) + ARM.fore * Math.cos(a2 + ARM.foreOffset) + ARM.tool * Math.cos(a3)
  const y = ARM.shoulderHeight + ARM.upper * Math.sin(a1) + ARM.fore * Math.sin(a2 + ARM.foreOffset) + ARM.tool * Math.sin(a3)
  return [r * Math.cos(pose.yaw), y, -r * Math.sin(pose.yaw)]
}
