"use client"

import { createContext, Suspense, useContext, useEffect, useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { PerformanceMonitor } from "@react-three/drei"
import * as THREE from "three"
import { PlaceLight, type Place } from "./Environment"
import { MaterialLibrary } from "./materials"
import type { SceneProps } from "./SceneLoader"
import type { LiveTier } from "./scene-tier"

export const BACKDROP = "#060b14"

type V3 = [number, number, number]

const KEY_LIGHT = "key-light"

/** Keeps the shadowed area centred on something that travels. */
export function useShadowAt(where: () => readonly [x: number, z: number]) {
  const { keyLight } = useStage()
  useFrame(({ scene }) => {
    const light = scene.getObjectByName(KEY_LIGHT) as THREE.DirectionalLight | undefined
    if (!light) return
    const [x, z] = where()
    aimKeyLight(light, keyLight, x, z)
  })
}

function aimKeyLight(light: THREE.DirectionalLight, from: V3, x: number, z: number) {
  light.target.position.set(x, 0, z)
  light.target.updateMatrixWorld()
  light.position.set(from[0] + x, from[1], from[2] + z)
}

/** Puts the light back in its own place when the stage shows something new. */
function KeyLightPose({ sceneKey }: { sceneKey?: string }) {
  const scene = useThree((s) => s.scene)
  const { keyLight } = useStage()
  useLayoutEffect(() => {
    const light = scene.getObjectByName(KEY_LIGHT) as THREE.DirectionalLight | undefined
    if (light) aimKeyLight(light, keyLight, 0, 0)
  }, [scene, keyLight, sceneKey])
  return null
}

type StageInfo = { materials: MaterialLibrary; tier: LiveTier; reducedMotion: boolean; keyLight: V3; onReady: () => void }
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

/** Signals ready once everything beside it has loaded and a couple of frames have drawn. */
export function ReadySignal() {
  const { onReady } = useStage()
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
  /** Real place whose photographed light fills the scene. */
  place?: Place
  /** Change it to get onReady again when the stage shows something new. */
  sceneKey?: string
  /** The scene places its own <ReadySignal>, inside its own Suspense boundary. */
  ownReady?: boolean
  /** Show parts as new instead of used. */
  fresh?: boolean
  /** Turns that light around the scene, in radians. */
  placeTurn?: number
  /** Brightness of the photographed light, the key light and the coloured rim lights. */
  light?: { place?: number; key?: number; rim?: number; keyColor?: string }
}

export function Stage({
  tier, active, reducedMotion, onReady, onFail, children, camera, shadowSize = 5, fog, keyLight = [4.5, 7, 4],
  place = "indoor", sceneKey, ownReady = false, fresh = false, placeTurn = 0, light,
}: StageProps) {
  usePointerTracking()
  const materials = useMemo(() => new MaterialLibrary(tier === "high", fresh), [tier, fresh])
  useEffect(() => () => materials.dispose(), [materials])
  const high = tier === "high"
  // Draws until the first frames are up, even just off screen, so the scene is
  // ready by the time it scrolls into view. After that it only runs on screen.
  const [warm, setWarm] = useState(false)
  const ready = useCallback(() => {
    setWarm(true)
    onReady()
  }, [onReady])
  const [kx, ky, kz] = keyLight
  const info = useMemo<StageInfo>(
    () => ({ materials, tier, reducedMotion, keyLight: [kx, ky, kz], onReady: ready }),
    [materials, tier, reducedMotion, kx, ky, kz, ready],
  )

  return (
    <Canvas
      aria-hidden="true"
      tabIndex={-1}
      frameloop={active || !warm ? "always" : "never"}
      dpr={high ? [1, 1.75] : [1, 1.4]}
      shadows={high ? "percentage" : false}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance", stencil: false }}
      camera={{ position: camera?.position ?? [0, 2, 8], fov: camera?.fov ?? 35, near: 0.1, far: 140 }}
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
        <ContextGuard onFail={onFail} />
        <KeyLightPose sceneKey={sceneKey} />
        <directionalLight
          name={KEY_LIGHT} position={keyLight} intensity={light?.key ?? 2.4} color={light?.keyColor ?? "#fff1e0"} castShadow={high}
          shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}
        >
          <orthographicCamera attach="shadow-camera" args={[-shadowSize, shadowSize, shadowSize, -shadowSize, 0.5, 40]} />
        </directionalLight>
        <directionalLight position={[-6, 3.5, -5]} intensity={light?.rim ?? 1} color="#6aa8ff" />
        <directionalLight position={[5, 1.5, -6]} intensity={(light?.rim ?? 1) * 0.45} color="#ffa56e" />
        <Suspense fallback={null}>
          <PlaceLight place={place} turn={placeTurn} intensity={light?.place ?? 1} />
          {children}
          {!ownReady && <ReadySignal key={sceneKey} />}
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
