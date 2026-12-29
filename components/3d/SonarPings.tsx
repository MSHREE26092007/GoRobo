"use client"

import { useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { useStage } from "./Stage"

const COUNT = 3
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
  const eye = useRef(new THREE.Vector3())
  useFrame(({ clock, camera }) => {
    const s = reducedMotion ? 0 : strength()
    group.current!.visible = s > 0.02
    if (turn) aim.current!.rotation.y = turn()
    // Rolled around the beam towards the viewer, so that the arcs are never seen edge-on.
    const seen = aim.current!.worldToLocal(eye.current.copy(camera.position))
    group.current!.rotation.x = Math.atan2(-seen.y, seen.z)
    const far = read(reach)
    group.current!.children.forEach((o, i) => {
      const t = (clock.elapsedTime * 1.3 + i / COUNT) % 1
      o.scale.setScalar(0.12 + t * far)
      const fade = Math.sin(Math.PI * t) * s
      o.children.forEach((c, n) => { ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = fade * (n ? 0.2 : 0.9) })
    })
  })
  return (
    <group {...props}>
      <group ref={aim}>
        <group ref={group}>
          {Array.from({ length: COUNT }, (_, i) => (
            <group key={i}>
              {/* A fine line, and a soft glow around it. */}
              {[0.972, 0.9].map((inner, n) => (
                <mesh key={inner}>
                  <ringGeometry args={[inner, n ? 1.07 : 1, 48, 1, -0.3, 0.6]} />
                  <meshBasicMaterial color={n ? "#3adc91" : "#b0ffd7"} transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      </group>
    </group>
  )
}
