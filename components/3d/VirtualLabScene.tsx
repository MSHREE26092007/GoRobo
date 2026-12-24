"use client"

import { useEffect, useMemo, useRef, type RefObject } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { LAB_ZONES, type LabZone } from "@/lib/homepage-experience"
import { armRest, RoboticArm, type ArmControl } from "./RoboticArm"
import { damp, step, useModel } from "./Model"
import { pointer, Stage, useStage } from "./Stage"
import type { SceneProps } from "./SceneLoader"

export type ZoneId = LabZone["id"]

/** Where each zone sits in lab.glb (three.js axes), its label height and close-up camera. */
const PLACES: Record<ZoneId, { at: [number, number, number]; label: number; size: [number, number]; from: [number, number, number] }> = {
  robotics: { at: [0, 0, -0.1], label: 3.1, size: [3.6, 3.6], from: [2.6, 3.4, 7.2] },
  iot: { at: [4.9, 0, -2.7], label: 3.4, size: [4.2, 4.2], from: [1.5, 3.7, 1.9] },
  drone: { at: [-4.9, 0, -2.7], label: 2.9, size: [4.2, 4.2], from: [-1.5, 3.9, 1.7] },
  sensors: { at: [-4.9, 0, 2.75], label: 2.75, size: [4.2, 4.1], from: [-3.7, 2.8, 7.8] },
  automation: { at: [3.7, 0, 2.95], label: 1.75, size: [6.6, 3.7], from: [2.0, 3.0, 8.8] },
}
const GATEWAY: [number, number, number] = [4.95, 3.05, -4.15]

function Diorama({ selected, onSelect, labels }: { selected: ZoneId | null; onSelect: (id: ZoneId) => void; labels: RefObject<(HTMLElement | null)[]> }) {
  const lab = useModel("lab")
  const { reducedMotion } = useStage()
  const { camera, size, gl } = useThree()
  const time = useRef(0)
  const widths = useRef<number[]>([])
  const arm = useRef<ArmControl>(armRest())
  const crates = useRef<THREE.Group>(null)
  const sweep = useRef<THREE.Mesh>(null)
  const look = useRef(new THREE.Vector3(0, 0.4, 0))
  const goal = useMemo(() => ({ from: new THREE.Vector3(), to: new THREE.Vector3(), p: new THREE.Vector3() }), [])

  useEffect(() => { widths.current = [] }, [size.width])

  const crateParts = useMemo(() => {
    lab.nodes.crate.removeFromParent()
    return Array.from({ length: 4 }, () => lab.nodes.crate.clone(true))
  }, [lab])

  useFrame((_, delta) => {
    const dt = step(delta)
    if (!reducedMotion) time.current += dt
    const t = time.current

    crates.current!.children.forEach((c, i) => { c.position.x = 0.95 + ((t * 0.42 + i * 1.42) % 5.7) })
    sweep.current!.rotation.z = t * 1.5

    // Arm: pick from one side, place on the other.
    const phase = (t * 0.16) % 1
    const side = phase < 0.5 ? 1 : -1
    const local = (phase % 0.5) * 2
    const dip = Math.sin(Math.PI * THREE.MathUtils.clamp((local - 0.3) / 0.5, 0, 1))
    const swing = side * (0.75 - 1.5 * THREE.MathUtils.smoothstep(local, 0.82, 1))
    arm.current.target = [Math.cos(swing) * 1.75, 1.75 - dip * 1.15, Math.sin(swing) * 1.75]
    arm.current.pitch = -1.25 - dip * 0.3
    arm.current.grip = local > 0.55 ? (side > 0 ? 0 : 1) : side > 0 ? 1 : 0

    // Step back on narrower screens so the whole view still fits.
    const aspect = size.width / size.height
    if (selected) {
      const z = PLACES[selected]
      goal.from.set(...z.from)
      goal.to.set(z.at[0], 0.95, z.at[2])
      goal.from.sub(goal.to).multiplyScalar(Math.max(1, 1.35 / aspect)).add(goal.to)
    } else {
      goal.from.set(pointer.x * 1.1, 10.1 - pointer.y * 0.5, 14.8)
      goal.to.set(0, 0.1, aspect < 1.1 ? 0 : -0.55)
      goal.from.sub(goal.to).multiplyScalar(Math.max(1, 1.42 / aspect)).add(goal.to)
    }
    const k = reducedMotion ? 60 : 2.6
    camera.position.set(damp(camera.position.x, goal.from.x, k, dt), damp(camera.position.y, goal.from.y, k, dt), damp(camera.position.z, goal.from.z, k, dt))
    const l = look.current
    l.set(damp(l.x, goal.to.x, k, dt), damp(l.y, goal.to.y, k, dt), damp(l.z, goal.to.z, k, dt))
    camera.lookAt(l)
    camera.updateMatrixWorld()

    // Real HTML buttons follow their zones, so they stay focusable and readable.
    LAB_ZONES.forEach((zone, i) => {
      const el = labels.current[i]
      if (!el) return
      const z = PLACES[zone.id]
      const p = goal.p.set(z.at[0], z.label, z.at[2]).project(camera)
      const inside = Math.abs(p.x) < 1.05 && p.y < 0.86 && p.y > -1 && p.z < 1
      const half = (widths.current[i] ??= el.offsetWidth) / 2 + 6
      const x = THREE.MathUtils.clamp(((p.x + 1) / 2) * size.width, half, size.width - half)
      el.style.transform = `translate(-50%, -100%) translate(${x}px, ${((1 - p.y) / 2) * size.height}px)`
      el.style.visibility = inside ? "visible" : "hidden"
    })
  })

  useEffect(() => () => { gl.domElement.style.cursor = "" }, [gl])

  return (
    <>
      <primitive object={lab.root} dispose={null} />
      <RoboticArm control={arm} position={[0, 0.06, -0.1]} rotation={[0, -Math.PI / 2, 0]} scale={0.82} response={7} />
      <Quadcopter time={time} />
      <PatrolRover time={time} />
      <group ref={crates} position={[0, 0.86, 3.2]}>
        {crateParts.map((c, i) => <primitive key={i} object={c} dispose={null} />)}
      </group>
      <mesh ref={sweep} position={[-6.2, 1.48, 4]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[1.5, 32, 0, 0.75]} />
        <meshBasicMaterial color="#6fd4ff" transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <DataLinks time={time} />
      {LAB_ZONES.map((zone) => {
        const z = PLACES[zone.id]
        return (
          <group key={zone.id} position={z.at}>
            <mesh
              position-y={1.1} visible={false}
              onClick={(e) => { e.stopPropagation(); onSelect(zone.id) }}
              onPointerOver={() => { gl.domElement.style.cursor = "pointer" }}
              onPointerOut={() => { gl.domElement.style.cursor = "" }}
            >
              <boxGeometry args={[z.size[0], 2.2, z.size[1]]} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={0.075} visible={selected === zone.id}>
              <planeGeometry args={[z.size[0] + 0.16, z.size[1] + 0.16]} />
              <meshBasicMaterial color="#2f7df6" transparent opacity={0.16} depthWrite={false} toneMapped={false} />
            </mesh>
          </group>
        )
      })}
    </>
  )
}

