"use client"

import { useMemo, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { Backdrop } from "./Environment"
import { Fixed, Quadcopter, useCopies, useSceneTime, type Spot } from "./Machines"
import { useModel } from "./Model"
import { Stage } from "./Stage"
import type { SceneProps } from "./SceneLoader"

type V3 = [number, number, number]

const GAP = 1.12
const TRAYS = 13
const SPEED = 1.15
const LOOP = GAP * TRAYS

const rails: Spot[] = [-1, 0, 1].flatMap((i) => [-0.62, 0.62].map((x) => ({ at: [x, i * 6.4 - 3.2, -0.62] as V3, scale: [0.32, 1, 0.32] as V3 })))

/** What rides on the trays, tilted a little so it reads from the front. */
function useLoads() {
  const esp = useModel("esp32")
  const uno = useModel("arduino-uno")
  const servo = useModel("servo")
  const sonar = useModel("ultrasonic")
  const motor = useModel("bldc")
  const gearbox = useModel("gear-motor")
  const factory = useModel("factory")
  return useMemo(() => {
    const fit = (source: THREE.Object3D, width: number, tilt: number, turn = 0) => {
      const o = source.clone(true)
      o.position.set(0, 0, 0)
      const inner = new THREE.Group()
      inner.add(o)
      inner.rotation.set(tilt, turn, 0)
      inner.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(inner)
      const size = box.getSize(new THREE.Vector3())
      const k = width / Math.max(size.x, size.y * 1.4)
      const centre = box.getCenter(new THREE.Vector3())
      const g = new THREE.Group()
      inner.position.set(-centre.x, -box.min.y, -centre.z)
      g.add(inner)
      g.scale.setScalar(k)
      const holder = new THREE.Group()
      holder.add(g)
      return holder
    }
    const { housing, carton, tote } = factory.nodes
    const set = [
      fit(uno.root, 0.82, 0.75), fit(motor.root, 0.62, 0.15, 0.4), fit(carton, 0.66, 0, 0.25), fit(esp.root, 0.74, 0.8), fit(servo.root, 0.6, 0, -0.5),
      fit(housing, 0.78, 0, 0.15), fit(sonar.root, 0.76, 1.1), fit(gearbox.root, 0.8, 0.1, -0.6), fit(tote, 0.82, 0), fit(uno.root, 0.82, 0.75, 0.3),
    ]
    return Array.from({ length: TRAYS }, (_, i) => (i < set.length ? set[i] : set[(i * 3 + 1) % set.length].clone(true)))
  }, [esp, uno, servo, sonar, motor, gearbox, factory])
}

function Lift({ up }: { up: boolean }) {
  const time = useSceneTime()
  const trays = useCopies("factory", "fixture", TRAYS)
  const loads = useLoads()
  const { camera, size } = useThree()
  const m = useMemo(() => new THREE.Matrix4(), [])
  const drone = useRef(0)

  useFrame(() => {
    const p = camera as THREE.PerspectiveCamera
    // Keep the tray width constant whatever the width of the margin.
    const aspect = size.width / size.height
    const width = Math.max(1.42, aspect * 6.4)
    const z = width / aspect / (2 * Math.tan((p.fov * Math.PI) / 360))
    p.position.set(up ? 0.12 : -0.12, 0.9, z)
    p.lookAt(0, 0, 0)
    for (let i = 0; i < TRAYS; i++) {
      const y = ((time.current * SPEED + i * GAP) % LOOP) * (up ? 1 : -1) + (up ? -LOOP / 2 : LOOP / 2)
      trays.set(i, m.makeTranslation(0, y, 0))
      loads[i].position.set(0, y + 0.06, 0)
    }
    trays.commit()
  })

  return (
    <>
      <primitive object={trays.group} dispose={null} />
      {loads.map((o, i) => <primitive key={i} object={o} dispose={null} />)}
      <Fixed model="factory" part="column" spots={rails} />
      <Quadcopter scale={0.036} move={(b, t) => {
        drone.current = (t * 1.5 + 2) % 13
        b.position.set((up ? 1 : -1) * 0.95 + Math.sin(t * 1.3) * 0.16, (up ? 1 : -1) * (6.5 - drone.current), -0.9)
        b.rotation.set(0.18, Math.sin(t * 0.8) * 0.5, Math.sin(t * 1.3) * 0.12)
      }} />
    </>
  )
}

/** Parts lift that fills the empty margin beside a narrow column of text. */
export default function LiftScene({ side, ...props }: SceneProps & { side: "left" | "right" }) {
  return (
    <Stage {...props} camera={{ position: [0, 0.9, 12], fov: 24 }} shadowSize={5} keyLight={[side === "left" ? 3 : -3, 5, 7]}>
      <Backdrop place="indoor" turn={side === "left" ? 0.5 : -0.4} color="#5a6b80" />
      <Lift up={side === "left"} />
    </Stage>
  )
}
