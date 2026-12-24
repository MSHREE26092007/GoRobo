"use client"

import { useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { armBeat, beltShift, CYCLE, PITCH } from "@/lib/line-cycle"
import { Backdrop, Ground } from "./Environment"
import { Fixed, Quadcopter, useCopies, useSceneTime, type Spot } from "./Machines"
import { useModel } from "./Model"
import { Camera, type Shot } from "./MissionsScene"
import { armRest, RoboticArm, type ArmControl } from "./RoboticArm"
import { useStage } from "./Stage"

type V3 = [number, number, number]

const BELT_TOP = 0.855
const PLATE_TOP = BELT_TOP + 0.05
const CARRIERS = 7
const ARM_Z = -2.15

/** Stations left to right, and the part each one adds. `lift` is the gripper's height above the part. */
const STATIONS = [
  { x: -PITCH, tray: [-1.15, -1.0] as const, seat: [-0.17, 0.06, 0.02] as V3, lift: 0.1, scale: 0.098, turn: 0 },
  { x: 0, tray: [-1.15, -1.0] as const, seat: [0.24, 0.05, 0.06] as V3, lift: 0.12, scale: 0.1, turn: Math.PI / 2 },
  { x: PITCH, tray: [-1.2, -1.0] as const, seat: [0, 0.03, 0] as V3, lift: 0.34, scale: 0.98, turn: 0 },
]
const TRAY_TOP = 0.86

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const line: Spot[] = range(9).map((i) => ({ at: [(i - 4) * 2, 0, 0] }))
const fences: Spot[] = range(9).map((i) => ({ at: [(i - 4) * 2, 0, -3.9] }))
const racks: Spot[] = range(6).map((i) => ({ at: [(i - 2.5) * 2.85, 0, -8.2] }))
const racksB: Spot[] = range(5).map((i) => ({ at: [(i - 2) * 2.85, 0, -12.2] }))
const columns: Spot[] = [-7.6, -2.5, 2.6, 7.7].flatMap((x) => [{ at: [x, 0, -5.7] as V3 }, { at: [x, 0, -14] as V3 }])
const lamps: Spot[] = [-6, -2, 2, 6].flatMap((x) => [-3, -7, -11].map((z) => ({ at: [x, 5.6, z] as V3, scale: 1.25 })))
const cabinets: Spot[] = [{ at: [-4.5, 0, -3.1], turn: 0.1 }, { at: [4.6, 0, -3.1], turn: -0.1 }]
const stands: Spot[] = STATIONS.flatMap((s) => [0, 1, 2].map((i) => ({ at: [s.x + s.tray[0], i * 0.285, s.tray[1]] as V3, turn: Math.PI / 2, scale: 0.95 })))

const shot: Shot = (t, wide) => {
  const x = Math.sin(t * 0.32 - 0.5) * (wide ? 2.6 : 1.6)
  return { from: [x - 0.4, 2.75 + Math.cos(t * 0.3) * 0.25, wide ? 8.4 : 11.5], to: [x * 0.45 + (wide ? -0.3 : 0), wide ? 0.62 : -0.5, -1] }
}

/** Indexed assembly line: arms place parts while the belt stands still, then it moves on. */
export function LineMission() {
  const { tier, reducedMotion } = useStage()
  const time = useSceneTime()
  const still = reducedMotion ? CYCLE * 0.55 : 0
  const rollers = useCopies("factory", "roller", 9 * 12, false)
  const carriers = useCopies("factory", "fixture", CARRIERS)
  const board = useModel("esp32")
  const sensor = useModel("ultrasonic")
  const factory = useModel("factory")
  // Three separate parts lists: what sits on carriers, and what each arm is holding.
  const boards = useMemo(() => clones(board.root, CARRIERS + 1), [board])
  const sensors = useMemo(() => clones(sensor.root, CARRIERS + 1), [sensor])
  const housings = useMemo(() => {
    const h = factory.nodes.housing.clone(true)
    h.position.set(0, 0, 0)
    return clones(h, CARRIERS + 1)
  }, [factory])
  const sets = useMemo(() => [boards, sensors, housings], [boards, sensors, housings])
  const arms = [useRef<ArmControl>(armRest()), useRef<ArmControl>(armRest()), useRef<ArmControl>(armRest())]
  const m = useMemo(() => ({ a: new THREE.Matrix4(), b: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1), spin: new THREE.Euler() }), [])

  useFrame(() => {
    const beats = (time.current + still) / CYCLE
    const n = Math.floor(beats)
    const u = beats - n
    const belt = (n + beltShift(u)) * PITCH

    // Carriers enter on the left with nothing on them and collect a part at every station.
    const span = CARRIERS * PITCH
    const start = -(CARRIERS - 1) / 2 * PITCH
    for (let i = 0; i < CARRIERS; i++) {
      const x = start + ((belt + i * PITCH) % span)
      const stop = start + (((n + 1 + i) * PITCH) % span || span) // where it halts in this cycle
      m.a.makeTranslation(x, BELT_TOP, 0)
      carriers.set(i, m.a)
      STATIONS.forEach((s, k) => {
        const o = sets[k][i]
        const placed = stop > s.x + 0.1 || (stop > s.x - 0.1 && u >= 0.55)
        o.visible = placed
        if (placed) {
          o.position.set(x + s.seat[0], PLATE_TOP + s.seat[1], s.seat[2])
          o.rotation.y = s.turn
          o.scale.setScalar(s.scale)
        }
      })
    }
    carriers.commit()

    m.q.setFromEuler(m.spin.set(0, 0, -belt / 0.052))
    for (let i = 0; i < 9 * 12; i++) rollers.set(i, m.a.compose(m.v.set(-8.92 + i * 0.1667, 0.803, 0), m.q, m.one))
    rollers.commit()

    // Arms: from the tray, up, over to the belt, down, and back.
    const beat = armBeat(u)
    STATIONS.forEach((s, k) => {
      const held = sets[k][CARRIERS]
      const from: V3 = [s.x + s.tray[0], TRAY_TOP + s.lift, s.tray[1]]
      const to: V3 = [s.x + s.seat[0], PLATE_TOP + s.seat[1] + s.lift, s.seat[2]]
      const e = beat.swing
      const x = from[0] + (to[0] - from[0]) * e
      const z = from[2] + (to[2] - from[2]) * e + Math.sin(Math.PI * e) * 0.1
      const y = from[1] + (to[1] - from[1]) * e + (1 - beat.dip) * 0.62
      // World to arm space: the arm looks along +Z from its base.
      const c = arms[k].current
      c.target = [z - ARM_Z, y, -(x - s.x)]
      c.pitch = -Math.PI / 2 + (1 - beat.dip) * 0.12
      c.roll = 0
      c.grip = beat.holding ? 0.25 : 1
      held.visible = beat.holding
      held.position.set(x, y - s.lift, z)
      held.rotation.y = s.turn
      held.scale.setScalar(s.scale)
    })
  })

  return (
    <>
      <Camera shot={shot} />
      <Backdrop place="indoor" turn={0.3} color="#5a6675" />
      <Ground surface="concrete" tile={5} size={64} color="#aab0b8" solid={0.35} />
      <Fixed model="factory" part="conveyor" spots={line} />
      <Fixed model="factory" part="fence" spots={fences} shadows={false} />
      <Fixed model="factory" part="rack_0" spots={racks} shadows={false} />
      {tier === "high" && <Fixed model="factory" part="rack_1" spots={racksB} shadows={false} />}
      <Fixed model="factory" part="column" spots={columns} shadows={false} />
      <Fixed model="factory" part="lamp" spots={lamps} shadows={false} />
      <Fixed model="factory" part="cabinet" spots={cabinets} />
      <Fixed model="factory" part="tote" spots={stands} />
      <primitive object={rollers.group} dispose={null} />
      <primitive object={carriers.group} dispose={null} />
      {sets.map((set) => set.map((o, i) => <primitive key={i} object={o} dispose={null} />))}
      {STATIONS.map((s, k) => <RoboticArm key={k} control={arms[k]} position={[s.x, 0, ARM_Z]} rotation={[0, -Math.PI / 2, 0]} response={Infinity} />)}
      <Quadcopter
        scale={0.045}
        move={(b, t) => {
          const x = 8.5 - ((t * 3.1 + 3) % 17)
          b.position.set(x, 3.7 + Math.sin(t * 1.7) * 0.12, -5 + Math.sin(t * 0.8) * 0.4)
          b.rotation.set(0, Math.PI, 0.2, "YXZ")
        }}
      />
      <Carrier />
    </>
  )
}

/** Mobile robot crossing in front of the line with finished cartons. */
function Carrier() {
  const { nodes } = useModel("factory")
  const time = useSceneTime()
  const body = useRef<THREE.Group>(null)
  const parts = useMemo(() => {
    const pick = (name: string, x: number, y: number, z: number, turn = 0) => {
      const o = nodes[name].clone(true)
      o.position.set(x, y, z)
      o.rotation.y = turn
      return o
    }
    return [pick("amr", 0, 0, 0), pick("carton", -0.32, 0.37, 0, 0.04), pick("carton", 0.34, 0.37, 0.02, -0.03), pick("carton", 0, 0.81, 0, 0.1)]
  }, [nodes])
  useFrame(() => { body.current!.position.x = -9 + ((time.current * 2.3 + 6) % 18) })
  return <group ref={body} position={[-3, 0, 1.75]}>{parts.map((o, i) => <primitive key={i} object={o} dispose={null} />)}</group>
}

function clones(source: THREE.Object3D, n: number) {
  return range(n).map(() => source.clone(true))
}