function Quadcopter({ time }: { time: RefObject<number> }) {
  const { root, nodes } = useModel("drone")
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const t = time.current
    for (let i = 0; i < 4; i++) nodes[`prop_${i}`].rotation.y = t * 26 * (i % 2 ? 1 : -1)
    ref.current!.position.set(-4.9 + Math.sin(t * 0.7) * 0.28, 1.35 + Math.sin(t * 1.1) * 0.16, -2.7 + Math.cos(t * 0.55) * 0.24)
    ref.current!.rotation.set(Math.sin(t * 0.55) * 0.06, -0.7 + Math.sin(t * 0.3) * 0.25, Math.cos(t * 0.7) * 0.06)
  })
  return <group ref={ref} scale={0.075}><primitive object={root} dispose={null} /></group>
}

function PatrolRover({ time }: { time: RefObject<number> }) {
  const { root, nodes } = useModel("rover")
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    const a = time.current * 0.22 + 2.4
    ref.current!.position.set(Math.cos(a) * 2.35, 0.23, Math.sin(a) * 2.05 - 0.1)
    ref.current!.rotation.y = -a - Math.PI / 2
    for (let i = 0; i < 4; i++) nodes[`wheel_${i}`].rotation.z = -time.current * 2.6
  })
  return <group ref={ref} scale={0.047}><primitive object={root} dispose={null} /></group>
}

/** Pulses running from the IoT gateway to every other zone. */
function DataLinks({ time }: { time: RefObject<number> }) {
  const dots = useRef<THREE.InstancedMesh>(null)
  const curves = useMemo(() => LAB_ZONES.filter((z) => z.id !== "iot").map((z) => {
    const p = PLACES[z.id]
    const end = new THREE.Vector3(p.at[0], p.label - 0.5, p.at[2])
    const start = new THREE.Vector3(...GATEWAY)
    const mid = start.clone().lerp(end, 0.5).setY(Math.max(start.y, end.y) + 1)
    return new THREE.QuadraticBezierCurve3(start, mid, end)
  }), [])
  const tubes = useMemo(() => curves.map((c) => new THREE.TubeGeometry(c, 40, 0.012, 5)), [curves])
  useEffect(() => () => tubes.forEach((t) => t.dispose()), [tubes])
  const m = useMemo(() => ({ matrix: new THREE.Matrix4(), v: new THREE.Vector3() }), [])
  const per = 3
  useFrame(() => {
    curves.forEach((c, i) => {
      for (let k = 0; k < per; k++) {
        const u = (time.current * 0.22 + k / per + i * 0.11) % 1
        c.getPoint(u, m.v)
        const s = Math.sin(Math.PI * u)
        dots.current!.setMatrixAt(i * per + k, m.matrix.makeScale(s, s, s).setPosition(m.v))
      }
    })
    dots.current!.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      {tubes.map((g, i) => (
        <mesh key={i} geometry={g}><meshBasicMaterial color="#6fd4ff" transparent opacity={0.22} depthWrite={false} toneMapped={false} /></mesh>
      ))}
      <instancedMesh ref={dots} args={[undefined, undefined, curves.length * per]} frustumCulled={false}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshBasicMaterial color="#bfeaff" toneMapped={false} />
      </instancedMesh>
    </>
  )
}

export default function VirtualLabScene({ selected, onSelect, labels, ...props }: SceneProps & {
  selected: ZoneId | null; onSelect: (id: ZoneId) => void; labels: RefObject<(HTMLElement | null)[]>
}) {
  return (
    <Stage {...props} camera={{ position: [0, 10.2, 15.2], fov: 34 }} shadowSize={9} keyLight={[6, 11, 7]}>
      <Diorama selected={selected} onSelect={onSelect} labels={labels} />
    </Stage>
  )
}
