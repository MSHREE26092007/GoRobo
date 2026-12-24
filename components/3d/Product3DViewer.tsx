"use client"

import { Suspense, useEffect, useMemo, useRef, type RefObject } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import type { ModelId } from "@/lib/homepage-experience"
import { Dust, GroundShade, LabFloor, Workshop } from "./LabBackdrop"
import { damp, step, useModel, type ModelNodes } from "./Model"
import { ReadySignal, Stage, useStage } from "./Stage"
import type { SceneProps } from "./SceneLoader"

/** Written by the page's rotate buttons, read by the scene. */
export type TurnRequest = { yaw: number; pitch: number }

type Pose = { rotation: [number, number, number]; yaw: number; size: number; animate?: (n: ModelNodes, t: number) => void }

const POSES: Partial<Record<ModelId, Pose>> = {
  esp32: { rotation: [0.72, 0, 0], yaw: 0.5, size: 1.42 },
  "arduino-uno": { rotation: [0.66, 0, 0], yaw: 0.5, size: 1.5 },
  "gear-motor": { rotation: [0.1, 0, 0.12], yaw: -0.75, size: 1.5, animate: (n, t) => { n.rotor.rotation.x = t * 5 } },
  servo: { rotation: [0, 0, 0], yaw: 0.55, size: 1.75, animate: (n, t) => { n.horn.rotation.y = Math.sin(t * 3.4) * 1.35 } },
  ultrasonic: { rotation: [1.12, 0, 0], yaw: -0.45, size: 1.4 },
  bldc: { rotation: [0.16, 0, 0], yaw: 0.4, size: 1.95, animate: (n, t) => { n.rotor.rotation.y = t * 13 } },
  rover: { rotation: [0, 0, 0], yaw: -0.65, size: 1.65, animate: (n, t) => { for (let i = 0; i < 4; i++) n[`wheel_${i}`].rotation.z = -t * 4.5 } },
}
const DEFAULT_POSE: Pose = { rotation: [0, 0, 0], yaw: 0.4, size: 1.5 }

function Subject({ model }: { model: ModelId }) {
  const { root, nodes } = useModel(model)
  const { reducedMotion } = useStage()
  const pose = POSES[model] ?? DEFAULT_POSE
  const group = useRef<THREE.Group>(null)
  const age = useRef(0)

  // Centre every product and bring it to the same visual size.
  const fit = useMemo(() => {
    const box = new THREE.Box3().setFromObject(root)
    const centre = box.getCenter(new THREE.Vector3())
    const k = pose.size / (box.getSize(new THREE.Vector3()).length() / 2)
    return { k, offset: centre.multiplyScalar(-k).toArray() as [number, number, number] }
  }, [root, pose.size])

  useFrame((_, delta) => {
    age.current += step(delta)
    const t = age.current
    const grow = reducedMotion ? 1 : 1 - Math.pow(1 - Math.min(t / 0.45, 1), 4)
    group.current!.scale.setScalar(0.72 + 0.28 * grow)
    if (!reducedMotion) pose.animate?.(nodes, t)
  })

  return (
    <group ref={group}>
      <group rotation={pose.rotation}>
        <group position={fit.offset} scale={fit.k}><primitive object={root} dispose={null} /></group>
      </group>
    </group>
  )
}

function Turntable({ model, turn }: { model: ModelId; turn: RefObject<TurnRequest> }) {
  const { gl, camera, size } = useThree()
  const { reducedMotion, tier } = useStage()
  const table = useRef<THREE.Group>(null)
  const view = useRef({ yaw: 0, pitch: 0, idle: 0, dragging: false, x: 0, y: 0 })
  const pose = POSES[model] ?? DEFAULT_POSE

  useEffect(() => {
    turn.current.yaw = pose.yaw
    turn.current.pitch = 0
    view.current.yaw = pose.yaw - (reducedMotion ? 0 : 0.7)
  }, [model, pose.yaw, turn, reducedMotion])

  useEffect(() => {
    const el = gl.domElement
    const v = view.current
    const down = (e: PointerEvent) => { v.dragging = true; v.x = e.clientX; v.y = e.clientY; el.style.cursor = "grabbing" }
    const move = (e: PointerEvent) => {
      if (!v.dragging) return
      turn.current.yaw += (e.clientX - v.x) * 0.011
      if (e.pointerType !== "touch") turn.current.pitch += (e.clientY - v.y) * 0.007
      v.x = e.clientX
      v.y = e.clientY
      v.idle = 0
    }
    const up = () => { v.dragging = false; el.style.cursor = "grab" }
    el.style.cursor = "grab"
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
  }, [gl, turn])

  useFrame((_, delta) => {
    const dt = step(delta)
    const v = view.current
    v.idle += dt
    // Turns by itself until someone takes over, and picks up again later.
    if (!v.dragging && !reducedMotion && v.idle > 0.9) turn.current.yaw += dt * 0.62
    turn.current.pitch = THREE.MathUtils.clamp(turn.current.pitch, -0.35, 0.9)
    v.yaw = damp(v.yaw, turn.current.yaw, 9, dt)
    v.pitch = damp(v.pitch, turn.current.pitch, 9, dt)
    table.current!.rotation.set(v.pitch, v.yaw, 0, "XYZ")
    camera.position.set(0, 2.15, size.width / size.height < 1 ? 7.6 : 6.1)
    camera.lookAt(0, 1.32, 0)
  })

  return (
    <>
      <group position={[0, 1.42, 0]}>
        <group ref={table}>
          <Suspense fallback={null}><Subject key={model} model={model} /><ReadySignal /></Suspense>
        </group>
      </group>
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <cylinderGeometry args={[1.75, 1.85, 0.12, 64]} />
        <meshStandardMaterial color="#24282e" metalness={0.6} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.123, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[1.62, 1.645, 96]} />
        <meshBasicMaterial color="#6fd4ff" toneMapped={false} transparent opacity={0.8} />
      </mesh>
      <GroundShade position={[0, 0.13, 0]} radius={1.45} opacity={tier === "high" ? 0.35 : 0.7} />
    </>
  )
}

export default function Product3DViewer({ model, turn, ...props }: SceneProps & { model: ModelId; turn: RefObject<TurnRequest> }) {
  return (
    <Stage {...props} fresh ownReady camera={{ position: [0, 2.15, 6.1], fov: 36 }} shadowSize={2.6} keyLight={[3, 6.5, 4.5]}>
      <Workshop turn={-0.5} color="#3a4659" />
      <LabFloor />
      <Dust count={70} spread={[7, 4, 4]} />
      <Turntable model={model} turn={turn} />
    </Stage>
  )
}
