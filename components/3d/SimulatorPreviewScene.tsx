"use client"

import { Suspense, useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import type { ModelId } from "@/lib/homepage-experience"
import { Dust, GroundShade, LabFloor, Workshop } from "./LabBackdrop"
import { Fixed, Quadcopter, type Spot } from "./Machines"
import { damp, step, useModel } from "./Model"
import { pointer, ReadySignal, Stage, useStage } from "./Stage"
import { SonarPings } from "./SonarPings"
import { reachTo } from "@/lib/sonar-reach"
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
  const shift = useRef({ x: 0, y: 0 })
  const s = useRef({ distance: 0, side: 0, wheel: 0, seen: 0, reach: 1.5 })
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
    let reach = 1.5
    track.current!.children.forEach((c, i) => {
      const x = LANE / 2 - ((v.distance + i * (LANE / 3)) % LANE)
      c.position.x = x
      const ahead = x - 1
      if (ahead > -1.9 && ahead < near) {
        near = ahead
        lane = i % 2 ? 0.62 : -0.62
        reach = reachTo(x, v.side - c.position.z)
      }
    })
    v.seen = damp(v.seen, near < 1.9 ? 1 : 0.55, 8, dt)
    // The sound stops at the crate.
    v.reach = damp(v.reach, reach, 10, dt)
    const speed = near < 0.9 && near > 0 && Math.abs(v.side - lane) > 0.25 ? 1.1 : 2.7
    const before = v.side
    v.side = damp(v.side, near < 1.9 ? lane : 0, 4.2, dt)
    v.distance += speed * dt
    shift.current.x = v.distance
    v.wheel -= (speed * dt) / 0.3
    body.current!.position.z = v.side
    body.current!.rotation.y = THREE.MathUtils.clamp(-(v.side - before) / Math.max(dt, 1e-3) * 0.3, -0.5, 0.5)
    rover.nodes.sensor.rotation.y = Math.sin(v.distance * 1.6) * 0.5
    for (let i = 0; i < 4; i++) rover.nodes[`wheel_${i}`].rotation.z = v.wheel
  })

  return (
    <>
      <group ref={body} position={[-0.6, 0.385, 0]}>
        <group scale={0.092}><primitive object={rover.root} dispose={null} /></group>
        <SonarPings position={[0.72, 0.8, 0]} strength={() => s.current.seen} reach={() => s.current.reach} turn={() => rover.nodes.sensor.rotation.y} />
      </group>
      <group ref={track} position={[0, 0, 0]}>
        {crates.map((c, i) => <group key={i} position={[i * 3 + 1.3, 0, i % 2 ? -0.42 : 0.42]} scale={1.15}><primitive object={c} dispose={null} /></group>)}
      </group>
      <LabFloor shift={shift} />
      <GroundShade position={[-0.6, 0.012, 0]} radius={1.5} opacity={0.55} />
    </>
  )
}

const gates: Spot[] = [-1.9, 1.9].flatMap((x) => [{ at: [x, 0, -1.6], scale: [0.6, 0.42, 0.6] }] as Spot[])

function DroneRun() {
  return (
    <>
      <Quadcopter scale={0.092} move={(b, t) => {
        b.position.set(Math.sin(t * 1.5) * 1.35, 1.5 + Math.sin(t * 2.3) * 0.22, Math.sin(t * 3) * 0.6)
        b.rotation.set(Math.cos(t * 3) * 0.24, -0.5 + Math.sin(t * 0.7) * 0.4, -Math.cos(t * 1.5) * 0.3)
      }} />
      <Fixed model="factory" part="column" spots={gates} />
      <LabFloor />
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
    body.current!.rotation.y = 0.5 + Math.sin(t * 1.1) * 0.6
    body.current!.position.y = 1.4 + Math.sin(t * 1.8) * 0.07
  })
  return (
    <>
      <group ref={body} position={[0, 1.4, 0]} rotation={[0, 0.5, 0]}>
        <group rotation-x={0.85}><group position={fit.offset} scale={fit.k}><primitive object={root} dispose={null} /></group></group>
      </group>
      <LabFloor />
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
    <Stage {...props} ownReady camera={{ position: [2.7, 2.35, 5.1], fov: 34 }} shadowSize={4}>
      <Workshop turn={0.5} color="#4a586c" />
      <Dust count={60} />
      <ChaseCamera />
      <Suspense fallback={null}>
        {kind === "rover" ? <RoverRun /> : kind === "drone" ? <DroneRun /> : <BoardRun key={kind} model={kind} />}
        <ReadySignal />
      </Suspense>
    </Stage>
  )
}
