"use client"

import { useMemo, useRef, type RefObject } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { armRest, RoboticArm, type ArmControl } from "./RoboticArm"
import { Dust, GroundShade, LabFloor, Workshop } from "./LabBackdrop"
import type { GroundShift } from "./Environment"
import { damp, motionStep, step, useModel } from "./Model"
import { Stage, useStage } from "./Stage"
import { SonarPings } from "./SonarPings"
import { PARTS, type PartName, type SequenceState } from "./sequence-state"
import type { SceneProps } from "./SceneLoader"

const CM = 0.1
const RIDE_HEIGHT = 0.42
const WHEEL_RADIUS = 0.325
/** How fast the wheels turn once the rover drives, in radians per second. */
const CRUISE = 5
const HEADING = 0.16

/** Exploded-view offsets in centimetres, away from each part's fitted place. */
function explode(part: PartName, home: THREE.Vector3): [number, number, number] {
  const out = Math.sign(home.z)
  if (part.startsWith("wheel")) return [Math.sign(home.x) * 1.5, 0, out * 6.5]
  if (part.startsWith("motor")) return [Math.sign(home.x) * 0.8, 0, out * 3.2]
  switch (part) {
    case "battery": return [0, 2.6, 0]
    case "posts": return [0, 4.6, 0]
    case "deck_upper": return [0, 8.6, 0]
    case "driver": return [-0.6, 12.4, 0]
    case "board": return [0, 13.2, 0]
    case "servo": return [2.0, 9.6, 0]
    case "sensor": return [5.4, 9.4, 0]
    default: return [0, 0, 0]
  }
}

