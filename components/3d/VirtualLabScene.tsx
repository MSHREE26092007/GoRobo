"use client"

import { useEffect, useMemo, useRef, type RefObject } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { LAB_ZONES, type LabZone } from "@/lib/homepage-experience"
import { armRest, RoboticArm, type ArmControl } from "./RoboticArm"
import { LabFloor, Workshop } from "./LabBackdrop"
import { Fixed, Quadcopter, Rover, useSceneTime, type Spot } from "./Machines"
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
    if (!reducedMotion) time.current += dt * 1.9
    const t = time.current

    crates.current!.children.forEach((c, i) => { c.position.x = 0.95 + ((t * 0.42 + i * 1.42) % 5.7) })
    sweep.current!.rotation.z = t * 1.5

    // Arm: pick from one side, place on the other.
    const phase = (t * 0.3) % 1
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
    const k = reducedMotion ? 60 : 4.5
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
      <RoboticArm control={arm} position={[0, 0.06, -0.1]} rotation={[0, -Math.PI / 2, 0]} scale={0.82} response={14} />
      <LabFleet />
      <SortingArm time={time} />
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

/** Second arm: sorts cartons at the end of the conveyor. */
function SortingArm({ time }: { time: RefObject<number> }) {
  const control = useRef<ArmControl>(armRest())
  useFrame(() => {
    const beat = (time.current * 0.42) % 2
    const over = THREE.MathUtils.smoothstep(beat, 0.2, 0.7) - THREE.MathUtils.smoothstep(beat, 1.2, 1.7)
    const low = Math.max(0, Math.cos(Math.PI * beat)) ** 6 + Math.max(0, -Math.cos(Math.PI * beat)) ** 6
    const swing = -0.2 + over * 1.7
    control.current.target = [Math.cos(swing) * 2.1, 2.5 - low * 0.9, Math.sin(swing) * 2.1]
    control.current.pitch = -Math.PI / 2 + (1 - low) * 0.25
    control.current.grip = beat < 1 ? 0.2 : 1
  })
  return <RoboticArm control={control} position={[6.75, 0.04, 1.55]} rotation={[0, -Math.PI / 2 - 0.25, 0]} scale={0.55} response={16} />
}

const pallets: Spot[] = [{ at: [6.6, 0.02, 0.35], scale: 0.62 }, { at: [-1.9, 0.02, 4.55], turn: 0.05, scale: 0.62 }, { at: [2.3, 0.02, -4.5], turn: 1.57, scale: 0.62 }]
const cartons: Spot[] = pallets.flatMap((p, i) => [[-0.2, 0.09], [0.2, 0.09], [0.02, 0.36]].slice(0, 3 - (i % 2)).map(([x, y]) => ({ at: [p.at[0] + x, p.at[1] + y, p.at[2]], turn: (x + i) * 0.2, scale: 0.6 }) as Spot))
const cabinets: Spot[] = [{ at: [2.3, 0.02, -2.4], turn: -0.3, scale: 0.75 }, { at: [-2.45, 0.02, -4.6], scale: 0.75 }]

/** Machines that keep moving between the zones. */
function LabFleet() {
  const factory = useModel("factory")
  const { tier } = useStage()
  const time = useSceneTime()
  const carriers = useRef<THREE.Group>(null)
  const loads = useMemo(() => [0, 1].map(() => {
    const g = new THREE.Group()
    const put = (name: string, x: number, y: number) => {
      const o = factory.nodes[name].clone(true)
      o.position.set(x, y, 0)
      g.add(o)
    }
    put("amr", 0, 0)
    put("carton", -0.33, 0.37)
    put("carton", 0.33, 0.37)
    return g
  }), [factory])
  useFrame(() => {
    // Laps of the main aisle around the centre station, corners rounded.
    carriers.current!.children.forEach((c, i) => {
      const a = -time.current * 0.55 + i * Math.PI
      const p = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** 0.55 * k
      const at = (q: number) => [p(Math.cos(q), 2.45), p(Math.sin(q), 1.0)] as const
      const [x, z] = at(a)
      const [x2, z2] = at(a - 0.03)
      c.position.set(x, 0.02, z * 4.35 - 0.1)
      c.rotation.y = -Math.atan2((z2 - z) * 4.35, x2 - x)
    })
  })
  const carrying = useMemo(() => {
    const o = factory.nodes.carton.clone(true)
    o.position.set(0, 0, 0)
    return o
  }, [factory])
  return (
    <>
      <group ref={carriers}>{loads.map((o, i) => <primitive key={i} object={o} dispose={null} scale={0.62} />)}</group>
      <Fixed model="factory" part="pallet" spots={pallets} />
      <Fixed model="factory" part="carton" spots={cartons} />
      <Fixed model="factory" part="cabinet" spots={cabinets} />
      <Rover scale={0.043} move={(b, t, dt) => {
        const a = t * 0.62 + 2.4
        b.position.set(Math.cos(a) * 1.72, 0.2, Math.sin(a) * 1.72 - 0.1)
        b.rotation.y = -a - Math.PI / 2
        return dt * 0.62 * 1.72
      }} />
      <Rover scale={0.04} move={(b, t, dt) => {
        const x = -7 + ((t * 1.25) % 14)
        b.position.set(x, 0.19, 4.95)
        b.rotation.y = Math.sin(t * 2) * 0.05
        return dt * 1.25
      }} />
      <Quadcopter move={(b, t) => {
        b.position.set(-4.9 + Math.sin(t * 1.3) * 0.4, 1.45 + Math.sin(t * 2) * 0.2, -2.7 + Math.cos(t * 1.05) * 0.34)
        b.rotation.set(Math.sin(t * 1.05) * 0.1, -0.7 + Math.sin(t * 0.6) * 0.4, Math.cos(t * 1.3) * 0.1)
      }} />
      {/* Flies cartons from the conveyor to the drone pad and back for more. */}
      {(tier === "high" ? [0, 1] : [0]).map((i) => (
        <Quadcopter key={i} scale={0.048} move={(b, t) => {
          const u = (t * 0.13 + i * 0.5) % 1
          const k = u < 0.5 ? u * 2 : 2 - u * 2
          const s = k * k * (3 - 2 * k)
          b.position.set(6.2 - s * 10.4, 2.7 + Math.sin(Math.PI * s) * 1.1 + i * 0.35, 3.1 - s * 5.4)
          b.rotation.set(0, u < 0.5 ? Math.PI - 0.48 : -0.48, -Math.sin(Math.PI * k) * 0.24, "YXZ")
          b.children[1].visible = u < 0.5
        }}>
          <primitive object={i ? carrying.clone(true) : carrying} dispose={null} scale={0.62} position={[0, -0.4, 0]} />
        </Quadcopter>
      ))}
    </>
  )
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
        const u = (time.current * 0.4 + k / per + i * 0.11) % 1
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
      <Workshop turn={0.2} color="#3d4a5e" />
      <LabFloor y={-0.56} size={70} color="#6f7b8c" />
      <Diorama selected={selected} onSelect={onSelect} labels={labels} />
    </Stage>
  )
}
