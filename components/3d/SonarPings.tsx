"use client"

import { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { useSceneTime } from "./Machines"
import { useStage } from "./Stage"

const COUNT = 3
const LINE = new THREE.Color("#b0ffd7")
const GLOW = new THREE.Color("#3adc91")

/** A fine line with a soft glow that fades out towards both ends. The light is in the colours of its points, and is added to the scene. */
function arc() {
  const g = new THREE.RingGeometry(0.9, 1.06, 40, 28, -0.3, 0.6)
  const at = g.attributes.position
  const colours = new Float32Array(at.count * 3)
  for (let i = 0; i < at.count; i++) {
    const [x, y] = [at.getX(i), at.getY(i)]
    const off = Math.hypot(x, y) - 0.985
    const end = Math.max(0, Math.cos((Math.atan2(y, x) / 0.3) * (Math.PI / 2))) ** 0.8
    const [line, glow] = [end * Math.exp(-((off / 0.0075) ** 2)), end * 0.3 * Math.exp(-((off / 0.03) ** 2))]
    for (const [n, k] of (["r", "g", "b"] as const).entries()) colours[i * 3 + n] = LINE[k] * line + GLOW[k] * glow
  }
  g.setAttribute("color", new THREE.BufferAttribute(colours, 3))
  return g
}

const read = (v: number | (() => number)) => (typeof v === "function" ? v() : v)

type Props = {
  strength: () => number
  /** How far the arcs travel: up to whatever is in front of the sensor. */
  reach?: number | (() => number)
  /** Where the sensor points, in radians around the vertical. */
  turn?: () => number
  position?: [number, number, number]
}

/** Arcs that travel out from an ultrasonic sensor along +X. */
export function SonarPings({ strength, reach = 1.7, turn, ...props }: Props) {
  const aim = useRef<THREE.Group>(null)
  const group = useRef<THREE.Group>(null)
  const { reducedMotion } = useStage()
  const shape = useMemo(() => arc(), [])
  useEffect(() => () => shape.dispose(), [shape])
  const eye = useRef(new THREE.Vector3())
  const time = useSceneTime()
  useFrame(({ camera }) => {
    const s = reducedMotion ? 0 : strength()
    group.current!.visible = s > 0.02
    if (turn) aim.current!.rotation.y = turn()
    // Rolled around the beam towards the viewer, so that the arcs are never seen edge-on.
    const seen = aim.current!.worldToLocal(eye.current.copy(camera.position))
    group.current!.rotation.x = Math.atan2(-seen.y, seen.z)
    const far = read(reach)
    group.current!.children.forEach((o, i) => {
      const t = (time.current * 1.3 + i / COUNT) % 1
      o.scale.setScalar(0.12 + t * far)
      ;((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.sin(Math.PI * t) * s
    })
  })
  return (
    <group {...props}>
      <group ref={aim}>
        <group ref={group}>
          {Array.from({ length: COUNT }, (_, i) => (
            <mesh key={i} geometry={shape}>
              <meshBasicMaterial vertexColors transparent opacity={0} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  )
}
