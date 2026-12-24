"use client"

import { useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { Backdrop, Ground } from "./Environment"
import { Fixed, Quadcopter, Rover, useSceneTime, type Spot } from "./Machines"
import { useModel } from "./Model"
import { lookIndex, SOLID } from "./materials"
import { Camera, type Shot } from "./MissionsScene"
import { useStage } from "./Stage"

type V3 = [number, number, number]
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

const BAY = 2.82
const side = (x: number, turn: number, odd: number, bays: number): Spot[] =>
  range(bays).filter((i) => i % 2 === odd).map((i) => ({ at: [x, 0, 3.2 - i * BAY], turn }))

const shot: Shot = (t, wide) => ({
  from: [Math.sin(t * 0.35) * 0.55 + (wide ? 0.2 : 0), 1.95 + Math.sin(t * 0.27) * 0.25, wide ? 7.4 - Math.sin(t * 0.2) * 0.8 : 10],
  to: [wide ? -0.35 : 0, wide ? 0.55 : -0.6, -8],
})

/** An aisle between pallet racks: carriers on the floor, drones reading the shelves. */
export function WarehouseMission() {
  const { tier } = useStage()
  const bays = tier === "high" ? 10 : 6
  const spots = useMemo(() => ({
    a: [...side(-3.1, Math.PI / 2, 0, bays), ...side(3.1, -Math.PI / 2, 1, bays)],
    b: [...side(-3.1, Math.PI / 2, 1, bays), ...side(3.1, -Math.PI / 2, 0, bays)],
    lamps: range(6).map((i): Spot => ({ at: [0, 5.1, 2 - i * 4.4], scale: 1.5 })),
    columns: range(4).flatMap((i) => [-4.6, 4.6].map((x): Spot => ({ at: [x, 0, 1 - i * 7.5] }))),
    pallets: [{ at: [-1.95, 0, -3.4], turn: 1.6 }, { at: [2.0, 0, 1.4], turn: 1.5 }] as Spot[],
    boxes: [[-2.0, 0.145, -3.65], [-1.95, 0.145, -3.02], [-1.98, 0.585, -3.3], [2.0, 0.145, 1.1], [2.02, 0.145, 1.72]].map((p, i): Spot => ({ at: p as V3, turn: i * 0.05 - 0.1 })),
  }), [bays])

  return (
    <>
      <Camera shot={shot} />
      <Backdrop place="indoor" turn={-0.2} color="#46525f" />
      <Ground surface="concrete" tile={5} size={64} color="#b5bac0" solid={0.4} roughness={0.72} />
      <AisleLines />
      <Fixed model="factory" part="rack_0" spots={spots.a} />
      <Fixed model="factory" part="rack_1" spots={spots.b} />
      <Fixed model="factory" part="lamp" spots={spots.lamps} shadows={false} />
      <Fixed model="factory" part="column" spots={spots.columns} shadows={false} />
      <Fixed model="factory" part="pallet" spots={spots.pallets} />
      <Fixed model="factory" part="carton" spots={spots.boxes} />
      <LoadedCarrier lane={-0.85} speed={2.4} from={-20} start={11} load="cartons" />
      <LoadedCarrier lane={0.85} speed={-2.9} from={9} start={9} load="totes" />
      <LoadedCarrier lane={-0.85} speed={2.4} from={-20} start={24} load="totes" />
      <Rover scale={0.062} move={(b, t, dt) => {
        const z = 5 - ((t * 1.7 + 4) % 22)
        b.position.set(0.1 + Math.sin(t * 1.1) * 0.16, 0.24, z)
        b.rotation.y = Math.PI / 2 + Math.cos(t * 1.1) * 0.1
        return dt * 1.7
      }} />
      <Scanner phase={0} height={2.3} side={-1} />
      <Scanner phase={0.5} height={3.3} side={1} />
    </>
  )
}

/** Painted lane markings, worn like the floor they are on. */
function AisleLines() {
  const { materials } = useStage()
  const paint = materials.get(SOLID)
  const lines = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.1, 40, 1, 1)
    const n = g.attributes.position.count
    // The shader reads occlusion, edge wear and the look from vertex colours.
    const look = lookIndex("yellow") / 255
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 0.35, look, 1]).flat(), 4))
    return g
  }, [])
  return [-1.72, 0, 1.72].map((x) => <mesh key={x} geometry={lines} material={paint} position={[x, 0.006, -9]} rotation-x={-Math.PI / 2} receiveShadow />)
}

function LoadedCarrier({ lane, speed, from, start, load }: { lane: number; speed: number; from: number; start: number; load: "cartons" | "totes" }) {
  const { nodes } = useModel("factory")
  const time = useSceneTime()
  const body = useRef<THREE.Group>(null)
  const parts = useMemo(() => {
    const pick = (name: string, at: V3, turn = 0) => {
      const o = nodes[name].clone(true)
      o.position.set(...at)
      o.rotation.y = turn
      return o
    }
    const base = [pick("amr", [0, 0, 0])]
    if (load === "totes") return [...base, ...[-0.36, 0.36].flatMap((x) => [0, 1, 2].map((i) => pick("tote", [x, 0.375 + i * 0.29, 0], Math.PI / 2)))]
    return [...base, pick("pallet", [0, 0.375, 0]), ...[-0.31, 0.31].flatMap((x) => [0, 1].map((i) => pick("carton", [x, 0.52 + i * 0.442, 0], (x + i) * 0.05)))]
  }, [nodes, load])
  useFrame(() => {
    const d = (time.current * Math.abs(speed) + start) % 29
    body.current!.position.z = from + Math.sign(speed) * d
  })
  return <group ref={body} position={[lane, 0, from]} rotation-y={speed > 0 ? -Math.PI / 2 : Math.PI / 2}>{parts.map((o, i) => <primitive key={i} object={o} dispose={null} />)}</group>
}

/** Drone that flies along the shelves and sweeps a thin light over the labels. */
function Scanner({ phase, height, side }: { phase: number; height: number; side: -1 | 1 }) {
  const beam = useRef<THREE.Mesh>(null)
  return (
    <Quadcopter scale={0.048} move={(b, t) => {
      const u = (t * 0.17 + phase) % 1
      const back = u < 0.5
      const k = back ? u * 2 : 2 - u * 2
      const s = k * k * (3 - 2 * k)
      b.position.set(side * 1.15 + Math.sin(t * 1.4) * 0.08, height + Math.sin(t * 2.1 + phase * 6) * 0.1, 2.4 - s * 15)
      const lean = (back ? -1 : 1) * Math.sin(Math.PI * k) * 0.22
      b.rotation.set(0, side > 0 ? 0 : Math.PI, 0, "YXZ")
      b.rotation.x = lean * side
      beam.current!.position.y = Math.sin(t * 5) * 0.55
    }}>
      <mesh ref={beam} position={[1.02, 0, 0]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[1.5, 0.018]} />
        <meshBasicMaterial color="#8fe3ff" transparent opacity={0.9} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} fog={false} />
      </mesh>
    </Quadcopter>
  )
}
