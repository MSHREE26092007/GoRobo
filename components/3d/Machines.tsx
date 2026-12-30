"use client"

import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import type { ModelId } from "@/lib/homepage-experience"
import { motionStep, useModel, type ModelNodes } from "./Model"
import { useStage } from "./Stage"

type V3 = [number, number, number]

/** Many copies of one named part, drawn with one call per material. */
export class Copies {
  readonly group = new THREE.Group()
  private readonly parts: { mesh: THREE.InstancedMesh; local: THREE.Matrix4 }[] = []
  private readonly m = new THREE.Matrix4()

  constructor(nodes: ModelNodes, part: string, count: number, shadows = true) {
    const source = nodes[part]
    source.updateWorldMatrix(true, true)
    const inverse = source.matrixWorld.clone().invert()
    source.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const mesh = new THREE.InstancedMesh(o.geometry, o.material, count)
      mesh.castShadow = shadows && o.castShadow
      mesh.receiveShadow = o.receiveShadow
      mesh.frustumCulled = false
      this.parts.push({ mesh, local: inverse.clone().multiply(o.matrixWorld) })
      this.group.add(mesh)
    })
  }

  set(i: number, matrix: THREE.Matrix4) {
    for (const p of this.parts) p.mesh.setMatrixAt(i, this.m.multiplyMatrices(matrix, p.local))
  }

  commit() {
    for (const p of this.parts) p.mesh.instanceMatrix.needsUpdate = true
  }

  dispose() {
    for (const p of this.parts) p.mesh.dispose()
  }
}

export function useCopies(model: ModelId, part: string, count: number, shadows = true) {
  const { nodes } = useModel(model)
  const copies = useMemo(() => new Copies(nodes, part, count, shadows), [nodes, part, count, shadows])
  useEffect(() => () => copies.dispose(), [copies])
  return copies
}

export type Spot = { at: V3; turn?: number; scale?: number | V3 }

export function matrixAt({ at, turn = 0, scale = 1 }: Spot, out = new THREE.Matrix4()) {
  const s = typeof scale === "number" ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale)
  return out.compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), s)
}

/** Fixed equipment: racks, columns, lamps, fences. `spots` must be a stable array. */
export function Fixed({ model, part, spots, shadows = true }: { model: ModelId; part: string; spots: Spot[]; shadows?: boolean }) {
  const copies = useCopies(model, part, spots.length, shadows)
  useMemo(() => {
    spots.forEach((s, i) => copies.set(i, matrixAt(s)))
    copies.commit()
  }, [copies, spots])
  return <primitive object={copies.group} dispose={null} />
}

const blur = new THREE.Color("#9aa4b2")

/** Quadcopter with spinning propellers. `move` places it each frame. */
export function Quadcopter({ move, scale = 0.075, children }: { move: (body: THREE.Group, t: number, dt: number) => void; scale?: number; children?: ReactNode }) {
  const { root, nodes } = useModel("drone")
  const { reducedMotion } = useStage()
  const body = useRef<THREE.Group>(null)
  const t = useRef(0)
  const discs = useMemo(() => [0, 1, 2, 3].map((i) => {
    const p = nodes[`prop_${i}`].position
    return [p.x, p.y + 1.65, p.z] as V3
  }), [nodes])
  useFrame((_, delta) => {
    const dt = reducedMotion ? 0 : motionStep(delta)
    t.current += dt
    // Not a multiple of the frame rate, so the blades never appear to stand still.
    for (let i = 0; i < 4; i++) nodes[`prop_${i}`].rotation.y += dt * 47 * (i % 2 ? 1 : -1)
    move(body.current!, t.current, dt)
  })
  return (
    <group ref={body}>
      <group scale={scale}>
        <primitive object={root} dispose={null} />
        {/* What the eye sees of a fast propeller: a faint disc. */}
        {!reducedMotion && discs.map((p, i) => (
          <mesh key={i} position={p} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[1.2, 6.6, 40]} />
            <meshBasicMaterial color={blur} transparent opacity={0.13} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        ))}
      </group>
      {children}
    </group>
  )
}

/** The 4WD rover at real scale. `move` returns the distance driven, which turns the wheels. */
export function Rover({ move, scale = 0.1, children }: { move: (body: THREE.Group, t: number, dt: number) => number; scale?: number; children?: ReactNode }) {
  const { root, nodes } = useModel("rover")
  const { reducedMotion } = useStage()
  const body = useRef<THREE.Group>(null)
  const t = useRef(0)
  useFrame((_, delta) => {
    const dt = reducedMotion ? 0 : motionStep(delta)
    t.current += dt
    const roll = move(body.current!, t.current, dt) / (3.25 * scale)
    for (let i = 0; i < 4; i++) nodes[`wheel_${i}`].rotation.z -= roll
    nodes.sensor.rotation.y = Math.sin(t.current * 3) * 0.6
  })
  return (
    <group ref={body}>
      <group scale={scale}><primitive object={root} dispose={null} /></group>
      {children}
    </group>
  )
}

/** Animation time for the moving parts of a scene. Stops for reduced motion. */
export function useSceneTime(rate = 1): RefObject<number> {
  const { reducedMotion } = useStage()
  const time = useRef(0)
  useFrame((_, delta) => {
    if (!reducedMotion) time.current += motionStep(delta) * rate
  }, -2)
  return time
}
