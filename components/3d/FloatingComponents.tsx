"use client"

import { useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import type { ModelId } from "@/lib/homepage-experience"
import { motionStep, useModel } from "./Model"
import { useStage } from "./Stage"

export type Floater = {
  model: ModelId
  /** Pick one named part out of the model instead of the whole thing. */
  part?: string
  position: [number, number, number]
  rotation?: [number, number, number]
  scale: number
  /** Turn rate in radians per second. */
  spin?: number
  drift?: number
}

/** Electronics hanging in the air: each bobs and turns on its own rhythm. */
export function FloatingComponents({ items, delay = 0.3 }: { items: Floater[]; delay?: number }) {
  return items.map((f, i) => <FloatingPart key={`${f.model}-${f.part ?? ""}-${i}`} {...f} index={i} delay={delay + i * 0.09} />)
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4)

function FloatingPart({ model, part, position, rotation = [0, 0, 0], scale, spin = 0.12, drift = 0.09, index, delay }: Floater & { index: number; delay: number }) {
  const { root, nodes } = useModel(model)
  const { reducedMotion } = useStage()
  const group = useRef<THREE.Group>(null)
  const age = useRef(0)
  const object = useMemo(() => {
    if (!part) return root
    const o = nodes[part]
    o.position.set(0, 0, 0)
    return o
  }, [root, nodes, part])

  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    const dt = motionStep(delta)
    age.current += dt
    const t = age.current
    const grow = reducedMotion ? 1 : easeOut(THREE.MathUtils.clamp((t - delay) / 0.7, 0, 1))
    g.scale.setScalar(Math.max(scale * grow, 1e-4))
    if (reducedMotion) return
    const phase = index * 1.9
    g.position.set(
      position[0] + Math.sin(t * 0.7 + phase) * drift * 0.6,
      position[1] + Math.sin(t * 1.15 + phase) * drift - (1 - grow) * 0.6,
      position[2] + Math.cos(t * 0.6 + phase) * drift * 0.6,
    )
    g.rotation.set(rotation[0] + Math.sin(t * 0.9 + phase) * 0.09, rotation[1] + t * spin, rotation[2] + Math.cos(t * 0.8 + phase) * 0.08)
  })

  return (
    <group ref={group} position={position} rotation={rotation} scale={scale}>
      <primitive object={object} dispose={null} />
    </group>
  )
}
