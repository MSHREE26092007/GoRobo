"use client"

import { useLayoutEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { step } from "./Model"
import { Backdrop, Ground, type GroundShift } from "./Environment"
import { useStage } from "./Stage"

/** Worn concrete workshop floor that fades into the backdrop. */
export function LabFloor({ size = 40, y = 0, color = "#8794a6", shift }: { size?: number; y?: number; color?: string; shift?: GroundShift }) {
  return <Ground surface="concrete" tile={5} size={size} y={y} color={color} solid={0.3} shift={shift} />
}

/** A real workshop behind the set, dimmed to keep text readable and the subject in front. */
export function Workshop({ turn = 0, color = "#46566e" }: { turn?: number; color?: string }) {
  return <Backdrop place="indoor" turn={turn} color={color} />
}

/** Soft contact shadow for devices without shadow maps. */
export function GroundShade({ radius = 2, opacity = 0.7, ...props }: { radius?: number; opacity?: number; position?: [number, number, number] }) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas")
    c.width = c.height = 128
    const g = c.getContext("2d")!
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 64)
    r.addColorStop(0, "rgba(0,0,0,1)")
    r.addColorStop(0.45, "rgba(0,0,0,0.55)")
    r.addColorStop(1, "rgba(0,0,0,0)")
    g.fillStyle = r
    g.fillRect(0, 0, 128, 128)
    return new THREE.CanvasTexture(c)
  }, [])
  useLayoutEffect(() => () => texture.dispose(), [texture])
  return (
    <group {...props}>
      <mesh rotation-x={-Math.PI / 2} renderOrder={1}>
        <planeGeometry args={[radius * 2, radius * 2]} />
        <meshBasicMaterial map={texture} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Slow dust in the light. Rotates as one object, so it costs one draw call. */
export function Dust({ count = 160, spread = [11, 5, 7] }: { count?: number; spread?: [number, number, number] }) {
  const { tier, reducedMotion } = useStage()
  const points = useRef<THREE.Points>(null)
  const n = tier === "high" ? count : Math.round(count / 2)
  const [sx, sy, sz] = spread
  const positions = useMemo(() => {
    const a = new Float32Array(n * 3)
    // Deterministic scatter keeps renders pure and posters repeatable.
    const rnd = (i: number, k: number) => {
      const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
      return s - Math.floor(s)
    }
    for (let i = 0; i < n; i++) {
      a[i * 3] = (rnd(i, 1) - 0.5) * sx
      a[i * 3 + 1] = rnd(i, 2) * sy
      a[i * 3 + 2] = (rnd(i, 3) - 0.5) * sz
    }
    return a
  }, [n, sx, sy, sz])
  useFrame(({ clock }, delta) => {
    if (!points.current || reducedMotion) return
    points.current.rotation.y += step(delta) * 0.03
    points.current.position.y = Math.sin(clock.elapsedTime * 0.22) * 0.12
  })
  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.016} color="#cfe0f5" transparent opacity={0.35} depthWrite={false} sizeAttenuation />
    </points>
  )
}
