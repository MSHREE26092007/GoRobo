"use client"

import { useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { armRest, RoboticArm, type ArmControl } from "./RoboticArm"
import { Dust, GroundShade, LabFloor, LightWall } from "./LabBackdrop"
import { damp, step, useModel } from "./Model"
import { pointer, Stage, useStage } from "./Stage"
import type { SceneProps } from "./SceneLoader"

const ease = (t: number) => 1 - Math.pow(1 - THREE.MathUtils.clamp(t, 0, 1), 3)

/** Two arms flank the title, a rover rolls in and a drone passes overhead. */
function Lineup() {
  const rover = useModel("rover")
  const drone = useModel("drone")
  const { reducedMotion, tier } = useStage()
  const { camera, size } = useThree()
  const wide = size.width / size.height > 1.05
  const age = useRef(0)
  const roverRef = useRef<THREE.Group>(null)
  const droneRef = useRef<THREE.Group>(null)
  const left = useRef<ArmControl>(armRest())
  const right = useRef<ArmControl>(armRest())

  useFrame((_, delta) => {
    const dt = step(delta)
    age.current += dt
    const t = reducedMotion ? 20 : age.current

    const roll = ease(t / 4.2)
    const x = (1 - roll) * -6.5
    roverRef.current!.position.set(x + (wide ? 0 : -0.1), 0.42, 1.35)
    for (let i = 0; i < 4; i++) rover.nodes[`wheel_${i}`].rotation.z = -x / 0.325
    rover.nodes.sensor.rotation.y = Math.sin(t * 0.9) * 0.6

    const fly = ease((t - 0.8) / 3.6)
    droneRef.current!.position.set((1 - fly) * 6 + Math.sin(t * 0.5) * 0.55, (wide ? 2.95 : 3.35) + (1 - fly) * 1.6 + Math.sin(t * 1.1) * 0.09, -0.4 + Math.cos(t * 0.4) * 0.3)
    droneRef.current!.rotation.set(0.1 + Math.sin(t * 0.8) * 0.05, -Math.PI / 2 + Math.sin(t * 0.3) * 0.35, (1 - fly) * 0.35 + Math.cos(t * 0.5) * 0.07)
    if (!reducedMotion) for (let i = 0; i < 4; i++) drone.nodes[`prop_${i}`].rotation.y = t * 28 * (i % 2 ? 1 : -1)

    const wake = ease((t - 0.3) / 2.4)
    left.current.target = [1.35 + wake * 0.65, 1.0 + wake * 1.25 + Math.sin(t * 0.6) * 0.16, 0.25 + Math.sin(t * 0.42) * 0.35]
    right.current.target = [1.35 + wake * 0.65, 1.0 + wake * 1.25 + Math.sin(t * 0.6 + 1.6) * 0.16, -0.25 + Math.sin(t * 0.42 + 1.1) * 0.35]
    left.current.pitch = right.current.pitch = -0.95 + wake * 0.35
    left.current.roll = Math.sin(t * 0.5) * 0.5
    right.current.roll = -left.current.roll
    left.current.grip = right.current.grip = 0.5 + Math.sin(t * 0.9) * 0.5

    camera.position.set(
      damp(camera.position.x, pointer.x * 0.45, 3, dt),
      damp(camera.position.y, 1.75 + pointer.y * 0.2, 3, dt),
      (wide ? 10.8 : 15) + (1 - ease(t / 5)) * 2.6,
    )
    camera.lookAt(0, wide ? 0.55 : -0.15, 0)
  })

  const spread = wide ? 3.7 : 2.05
  const shade = tier === "high" ? 0.4 : 0.75
  return (
    <>
      <RoboticArm control={left} position={[-spread, 0, -0.7]} rotation={[0, -0.35, 0]} response={3} />
      <RoboticArm control={right} position={[spread, 0, -0.7]} rotation={[0, Math.PI + 0.35, 0]} response={3} />
      <group ref={roverRef} rotation-y={-0.3}><group scale={0.1}><primitive object={rover.root} dispose={null} /></group></group>
      <group ref={droneRef} scale={0.075}><primitive object={drone.root} dispose={null} /></group>
      <GroundShade position={[-spread, 0.012, -0.7]} radius={1.9} opacity={shade} />
      <GroundShade position={[spread, 0.012, -0.7]} radius={1.9} opacity={shade} />
    </>
  )
}

export default function FinaleScene(props: SceneProps) {
  return (
    <Stage {...props} camera={{ position: [0, 1.75, 12], fov: 32 }} fog={[9, 22]} shadowSize={5.5} keyLight={[2.5, 8, 5]}>
      <LightWall z={-7} count={13} />
      <LabFloor size={28} />
      <Dust count={140} />
      <Lineup />
    </Stage>
  )
}
