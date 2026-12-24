"use client"

import { useEffect, useMemo, type ReactNode } from "react"
import { useGLTF } from "@react-three/drei"
import * as THREE from "three"
import { modelUrl, type ModelId } from "@/lib/homepage-experience"
import { useStage } from "./Stage"

export type ModelNodes = Record<string, THREE.Object3D>

/**
 * Loads a GLB, gives it this canvas's materials and returns its named pivots.
 * Geometry is shared between instances; transforms are per instance.
 */
export function useModel(id: ModelId): { root: THREE.Group; nodes: ModelNodes } {
  // false, false: no Draco or Meshopt decoder, which the CSP would block.
  const { scene } = useGLTF(modelUrl(id), false, false)
  const { materials } = useStage()

  const model = useMemo(() => {
    const root = scene.clone(true)
    const nodes: ModelNodes = {}
    root.traverse((o) => {
      nodes[o.name] = o
      if (o instanceof THREE.Mesh) {
        const src = o.material as THREE.Material
        o.material = materials.get(src.name)
        o.castShadow = o.receiveShadow = !/^(led_|screen|hole)/.test(src.name)
      }
    })
    return { root, nodes }
  }, [scene, materials])

  // Frees GPU buffers with the canvas. The parsed geometry stays cached in
  // memory, so another scene using the same model does not download it again.
  useEffect(() => () => {
    model.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose()
    })
  }, [model])

  return model
}

type ModelProps = { id: ModelId; children?: ReactNode } & Partial<{
  position: [number, number, number]; rotation: [number, number, number]; scale: number
}>

export function Model({ id, children, ...props }: ModelProps) {
  const { root } = useModel(id)
  return (
    <group {...props}>
      <primitive object={root} dispose={null} />
      {children}
    </group>
  )
}

/** Next animation-loop step, capped so a paused scene never jumps on return. */
export const step = (delta: number) => Math.min(delta, 1 / 20)
export const damp = THREE.MathUtils.damp
