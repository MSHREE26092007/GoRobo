"use client"

import { useRef, type RefObject } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { solveArm, type Vec3 } from "@/lib/arm-kinematics"
import { damp, step, useModel } from "./Model"

export type ArmControl = {
  /** Gripper target in the arm's own space. */
  target: [number, number, number]
  /** Gripper direction from horizontal; -PI / 2 points straight down. */
  pitch: number
  roll: number
  /** 0 closed, 1 open. */
  grip: number
}

export const armRest = (): ArmControl => ({ target: [1.9, 1.7, 0.4], pitch: -0.7, roll: 0, grip: 1 })

type RoboticArmProps = {
  control: RefObject<ArmControl>
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: number
  /** How quickly joints settle. Infinity follows the target exactly. */
  response?: number
}

/** The robot arm. Scenes move `control.target`; the joints follow by inverse kinematics. */
export function RoboticArm({ control, response = 6, ...props }: RoboticArmProps) {
  const { root, nodes } = useModel("robot-arm")
  const eased = useRef(new THREE.Vector3())
  const started = useRef(false)

  useFrame((_, delta) => {
    const c = control.current
    const dt = step(delta)
    const t = eased.current
    if (!started.current || response === Infinity) {
      t.set(...c.target)
      started.current = true
    } else {
      t.set(damp(t.x, c.target[0], response, dt), damp(t.y, c.target[1], response, dt), damp(t.z, c.target[2], response, dt))
    }
    const pose = solveArm(t.toArray() as unknown as Vec3, c.pitch)
    nodes.j1.rotation.y = pose.yaw
    nodes.j2.rotation.z = pose.shoulder
    nodes.j3.rotation.z = pose.elbow
    nodes.j5.rotation.z = pose.wrist
    nodes.j6.rotation.x = c.roll
    const open = 0.075 + 0.085 * c.grip
    nodes.finger_l.position.z = -open
    nodes.finger_r.position.z = open
  })

  return (
    <group {...props}>
      <primitive object={root} dispose={null} />
    </group>
  )
}