function Assembly({ state, road }: { state: RefObject<SequenceState>; road: GroundShift }) {
  const { nodes, root } = useModel("rover")
  const { tier } = useStage()
  const { camera, size } = useThree()
  const wide = size.width / size.height > 1.05
  const rover = useRef<THREE.Group>(null)
  const armGroup = useRef<THREE.Group>(null)
  const control = useRef<ArmControl>(armRest())
  const time = useRef(0)
  const wheelTurn = useRef(0)
  const lastDrive = useRef(0)

  const plan = useMemo(() => PARTS.map((name, i) => {
    const home = nodes[name].position.clone()
    const rotation = nodes[name].rotation.clone()
    const apart = home.clone().add(new THREE.Vector3(...explode(name, home)))
    const angle = i * 2.4
    const ring = 13 + (i % 4) * 3.4
    // First a loose cloud, reached from well outside the frame.
    const cloud = new THREE.Vector3(Math.cos(angle) * ring, 5 + ((i * 7) % 16), Math.sin(angle) * ring * 0.55)
    const far = cloud.clone().multiplyScalar(3.1).setY(cloud.y * 1.7 + 6)
    const tumble = new THREE.Vector3(Math.sin(i * 1.7) * 1.5, Math.cos(i * 2.3) * 2.2, Math.sin(i * 3.1) * 1.3)
    return { name, node: nodes[name], home, rotation, apart, cloud, far, tumble, phase: i * 1.31 }
  }), [nodes])

  const tmp = useMemo(() => ({ p: new THREE.Vector3(), rest: new THREE.Vector3(), hold: new THREE.Vector3(), look: new THREE.Vector3() }), [])

  useFrame((_, delta) => {
    const s = state.current
    const dt = step(delta)
    const motion = motionStep(delta)
    time.current += motion
    s.play?.(dt)
    const t = time.current
    if (!rover.current || !armGroup.current) return

    // The lower deck is the parent of every other part, so it keeps its place
    // and only drifts in from below.
    for (const part of plan) {
      const enter = s.enter[part.name]
      const join = s.join[part.name]
      const a = Math.min(enter * 2, 1)
      const b = Math.max(enter * 2 - 1, 0)
      if (part.name === "deck_lower") {
        part.node.position.set(0, (1 - a) * -14, 0)
        part.node.rotation.y = (1 - b) * 0.5
        continue
      }
      const p = tmp.p.copy(part.far).lerp(part.cloud, a).lerp(part.apart, b).lerp(part.home, join)
      const loose = (1 - b) * 0.9 + (1 - join) * 0.12
      p.y += Math.sin(t * 1.8 + part.phase) * loose
      part.node.position.copy(p)
      const turn = 1 - b
      part.node.rotation.set(
        part.rotation.x + part.tumble.x * turn, part.rotation.y + part.tumble.y * turn + (turn > 0 ? Math.sin(t * 0.3 + part.phase) * 0.2 * turn : 0),
        part.rotation.z + part.tumble.z * turn,
      )
    }

    const drive = s.drive
    rover.current.position.set(drive * 0.55, RIDE_HEIGHT, drive * 0.25)
    rover.current.rotation.y = -drive * HEADING + (1 - s.enter.deck_lower) * 0.35
    // Going back in the story rolls the wheels back, then they keep rolling once driving, over a floor that slides by.
    const roll = drive > 0.98 ? motion * CRUISE : 0
    road.current.x += roll * WHEEL_RADIUS * Math.cos(HEADING)
    road.current.y += roll * WHEEL_RADIUS * Math.sin(HEADING)
    wheelTurn.current -= (drive - lastDrive.current) * (0.9 / WHEEL_RADIUS) + roll
    lastDrive.current = drive
    if (s.join.wheel_0 > 0.99) for (let i = 0; i < 4; i++) nodes[`wheel_${i}`].rotation.z += wheelTurn.current

    // The arm rides in on its base, then follows the sensor it is holding.
    armGroup.current.position.set(1.75 + (1 - s.arm.arrive) * 6.5, 0, -2.05 - (1 - s.arm.arrive) * 0.6)
    armGroup.current.updateWorldMatrix(true, false)
    rover.current.updateWorldMatrix(true, true)
    nodes.sensor.getWorldPosition(tmp.hold)
    tmp.hold.x += 0.03
    tmp.hold.y += 0.42
    armGroup.current.worldToLocal(tmp.hold)
    tmp.rest.set(1.7, 2.1, 0.7).lerp(tmp.hold, s.arm.reach)
    control.current.target = [tmp.rest.x, tmp.rest.y, tmp.rest.z]
    control.current.pitch = THREE.MathUtils.lerp(-0.8, -Math.PI / 2, Math.min(s.arm.reach * 1.4, 1))
    control.current.grip = s.arm.grip

    const c = s.camera
    const pull = wide ? 1 : 1.62
    camera.position.x = damp(camera.position.x, c.x * pull * 0.92, 9, dt)
    camera.position.y = damp(camera.position.y, c.y * (wide ? 1 : 1.35), 9, dt)
    camera.position.z = damp(camera.position.z, c.z * pull, 9, dt)
    // Shift the subject clear of the captions: right on wide screens, up on tall ones.
    // The shift shrinks with distance so close-ups keep the whole rover in frame.
    const near = c.z / 8.6
    camera.lookAt(tmp.look.set((wide ? -1.15 * near : 0.15) + drive * 0.35, wide ? c.lookY : c.lookY - 0.95, wide ? 0.55 * near : 0))
  })

  return (
    <>
      <group ref={rover} position={[0, RIDE_HEIGHT, 0]}>
        <group scale={CM}><primitive object={root} dispose={null} /></group>
        <SonarPings position={[0.78, 0.86, 0]} strength={() => state.current.drive} />
      </group>
      <group ref={armGroup} rotation-y={Math.PI / 2 + 0.5}>
        <RoboticArm control={control} response={Infinity} scale={1} />
      </group>
      <GroundShade position={[0, 0.012, 0]} radius={1.7} opacity={tier === "high" ? 0.4 : 0.75} />
    </>
  )
}

export default function SequenceScene({ state, ...props }: SceneProps & { state: RefObject<SequenceState> }) {
  const road = useRef({ x: 0, y: 0 })
  return (
    <Stage {...props} camera={{ position: [2.2, 2.6, 8.6], fov: 34 }} shadowSize={4}>
      <Workshop turn={-0.35} color="#3a4659" />
      <LabFloor shift={road} />
      <Dust count={110} />
      <Assembly state={state} road={road} />
    </Stage>
  )
}
