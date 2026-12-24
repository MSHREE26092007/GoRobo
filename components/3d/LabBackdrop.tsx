"use client"

import { useLayoutEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { step } from "./Model"
import { BACKDROP, useStage } from "./Stage"

/** Dark workshop floor with a fine grid that fades into the background. */
export function LabFloor({ size = 26, y = 0, grid = true }: { size?: number; y?: number; grid?: boolean }) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas")
    c.width = c.height = 1024
    const g = c.getContext("2d")!
    const fade = g.createRadialGradient(512, 512, 30, 512, 512, 512)
    fade.addColorStop(0, "#1c2738")
    fade.addColorStop(0.4, "#111a28")
    fade.addColorStop(1, BACKDROP)
    g.fillStyle = fade
    g.fillRect(0, 0, 1024, 1024)
    if (grid) {
      for (let i = 0; i <= 32; i++) {
        g.strokeStyle = i % 4 === 0 ? "rgba(120,170,230,0.16)" : "rgba(120,170,230,0.06)"
        g.lineWidth = i % 4 === 0 ? 2 : 1
        g.beginPath()
        g.moveTo(i * 32, 0); g.lineTo(i * 32, 1024)
        g.moveTo(0, i * 32); g.lineTo(1024, i * 32)
        g.stroke()
      }
      const mask = g.createRadialGradient(512, 512, 160, 512, 512, 505)
      mask.addColorStop(0, "rgba(6,11,20,0)")
      mask.addColorStop(1, BACKDROP)
      g.fillStyle = mask
      g.fillRect(0, 0, 1024, 1024)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [grid])
  useLayoutEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow>
      <circleGeometry args={[size / 2, 64]} />
      <meshStandardMaterial map={texture} color="#6b7890" metalness={0.15} roughness={0.74} envMapIntensity={0.4} />
    </mesh>
  )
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

/** Wall of dim light panels far behind the subject, softened by fog. */
export function LightWall({ z = -7, count = 11 }: { z?: number; count?: number }) {
  const bars = useRef<THREE.InstancedMesh>(null)
  const frames = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 1.75
      const depth = z - Math.abs(x) * 0.12
      bars.current!.setMatrixAt(i, m.makeScale(0.045, 3.6, 0.03).setPosition(x, 2.7, depth))
      bars.current!.setColorAt(i, c.set(i % 5 === 2 ? "#ff8a3d" : "#6fb6ff").multiplyScalar(i % 5 === 2 ? 0.9 : 1.15))
      frames.current!.setMatrixAt(i, m.makeScale(1.5, 4.7, 0.12).setPosition(x + 0.87, 2.5, depth - 0.18))
    }
    bars.current!.instanceMatrix.needsUpdate = true
    bars.current!.instanceColor!.needsUpdate = true
    frames.current!.instanceMatrix.needsUpdate = true
  }, [count, z])
  return (
    <>
      <instancedMesh ref={frames} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial color="#121a27" metalness={0.6} roughness={0.5} />
      </instancedMesh>
      <instancedMesh ref={bars} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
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
    points.current.rotation.y += step(delta) * 0.018
    points.current.position.y = Math.sin(clock.elapsedTime * 0.22) * 0.12
  })
  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.022} color="#9fcaff" transparent opacity={0.5} depthWrite={false} sizeAttenuation />
    </points>
  )
}
