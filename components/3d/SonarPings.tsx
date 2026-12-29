"use client"

import { useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { useSceneTime } from "./Machines"
import { useStage } from "./Stage"

const COUNT = 3

/** Arcs that travel out from an ultrasonic sensor along +X. */
export function SonarPings({ strength, reach = 1.7, ...props }: { strength: () => number; reach?: number; position?: [number, number, number] }) {
  const group = useRef<THREE.Group>(null)
  const { reducedMotion } = useStage()
  const time = useSceneTime()
  useFrame(() => {
    const s = reducedMotion ? 0 : strength()
    group.current!.visible = s > 0.02
    group.current!.children.forEach((o, i) => {
      const t = (time.current * 1.3 + i / COUNT) % 1
      o.scale.setScalar(0.15 + t * reach)
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial
      m.opacity = Math.sin(Math.PI * t) * 0.55 * s
    })
  })
  return (
    <group {...props}>
      <group ref={group} rotation-x={-Math.PI / 2}>
        {Array.from({ length: COUNT }, (_, i) => (
          <mesh key={i}>
            <ringGeometry args={[0.965, 1, 40, 1, -0.42, 0.84]} />
            <meshBasicMaterial color="#6fd4ff" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
