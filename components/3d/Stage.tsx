"use client"

import { createContext, Suspense, useContext, useEffect, useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react"
import { Canvas, useFrame, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { PlaceLight, type Place } from "./Environment"
import { MaterialLibrary } from "./materials"
import { countFrame, quality, restFrames, useQualityLevel } from "./pacing"
import { drawingDensity } from "@/lib/scene-pacing"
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

type StageInfo = { materials: MaterialLibrary; tier: LiveTier; reducedMotion: boolean; keyLight: V3; onReady: () => void; open: RefObject<boolean> }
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

/** Textures a scene's materials use, so they can be sent to the GPU one at a time. */
function texturesOf(scene: THREE.Scene) {
  const found = new Set<THREE.Texture>()
  scene.traverse((o) => {
    const material = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
    for (const t of [material?.map, material?.normalMap]) if (t?.image) found.add(t)
  })
  return [...found]
}

/** Longest to wait for the graphics driver before drawing anyway. */
const COMPILE_LIMIT = 6000

/**
 * Prepares everything beside it, then signals ready. Nothing is drawn until the
 * driver has built the shaders in the background and the textures are uploaded,
 * a frame each; doing all of that inside the first frame would freeze the page.
 */
export function ReadySignal() {
  const { onReady, open } = useStage()
  const state = useRef<{ phase: "wait" | "compile" | "upload" | "draw" | "done"; textures: THREE.Texture[]; frames: number }>({ phase: "wait", textures: [], frames: 0 })
  useLayoutEffect(() => {
    const s = state.current
    s.phase = "wait"
    s.frames = 0
    open.current = false
    return () => { s.phase = "done" }
  }, [open])
  useFrame(({ gl, scene, camera }) => {
    const s = state.current
    if (s.phase === "wait") {
      if (!scene.environment) return // part of every shader, so it comes first
      s.phase = "compile"
      s.textures = texturesOf(scene)
      const next = () => { if (s.phase === "compile") s.phase = "upload" }
      gl.compileAsync(scene, camera).then(next, next)
      setTimeout(next, COMPILE_LIMIT)
    } else if (s.phase === "upload") {
      const t = s.textures.pop()
      if (t) gl.initTexture(t)
      else {
        s.phase = "draw"
        open.current = true
      }
    } else if (s.phase === "draw" && ++s.frames === 3) {
      s.phase = "done"
      onReady()
    }
  })
  return null
}

/** Milliseconds between steps of a scene that is off screen. */
const BACKSTAGE = 200

/** Keeps the machines working off screen, a few undrawn steps a second, so nobody scrolls to a frozen scene. */
function Backstage() {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const timer = setInterval(() => invalidate(), BACKSTAGE)
    return () => clearInterval(timer)
  }, [invalidate])
  return null
}

/** Draws the scene, once it may be drawn, and reports each frame to the governor. */
function Painter({ draws, counts }: { draws: boolean; counts: boolean }) {
  const { open } = useStage()
  const n = useRef(0)
  useEffect(() => { if (counts) restFrames() }, [counts])
  useFrame(({ gl, scene, camera }) => {
    if (!open.current || !draws) return
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = n.current++ % quality().shadowEvery === 0
    gl.render(scene, camera)
    if (counts) countFrame(Number(document.timeline.currentTime)) // the same for every canvas in a frame
  }, 1)
  return null
}

/** Reports how densely to draw: enough for the screen, within what the device manages. */
function Density({ tier, onChange }: { tier: LiveTier; onChange: (density: number) => void }) {
  const width = useThree((s) => s.size.width)
  const height = useThree((s) => s.size.height)
  const level = useQualityLevel()
  useLayoutEffect(() => {
    if (width && height) onChange(drawingDensity(width, height, window.devicePixelRatio, tier, level))
  }, [width, height, tier, level, onChange])
  return null
}

function ContextGuard({ onLost }: { onLost: () => void }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const el = gl.domElement
    let closing = false
    const lost = () => {
      if (!closing) onLost()
    }
    el.addEventListener("webglcontextlost", lost)
    return () => {
      closing = true // React Three Fiber drops the context itself on unmount
      el.removeEventListener("webglcontextlost", lost)
    }
  }, [gl, onLost])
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
  /** Leave the background see-through, for a backdrop painted by the page. */
  clear?: boolean
}

export function Stage({
  tier, active, reducedMotion, onReady, onLost, children, camera, shadowSize = 5, fog, keyLight = [4.5, 7, 4],
  place = "indoor", sceneKey, ownReady = false, fresh = false, placeTurn = 0, light, clear = false,
}: StageProps) {
  usePointerTracking()
  const materials = useMemo(() => new MaterialLibrary(tier === "high", fresh), [tier, fresh])
  useEffect(() => () => materials.dispose(), [materials])
  const high = tier === "high"
  // Draws until the first frames are up, even off screen, so the scene is ready
  // by the time it scrolls into view. After that it is only drawn on screen.
  const [warm, setWarm] = useState(false)
  const ready = useCallback(() => {
    setWarm(true)
    onReady()
  }, [onReady])
  const front = active || !warm
  const [density, setDensity] = useState(1)
  const open = useRef(false)
  const [kx, ky, kz] = keyLight
  const info = useMemo<StageInfo>(
    () => ({ materials, tier, reducedMotion, keyLight: [kx, ky, kz], onReady: ready, open }),
    [materials, tier, reducedMotion, kx, ky, kz, ready],
  )

  return (
    <Canvas
      aria-hidden="true"
      tabIndex={-1}
      frameloop={front ? "always" : "demand"}
      dpr={density}
      shadows={high ? "percentage" : false}
      gl={{ antialias: true, alpha: clear, powerPreference: "high-performance", stencil: false }}
      camera={{ position: camera?.position ?? [0, 2, 8], fov: camera?.fov ?? 35, near: 0.1, far: 140 }}
      style={{ touchAction: "pan-y" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
        // Asking the driver for errors makes the page wait for every shader.
        gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production"
      }}
    >
      {!clear && <color attach="background" args={[BACKDROP]} />}
      {fog && <fog attach="fog" args={[BACKDROP, fog[0], fog[1]]} />}
      <StageContext.Provider value={info}>
        <Density tier={tier} onChange={setDensity} />
        <Painter draws={front} counts={active && warm} />
        {!front && !reducedMotion && <Backstage />}
        <ContextGuard onLost={onLost} />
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
