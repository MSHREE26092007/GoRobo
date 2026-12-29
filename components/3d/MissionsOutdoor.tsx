"use client"

import { useEffect, useMemo, useRef, type RefObject } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { courseZ, groundHeight, PERIOD, roverPose } from "@/lib/terrain"
import { Backdrop, Ground } from "./Environment"
import { GroundShade } from "./LabBackdrop"
import { Fixed, Quadcopter, Rover, type Spot } from "./Machines"
import { damp, motionStep } from "./Model"
import { Camera, type Shot } from "./MissionsScene"
import { SonarPings } from "./SonarPings"
import { useShadowAt, useStage } from "./Stage"

type V3 = [number, number, number]
const rnd = (i: number, k: number) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return s - Math.floor(s)
}

// ── Rover on rough ground ───────────────────────────────────────────────────

const SPEED = 2.1

function useTerrain(low: boolean) {
  const geometry = useMemo(() => {
    const w = PERIOD * 2.5
    const d = 64
    const g = new THREE.PlaneGeometry(w, d, low ? 160 : 320, low ? 90 : 180)
    g.rotateX(-Math.PI / 2)
    g.translate(PERIOD / 2, 0, -18)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i)))
    g.computeVertexNormals()
    return g
  }, [low])
  useEffect(() => () => geometry.dispose(), [geometry])
  return geometry
}

/** Boulders, kept off the rover's course and repeated so the drive never ends. */
function scatter(count: number, kind: number): Spot[] {
  const out: Spot[] = []
  for (let i = 0; i < count; i++) {
    const x = rnd(i, kind + 1) * PERIOD
    const z = 5 - Math.pow(rnd(i, kind + 2), 1.4) * 30
    const s = 0.05 + Math.pow(rnd(i, kind + 3), 5) * (z < -7 ? 1.5 : 0.55)
    if (Math.abs(z - courseZ(x)) < 1.05 + s) continue
    for (const shift of [-PERIOD, 0, PERIOD]) {
      if (x + shift < -22 || x + shift > PERIOD + 24) continue
      out.push({ at: [x + shift, groundHeight(x, z) + s * 0.12, z], turn: rnd(i, kind + 4) * 6.28, scale: [s, s * (0.7 + rnd(i, kind + 5) * 0.5), s] })
    }
  }
  return out
}

export function TerrainMission() {
  const { tier, reducedMotion } = useStage()
  const low = tier === "low"
  const terrain = useTerrain(low)
  const x = useRef(3)
  // Ahead of the camera and the rover, so both see the same position in every frame.
  useFrame((_, delta) => {
    if (reducedMotion) return
    x.current += SPEED * motionStep(delta)
    if (x.current > PERIOD) x.current -= PERIOD // the ground repeats, so nobody sees this
  }, -2)
  useShadowAt(() => [x.current, 0])
  const rocks = useMemo(() => [0, 10, 20].map((k) => scatter(low ? 70 : 170, k)), [low])
  const shot = useMemo<Shot>(() => (t, wide) => {
    const p = x.current
    const swing = Math.sin(t * 0.25)
    return {
      from: [p + 2.3 + swing * 1.1, 1.6 + groundHeight(p, 5) * 0.5 + Math.cos(t * 0.3) * 0.2, wide ? 6.1 : 8.6],
      to: [p + (wide ? -0.5 : 0.1), groundHeight(p, 0) + (wide ? 0.3 : -0.6), 0],
    }
  }, [])

  return (
    <>
      <Camera shot={shot} />
      <Backdrop place="dawn" color="#cfc4d6" />
      <Ground surface="soil" tile={4} size={170} color="#d6cdb2" solid={0.45} geometry={terrain} />
      {rocks.map((spots, i) => <Fixed key={i} model="outdoor" part={`rock_${i}`} spots={spots} />)}
      <Rover move={(b, _t, dt) => {
        const p = roverPose(x.current)
        const k = dt === 0 ? 1000 : 14
        const d = Math.max(dt, 1 / 120)
        b.position.set(x.current, damp(b.position.y, p.y + 0.42, k, d), p.z)
        b.rotation.order = "YZX"
        b.rotation.set(damp(b.rotation.x, p.roll, k, d), p.heading, damp(b.rotation.z, p.pitch, k, d))
        return SPEED * dt
      }}>
        <GroundShade position={[0, -0.35, 0]} radius={1.5} opacity={0.75} />
        <SonarPings position={[0.78, 0.86, 0]} strength={() => 0.9} reach={2} />
      </Rover>
      <DustTrail at={x} count={low ? 26 : 60} />
    </>
  )
}

