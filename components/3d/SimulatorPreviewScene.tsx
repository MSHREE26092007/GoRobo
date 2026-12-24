"use client"

import { Suspense, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import type { ModelId } from "@/lib/homepage-experience"
import { Dust, GroundShade, LabFloor, LightWall } from "./LabBackdrop"
import { damp, step, useModel } from "./Model"
import { pointer, Stage, useStage } from "./Stage"
import { SonarPings } from "./SonarPings"
import type { SceneProps } from "./SceneLoader"

export type PreviewKind = "rover" | "drone" | ModelId

const LANE = 9 // length of the repeating test track

/** Rover on a rolling test track. It slows and steers when a crate gets close. */
function RoverRun() {
  const rover = useModel("rover")
  const lab = useModel("lab")
  const { reducedMotion } = useStage()
  const body = useRef<THREE.Group>(null)
  const track = useRef<THREE.Group>(null)
  const s = useRef({ distance: 0, side: 0, wheel: 0, seen: 0 })
  const crates = useMemo(() => {
    lab.nodes.crate.removeFromParent()
    return [0, 1, 2].map(() => lab.nodes.crate.clone(true))
  }, [lab])

  useFrame((_, delta) => {
    if (reducedMotion) return
    const dt = step(delta)
    const v = s.current
    // Nearest crate ahead, and which side of the lane to pass it on.
    let near = Infinity
    let lane = 0
    track.current!.children.forEach((c, i) => {
      const x = LANE / 2 - ((v.distance + i * (LANE / 3)) % LANE)
      c.position.x = x
      const ahead = x - 1
      if (ahead > -1.9 && ahead < near) {
        near = ahead
        lane = i % 2 ? 0.62 : -0.62
      }
    })
    v.seen = damp(v.seen, near < 1.9 ? 1 : 0.25, 4, dt)
    const speed = near < 0.9 && near > 0 && Math.abs(v.side - lane) > 0.25 ? 0.5 : 1.25
    const before = v.side
    v.side = damp(v.side, near < 1.9 ? lane : 0, 1.9, dt)
    v.distance += speed * dt
    v.wheel -= (speed * dt) / 0.3
    body.current!.position.z = v.side
    body.current!.rotation.y = THREE.MathUtils.clamp(-(v.side - before) / Math.max(dt, 1e-3) * 0.55, -0.5, 0.5)
    rover.nodes.sensor.rotation.y = Math.sin(v.distance * 2.2) * 0.5
    for (let i = 0; i < 4; i++) rover.nodes[`wheel_${i}`].rotation.z = v.wheel
  })

  return (
    <>
      <group ref={body} position={[-0.6, 0.385, 0]}>
        <group scale={0.092}><primitive object={rover.root} dispose={null} /></group>
        <SonarPings position={[0.72, 0.8, 0]} strength={() => s.current.seen} reach={1.5} />
      </group>
      <group ref={track} position={[0, 0, 0]}>
        {crates.map((c, i) => <group key={i} position={[i * 3 - 1, 0, i % 2 ? -0.42 : 0.42]} scale={1.15}><primitive object={c} dispose={null} /></group>)}
      </group>
      <GroundShade position={[-0.6, 0.012, 0]} radius={1.5} opacity={0.55} />
    </>
  )
}

function DroneRun() {
  const { root, nodes } = useModel("drone")
  const { reducedMotion } = useStage()
  const body = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (reducedMotion) return
    const t = clock.elapsedTime
    for (let i = 0; i < 4; i++) nodes[`prop_${i}`].rotation.y = t * 30 * (i % 2 ? 1 : -1)
    body.current!.position.set(Math.sin(t * 0.8) * 0.75, 1.45 + Math.sin(t * 1.3) * 0.16, Math.sin(t * 1.6) * 0.35)
    body.current!.rotation.set(Math.cos(t * 1.6) * 0.12, -0.5 + Math.sin(t * 0.4) * 0.4, -Math.cos(t * 0.8) * 0.16)
  })
  return (
    <>
      <group ref={body} position={[0, 1.45, 0]} rotation={[0, -0.5, 0]} scale={0.105}><primitive object={root} dispose={null} /></group>
      <GroundShade position={[0, 0.012, 0]} radius={1.5} opacity={0.4} />
    </>
  )
}

/** A single board or sensor on the bench, turning slowly. */
function BoardRun({ model }: { model: ModelId }) {
  const { root } = useModel(model)
  const { reducedMotion } = useStage()
  const body = useRef<THREE.Group>(null)
  const fit = useMemo(() => {
    const box = new THREE.Box3().setFromObject(root)
    const k = 1.45 / (box.getSize(new THREE.Vector3()).length() / 2)
    return { k, offset: box.getCenter(new THREE.Vector3()).multiplyScalar(-k).toArray() as [number, number, number] }
  }, [root])
  useFrame(({ clock }) => {
    if (reducedMotion) return
    const t = clock.elapsedTime
    body.current!.rotation.y = 0.5 + Math.sin(t * 0.45) * 0.55
    body.current!.position.y = 1.4 + Math.sin(t * 0.9) * 0.06
  })
  return (
    <>
      <group ref={body} position={[0, 1.4, 0]} rotation={[0, 0.5, 0]}>
        <group rotation-x={0.85}><group position={fit.offset} scale={fit.k}><primitive object={root} dispose={null} /></group></group>
      </group>
      <GroundShade position={[0, 0.012, 0]} radius={1.4} opacity={0.45} />
    </>
  )
}

function ChaseCamera() {
  const { camera, size } = useThree()
  useFrame((_, delta) => {
    const dt = step(delta)
    const pull = size.width / size.height < 1.05 ? 1.22 : 1
    camera.position.set(
      damp(camera.position.x, (2.7 + pointer.x * 0.6) * pull, 3, dt),
      damp(camera.position.y, (2.35 + pointer.y * 0.3) * pull, 3, dt),
      damp(camera.position.z, 5.1 * pull, 3, dt),
    )
    camera.lookAt(0, 0.85, 0)
  })
  return null
}

export default function SimulatorPreviewScene({ kind, ...props }: SceneProps & { kind: PreviewKind }) {
  return (
    <Stage {...props} camera={{ position: [2.7, 2.35, 5.1], fov: 34 }} fog={[7, 16]} shadowSize={4}>
      <LightWall z={-6.5} count={11} />
      <LabFloor size={20} />
      <Dust count={60} />
      <ChaseCamera />
      <Suspense fallback={null}>
        {kind === "rover" ? <RoverRun /> : kind === "drone" ? <DroneRun /> : <BoardRun key={kind} model={kind} />}
      </Suspense>
    </Stage>
  )
}
