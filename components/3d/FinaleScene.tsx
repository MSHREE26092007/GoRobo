"use client"

import { useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { armRest, RoboticArm, type ArmControl } from "./RoboticArm"
import { Dust, GroundShade, LabFloor, Workshop } from "./LabBackdrop"
import { Fixed, Quadcopter, Rover, type Spot } from "./Machines"
import { damp, motionStep, step } from "./Model"
import { pointer, Stage, useStage } from "./Stage"
import type { SceneProps } from "./SceneLoader"

const ease = (t: number) => 1 - Math.pow(1 - THREE.MathUtils.clamp(t, 0, 1), 3)

const fences: Spot[] = [-5, -3, -1, 1, 3, 5].map((x) => ({ at: [x, 0, -3.4] }))
const racks: Spot[] = [-2, -1, 0, 1, 2].map((i) => ({ at: [i * 2.86, 0, -6.6] }))
const columns: Spot[] = [-6.2, -2.1, 2.1, 6.2].map((x) => ({ at: [x, 0, -4.6] }))
const lamps: Spot[] = [-4.4, 0, 4.4].map((x) => ({ at: [x, 5, -2.4], scale: 1.3 }))

/** Two arms work beside the title while rovers, carriers and drones keep crossing. */
function Lineup() {
  const { reducedMotion, tier } = useStage()
  const { camera, size } = useThree()
  const wide = size.width / size.height > 1.05
  const age = useRef(0)
  const left = useRef<ArmControl>(armRest())
  const right = useRef<ArmControl>(armRest())

  useFrame((_, delta) => {
    const dt = step(delta)
    age.current += motionStep(delta)
    const t = reducedMotion ? 20 : age.current
    const wake = ease(t / 1.2)
    // The two arms pick, lift and turn half a beat apart.
    ;[left, right].forEach((arm, i) => {
      const beat = (t * 0.55 + i * 0.5) % 2
      const over = THREE.MathUtils.smoothstep(beat, 0.25, 0.7) - THREE.MathUtils.smoothstep(beat, 1.25, 1.7)
      const low = Math.max(0, Math.cos(Math.PI * beat)) ** 6 + Math.max(0, -Math.cos(Math.PI * beat)) ** 6
      const s = i ? -1 : 1
      const swing = s * (-0.75 + over * 1.35)
      const c = arm.current
      c.target = [Math.cos(swing) * 2.05, 1.0 + wake * (1.35 - low * 1.1), Math.sin(swing) * 2.05]
      c.pitch = -1.05 - low * 0.45
      c.roll = over * s
      c.grip = beat > 0.98 ? 1 : 0.1
    })
    camera.position.set(
      damp(camera.position.x, pointer.x * 0.45 + Math.sin(t * 0.3) * 0.5, 3, dt),
      damp(camera.position.y, 1.85 + pointer.y * 0.2, 3, dt),
      (wide ? 10.8 : 15) + (1 - ease(t / 2.4)) * 2,
    )
    camera.lookAt(0, wide ? 0.55 : -0.15, 0)
  })

  const spread = wide ? 3.7 : 2.05
  const shade = tier === "high" ? 0.4 : 0.75
  const cross = (t: number, speed: number, start: number, width: number) => -width / 2 + ((t * speed + start) % width)
  return (
    <>
      <RoboticArm control={left} position={[-spread, 0, -0.7]} rotation={[0, -0.35, 0]} response={12} />
      <RoboticArm control={right} position={[spread, 0, -0.7]} rotation={[0, Math.PI + 0.35, 0]} response={12} />
      {[0, 1].map((i) => (
        <Rover key={i} scale={0.085} move={(b, t, dt) => {
          b.position.set(cross(t, 2, i * 8 + 7, 16), 0.345, 1.35 + Math.sin(t * 1.2 + i) * 0.14)
          b.rotation.y = -Math.cos(t * 1.2 + i) * 0.08
          return dt * 2
        }} />
      ))}
      <Quadcopter move={(b, t) => {
        b.position.set(cross(t, 2.6, 8, 15), (wide ? 2.95 : 3.35) + Math.sin(t * 1.8) * 0.12, -0.6 + Math.sin(t * 0.9) * 0.5)
        b.rotation.set(0.05 + Math.sin(t * 1.4) * 0.06, 0, -0.2)
      }} />
      <Quadcopter scale={0.045} move={(b, t) => {
        b.position.set(-cross(t, 2.1, 5, 15), 3.7 + Math.sin(t * 1.5) * 0.14, -2.7)
        b.rotation.set(0, Math.PI, -0.18, "YXZ")
      }} />
      <Fixed model="factory" part="fence" spots={fences} shadows={false} />
      <Fixed model="factory" part="rack_0" spots={racks} shadows={false} />
      <Fixed model="factory" part="column" spots={columns} shadows={false} />
      <Fixed model="factory" part="lamp" spots={lamps} shadows={false} />
      <GroundShade position={[-spread, 0.012, -0.7]} radius={1.9} opacity={shade} />
      <GroundShade position={[spread, 0.012, -0.7]} radius={1.9} opacity={shade} />
    </>
  )
}

export default function FinaleScene(props: SceneProps) {
  return (
    <Stage {...props} camera={{ position: [0, 1.75, 12], fov: 32 }} shadowSize={5.5} keyLight={[2.5, 8, 5]}>
      <Workshop />
      <LabFloor size={48} />
      <Dust count={140} />
      <Lineup />
    </Stage>
  )
}