/** Dust kicked up behind the wheels. */
function DustTrail({ at, count }: { at: RefObject<number>; count: number }) {
  const { reducedMotion } = useStage()
  const mesh = useRef<THREE.InstancedMesh>(null)
  const next = useRef(0)
  const last = useRef(0)
  const puffs = useMemo(() => Array.from({ length: count }, () => ({ age: 9, life: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), size: 1 })), [count])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), s: new THREE.Vector3(), c: new THREE.Color() }), [])
  const texture = useMemo(() => {
    const c = document.createElement("canvas")
    c.width = c.height = 64
    const g = c.getContext("2d")!
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, "rgba(255,255,255,0.55)")
    r.addColorStop(0.5, "rgba(255,255,255,0.2)")
    r.addColorStop(1, "rgba(255,255,255,0)")
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(c)
  }, [])
  useEffect(() => () => texture.dispose(), [texture])
  useFrame(({ camera }, delta) => {
    const dt = reducedMotion ? 0 : motionStep(delta)
    // Dust already in the air moves back with the rover when the ground repeats.
    if (at.current < last.current - PERIOD / 2) for (const p of puffs) p.p.x -= PERIOD
    last.current = at.current
    next.current -= dt
    if (next.current <= 0 && dt > 0) {
      next.current = 0.9 / count
      const p = puffs.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b))
      const side = Math.random() < 0.5 ? -0.62 : 0.62
      const x = at.current - 0.75 - Math.random() * 0.15
      const z = courseZ(x) + side
      p.p.set(x, groundHeight(x, z) + 0.08, z)
      p.v.set(-0.5 - Math.random() * 0.5, 0.35 + Math.random() * 0.4, (Math.random() - 0.5) * 0.5)
      p.age = 0
      p.life = 0.7 + Math.random() * 0.7
      p.size = 0.35 + Math.random() * 0.5
    }
    puffs.forEach((p, i) => {
      p.age += dt
      const k = Math.min(p.age / p.life, 1)
      p.p.addScaledVector(p.v, dt * (1 - k))
      const s = k >= 1 ? 0 : p.size * (0.4 + k * 1.3)
      mesh.current!.setMatrixAt(i, tmp.m.compose(p.p, camera.quaternion, tmp.s.set(s, s, s)))
      // Additive blending fades to black, so brightness works as opacity.
      mesh.current!.setColorAt(i, tmp.c.setRGB(0.1, 0.075, 0.065).multiplyScalar((1 - k) ** 1.5))
    })
    mesh.current!.instanceMatrix.needsUpdate = true
    if (mesh.current!.instanceColor) mesh.current!.instanceColor.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false} renderOrder={3}>
      <planeGeometry />
      <meshBasicMaterial map={texture} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
    </instancedMesh>
  )
}

// ── Drone over a solar field ────────────────────────────────────────────────

const ROW = 5.6
const TABLE = 5.55

const flight = (t: number) => {
  // Along one row, across, and back along the next.
  const u = (t * 0.115) % 1
  const leg = u * 2
  const out = leg < 1
  const k = out ? leg : 2 - leg
  const s = k * k * (3 - 2 * k)
  return { x: -9 + s * 18, z: 0.35 - THREE.MathUtils.smoothstep(Math.abs(u - 0.5), 0.36, 0.5) * 0.2, dir: out ? 1 : -1, speed: Math.sin(Math.PI * k) }
}

const solarShot: Shot = (t, wide) => {
  const f = flight(t + 2.4)
  return { from: [f.x * 0.55 + 3.2, 3.9 + Math.sin(t * 0.3) * 0.35, wide ? 8.6 : 12.4], to: [f.x * 0.72 - (wide ? 0.6 : 0), wide ? 1.35 : 0.2, -2.5] }
}

export function SolarMission() {
  const { tier } = useStage()
  const rows = tier === "high" ? 6 : 4
  const tables = useMemo(() => {
    const out: Spot[] = []
    for (let r = 0; r < rows; r++) for (let i = -4; i <= 4; i++) out.push({ at: [i * TABLE + (r % 2) * 0.4, 0, 0.2 - r * ROW] as V3 })
    return out
  }, [rows])
  const beam = useRef<THREE.Group>(null)
  const drone = useRef(0)
  useShadowAt(() => [drone.current * 0.7, -1])

  return (
    <>
      <Camera shot={solarShot} />
      <Backdrop place="field" color="#e9e4dc" />
      <Ground surface="grass" tile={4.5} size={120} color="#b2d873" solid={0.3} />
      <Fixed model="outdoor" part="solar" spots={tables} />
      <Quadcopter scale={0.085} move={(b, t) => {
        const f = flight(t + 2.4)
        drone.current = f.x
        b.position.set(f.x, 3.55 + Math.sin(t * 1.9) * 0.08, f.z + 0.3)
        b.rotation.set(Math.sin(t * 1.3) * 0.04, 0, -f.dir * f.speed * 0.24, "YXZ")
        beam.current!.rotation.z = f.dir * f.speed * 0.24
        beam.current!.children[0].scale.x = 0.85 + Math.sin(t * 9) * 0.15
      }}>
        <group ref={beam}>
          <mesh position={[0, -1.02, 0]}>
            <cylinderGeometry args={[0.03, 0.95, 1.75, 4, 1, true, Math.PI / 4]} />
            <meshBasicMaterial color="#9fe4ff" transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} fog={false} />
          </mesh>
        </group>
      </Quadcopter>
      <Rover scale={0.06} move={(b, t, dt) => {
        b.position.set(-9 + ((t * 1.3 + 7) % 20), 0.24, 3.1)
        b.rotation.y = Math.sin(t * 0.9) * 0.06
        return dt * 1.3
      }} />
    </>
  )
}
