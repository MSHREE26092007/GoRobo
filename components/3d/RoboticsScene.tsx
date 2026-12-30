"use client"

import { useEffect, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { armRest, RoboticArm, type ArmControl } from "./RoboticArm"
import { Dust, GroundShade, LabFloor, Workshop } from "./LabBackdrop"
import { FloatingComponents, type Floater } from "./FloatingComponents"
import { damp, motionStep, step } from "./Model"
import { pointer, Stage, useStage } from "./Stage"
import type { SceneProps } from "./SceneLoader"

/** Places the gripper visits, in the arm's space, with a tool angle for each. */
const VISITS: { at: [number, number, number]; pitch: number; roll: number; grip: number }[] = [
  { at: [2.15, 1.95, 0.55], pitch: -0.95, roll: 0.2, grip: 1 },
  { at: [2.05, 1.55, 0.6], pitch: -1.2, roll: 0.2, grip: 0.25 },
  { at: [1.75, 2.55, -0.55], pitch: -0.45, roll: -0.5, grip: 0.8 },
  { at: [2.35, 1.6, -0.35], pitch: -0.7, roll: 0.5, grip: 0.4 },
]
const DWELL = 1.45

const WIDE: Floater[] = [
  { model: "esp32", position: [0.62, 0.98, 1.3], rotation: [0.62, 0.5, 0.18], scale: 0.18, spin: 0.42 },
  { model: "arduino-uno", position: [3.05, 3.15, -1.2], rotation: [0.95, -0.4, 0.3], scale: 0.16, spin: -0.23 },
  { model: "ultrasonic", position: [2.95, 1.75, 1.3], rotation: [1.15, -0.5, 0.1], scale: 0.14, spin: 0.26 },
  { model: "servo", position: [0.62, 3.3, -0.9], rotation: [0.3, 0.8, 0.35], scale: 0.125, spin: 0.34 },
  { model: "components", part: "gear", position: [1.95, 3.85, -0.6], rotation: [1.1, 0, 0.3], scale: 0.4, spin: 0.91 },
  { model: "components", part: "capacitor", position: [2.75, 0.62, 2.1], rotation: [0.5, 0, 0.6], scale: 0.32, spin: 0.52 },
  { model: "components", part: "ic", position: [1.2, 3.55, 0.5], rotation: [0.9, 0.3, 0], scale: 0.3, spin: -0.52 },
  { model: "components", part: "inductor", position: [0.75, 0.42, 2.2], rotation: [0.8, 0, 0.4], scale: 0.3, spin: 0.78 },
  { model: "components", part: "resistor", position: [0.5, 2.55, 1.1], rotation: [0.2, 0.4, 0.5], scale: 0.28, spin: 0.62 },
  { model: "components", part: "led", position: [3.35, 2.45, 0.1], rotation: [0.2, 0, 0.3], scale: 0.34, spin: 0.52 },
]

const COMPACT: Floater[] = [
  { model: "esp32", position: [-0.95, 0.95, 1.2], rotation: [0.7, 0.5, 0.18], scale: 0.17, spin: 0.42 },
  { model: "ultrasonic", position: [1.35, 2.5, -0.3], rotation: [1.1, -0.5, 0.1], scale: 0.14, spin: 0.26 },
  { model: "components", part: "gear", position: [-1.5, 2.2, -0.4], rotation: [1.1, 0, 0.3], scale: 0.36, spin: 0.91 },
  { model: "components", part: "capacitor", position: [1.45, 1.35, 1.1], rotation: [0.5, 0, 0.6], scale: 0.3, spin: 0.52 },
  { model: "components", part: "ic", position: [-0.2, 1.55, 0.9], rotation: [0.9, 0.3, 0], scale: 0.28, spin: -0.52 },
]

function Rig() {
  const { tier, reducedMotion } = useStage()
  const { camera, size, gl } = useThree()
  const wide = size.width / size.height > 1.05
  const world = useRef<THREE.Group>(null)
  const control = useRef<ArmControl>(armRest())
  const age = useRef(0)
  const spin = useRef({ value: 0, speed: 0, dragging: false, lastX: 0, lastTime: 0 })
  const look = useMemo(() => new THREE.Vector3(), [])

  // Horizontal drag turns the whole set. Vertical swipes still scroll the page.
  useEffect(() => {
    const el = gl.domElement
    const s = spin.current
    const down = (e: PointerEvent) => {
      s.dragging = true
      s.lastX = e.clientX
      s.lastTime = e.timeStamp
      s.speed = 0
    }
    const move = (e: PointerEvent) => {
      if (!s.dragging) return
      const turned = (e.clientX - s.lastX) * 0.006
      s.value += turned
      // Radians per second, so a flick coasts equally far at any refresh rate.
      s.speed = THREE.MathUtils.clamp((turned * 1000) / Math.max(e.timeStamp - s.lastTime, 8), -5, 5)
      s.lastX = e.clientX
      s.lastTime = e.timeStamp
    }
    const up = (e: PointerEvent) => {
      if (s.dragging && e.timeStamp - s.lastTime > 80) s.speed = 0
      s.dragging = false
    }
    el.addEventListener("pointerdown", down)
    window.addEventListener("pointermove", move, { passive: true })
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", up)
    return () => {
      el.removeEventListener("pointerdown", down)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", up)
    }
  }, [gl])

  useFrame((_, delta) => {
    const dt = step(delta)
    age.current += motionStep(delta)
    const t = age.current
    const s = spin.current
    if (!s.dragging) {
      s.value += s.speed * dt
      s.speed *= Math.exp(-3.5 * dt)
      s.value = damp(s.value, 0, 0.35, dt)
    }

    // The gripper tours its stops and leans a little toward the pointer.
    const visit = t / DWELL
    const i = Math.floor(visit)
    const from = VISITS[i % VISITS.length]
    const to = VISITS[(i + 1) % VISITS.length]
    // Ease through the whole reach, then let the gripper settle at the stop.
    const u = THREE.MathUtils.smoothstep(visit - i, 0.1, 0.85)
    const { lerp } = THREE.MathUtils
    const c = control.current
    c.target = [
      lerp(from.at[0], to.at[0], u) - pointer.x * 0.16,
      lerp(from.at[1], to.at[1], u) + pointer.y * 0.22,
      lerp(from.at[2], to.at[2], u) + pointer.x * 0.22,
    ]
    c.pitch = lerp(from.pitch, to.pitch, u)
    c.roll = lerp(from.roll, to.roll, u)
    c.grip = lerp(from.grip, to.grip, THREE.MathUtils.smoothstep(visit - i, 0.6, 0.95))

    if (world.current) world.current.rotation.y = damp(world.current.rotation.y, s.value + pointer.x * 0.1, 5, dt)

    const intro = reducedMotion ? 1 : 1 - Math.pow(1 - Math.min(t / 1.5, 1), 4)
    const [px, py, pz] = wide ? [0.35, 2.15, 9.3] : [0, 2.9, 15.6]
    camera.position.x = damp(camera.position.x, px + pointer.x * 0.5, 3, dt)
    camera.position.y = damp(camera.position.y, py + pointer.y * 0.28, 3, dt)
    camera.position.z = pz + (1 - intro) * 3.4
    camera.lookAt(look.set(wide ? 0.05 : 0, wide ? 1.75 : 3.45, 0))
  })

  const armAt: [number, number, number] = wide ? [2.1, 0, -0.1] : [0.85, 0, 0]
  return (
    <group ref={world}>
      <RoboticArm control={control} position={armAt} rotation={[0, Math.PI + 0.42, 0]} response={5} />
      <GroundShade position={[armAt[0], 0.012, armAt[2]]} radius={2.1} opacity={tier === "high" ? 0.45 : 0.8} />
      <FloatingComponents items={wide ? WIDE : COMPACT} />
      <Dust />
    </group>
  )
}

/** Hero scene: the robot arm among floating components in a dark lab. */
export default function RoboticsScene(props: SceneProps) {
  return (
    <Stage {...props} camera={{ position: [0.35, 2.15, 12.7], fov: 30 }} shadowSize={4.5}>
      <Workshop turn={0.25} />
      <LabFloor />
      <Rig />
    </Stage>
  )
}
