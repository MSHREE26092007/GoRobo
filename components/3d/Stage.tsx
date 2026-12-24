"use client"

import { createContext, Suspense, useContext, useEffect, useCallback, useMemo, useRef, useState, type ReactNode } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { PerformanceMonitor } from "@react-three/drei"
import * as THREE from "three"
import { MaterialLibrary } from "./materials"
import type { SceneProps } from "./SceneLoader"
import type { LiveTier } from "./scene-tier"

export const BACKDROP = "#060b14"

type StageInfo = { materials: MaterialLibrary; tier: LiveTier; reducedMotion: boolean }
const StageContext = createContext<StageInfo | null>(null)

export function useStage() {
  const ctx = useContext(StageContext)
  if (!ctx) throw new Error("useStage must be used inside <Stage>")
  return ctx
}

/** Pointer position over the window, -1 to 1 on both axes. Shared by all scenes. */
export const pointer = { x: 0, y: 0 }

function usePointerTracking() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      pointer.y = 1 - (e.clientY / window.innerHeight) * 2
    }
    window.addEventListener("pointermove", move, { passive: true })
    return () => window.removeEventListener("pointermove", move)
  }, [])
}

/**
 * Studio reflections built from a few light panels and rendered once.
 * Replaces HDR environment files, which are large and which the site's
 * Content-Security-Policy would block from the usual CDNs.
 */
function StudioReflections() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const room = new THREE.Scene()
    const box = new THREE.BoxGeometry()
    const made: THREE.Material[] = []
    const add = (color: string, power: number, pos: [number, number, number], size: [number, number, number]) => {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide })
      made.push(m)
      const mesh = new THREE.Mesh(box, m)
      mesh.position.set(...pos)
      mesh.scale.set(...size)
      room.add(mesh)
    }
    add("#1a2638", 0.55, [0, 0, 0], [22, 14, 22])
    add("#ffffff", 9, [0, 6.6, 0], [9, 0.1, 3.2])
    add("#dbe9ff", 6, [-9, 2.5, 3], [0.1, 6, 2.4])
    add("#8fc4ff", 5, [9.5, 1.5, -4], [0.1, 7, 1.4])
    add("#ffb27a", 3, [6, 0.5, 9.5], [3, 2.4, 0.1])
    add("#e8f1ff", 3.5, [-3, 4, -10], [7, 1.1, 0.1])
    const pmrem = new THREE.PMREMGenerator(gl)
    const target = pmrem.fromScene(room, 0.035)
    scene.environment = target.texture
    pmrem.dispose()
    box.dispose()
    made.forEach((m) => m.dispose())
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene])
  return null
}

/** Signals ready once models have loaded and a couple of frames have drawn. */
function ReadySignal({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 3) onReady()
  })
  return null
}

function ContextGuard({ onFail }: { onFail: () => void }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const el = gl.domElement
    let closing = false
    const lost = () => {
      if (!closing) onFail()
    }
    el.addEventListener("webglcontextlost", lost)
    return () => {
      closing = true // React Three Fiber drops the context itself on unmount
      el.removeEventListener("webglcontextlost", lost)
    }
  }, [gl, onFail])
  return null
}

type StageProps = SceneProps & {
  children: ReactNode
  camera?: { position: [number, number, number]; fov: number }
  /** Half-size of the area covered by the key light's shadow. */
  shadowSize?: number
  fog?: [near: number, far: number]
  keyLight?: [number, number, number]
}

export function Stage({
  tier, active, reducedMotion, onReady, onFail, children, camera, shadowSize = 5, fog, keyLight = [4.5, 7, 4],
}: StageProps) {
  usePointerTracking()
  const materials = useMemo(() => new MaterialLibrary(tier === "high"), [tier])
  useEffect(() => () => materials.dispose(), [materials])
  const info = useMemo(() => ({ materials, tier, reducedMotion }), [materials, tier, reducedMotion])
  const high = tier === "high"
  // Draws until the first frames are up, even just off screen, so the scene is
  // ready by the time it scrolls into view. After that it only runs on screen.
  const [warm, setWarm] = useState(false)
  const ready = useCallback(() => {
    setWarm(true)
    onReady()
  }, [onReady])

  return (
    <Canvas
      aria-hidden="true"
      tabIndex={-1}
      frameloop={active || !warm ? "always" : "never"}
      dpr={high ? [1, 1.75] : [1, 1.4]}
      shadows={high ? "percentage" : false}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance", stencil: false }}
      camera={{ position: camera?.position ?? [0, 2, 8], fov: camera?.fov ?? 35, near: 0.1, far: 80 }}
      style={{ touchAction: "pan-y" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
      }}
    >
      <color attach="background" args={[BACKDROP]} />
      {fog && <fog attach="fog" args={[BACKDROP, fog[0], fog[1]]} />}
      <StageContext.Provider value={info}>
        <AdaptiveResolution high={high} />
        <StudioReflections />
        <ContextGuard onFail={onFail} />
        <directionalLight
          position={keyLight} intensity={2.6} color="#fff4e8" castShadow={high}
          shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.03}
        >
          <orthographicCamera attach="shadow-camera" args={[-shadowSize, shadowSize, shadowSize, -shadowSize, 0.5, 24]} />
        </directionalLight>
        <directionalLight position={[-6, 3.5, -5]} intensity={2.2} color="#4d9bff" />
        <directionalLight position={[5, 1.5, -6]} intensity={0.9} color="#ff9a5c" />
        <Suspense fallback={null}>
          {children}
          <ReadySignal onReady={ready} />
        </Suspense>
      </StageContext.Provider>
    </Canvas>
  )
}

/** Trades resolution for frame rate when a device cannot keep up. */
function AdaptiveResolution({ high }: { high: boolean }) {
  const setDpr = useThree((s) => s.setDpr)
  const top = Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio, high ? 1.75 : 1.4)
  return (
    <PerformanceMonitor
      flipflops={3}
      onChange={({ factor }) => setDpr(Math.max(0.75, 0.75 + (top - 0.75) * factor))}
      onFallback={() => setDpr(Math.min(1, top))}
      factor={1}
    />
  )
}
