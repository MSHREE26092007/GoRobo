"use client"

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react"
import { useFrame, useLoader, useThree } from "@react-three/fiber"
import * as THREE from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"
import { damp, motionStep, step } from "./Model"
import { SceneBoundary, type SceneProps } from "./SceneLoader"
import { ReadySignal, Stage, useStage } from "./Stage"
import { StudioShadow } from "./StudioShadow"

/** Written by the page's rotate buttons, read by the scene. */
export type TurnRequest = { yaw: number; pitch: number }

/** Every product is scaled to fit a ball of this radius, so all look equally big. */
const RADIUS = 1.5
const FOV = 28
const START = { yaw: 0.55, pitch: 0.48 }
/** How far the camera may tip: just above the table to almost straight down. */
const PITCH = [0.1, 1.35] as const

/**
 * Real models carry their own pictures. three.js would read those with fetch(),
 * which the site's Content-Security-Policy blocks for blob: links; <img> may.
 */
type Parser = { textureLoader: THREE.Loader; options: { manager: THREE.LoadingManager } }
const picturesThroughImg = (parser: unknown) => {
  const p = parser as Parser
  p.textureLoader = new THREE.TextureLoader(p.options.manager)
  return { name: "pictures-through-img" }
}
const prepare = (loader: GLTFLoader) => { loader.register(picturesThroughImg) }

export function ProductModel({ file }: { file: string }) {
  const { scene } = useLoader(GLTFLoader, file, prepare)
  const { tier } = useStage()

  const model = useMemo(() => {
    const root = scene.clone(true)
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.castShadow = o.receiveShadow = true
      for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) {
        // Keeps print on a board readable when seen at a slant.
        for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap]) if (t) t.anisotropy = tier === "high" ? 8 : 4
      }
    })
    const box = new THREE.Box3().setFromObject(root)
    const centre = box.getCenter(new THREE.Vector3())
    const scale = RADIUS / box.getBoundingSphere(new THREE.Sphere()).radius
    // Centred over the turntable, standing on it.
    const product = new THREE.Group().add(root)
    product.scale.setScalar(scale)
    product.position.set(-centre.x * scale, -box.min.y * scale, -centre.z * scale)
    return { product, height: (box.max.y - box.min.y) * scale }
  }, [scene, tier])

  // Frees GPU memory with the canvas. The parsed model stays cached for the next visit.
  useEffect(() => () => {
    model.product.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      for (const m of [o.material].flat() as THREE.Material[]) {
        for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose()
        m.dispose()
      }
    })
  }, [model])

  const camera = useThree((s) => s.camera)
  useLayoutEffect(() => { camera.userData.aim = model.height / 2 }, [camera, model.height])

  return (
    <>
      <primitive object={model.product} dispose={null} />
      <StudioShadow product={model.product} reach={RADIUS * 2.2} opacity={0.72} />
    </>
  )
}

function Turntable({ file, turn, onBroken }: { file: string; turn: RefObject<TurnRequest>; onBroken: (file: string) => void }) {
  const { gl, camera, size } = useThree()
  const { reducedMotion } = useStage()
  const table = useRef<THREE.Group>(null)
  const view = useRef({ yaw: 0, pitch: 0, idle: 0, dragging: false, x: 0, y: 0 })

  useLayoutEffect(() => {
    // Made for product pictures: colours stay as they are in the model.
    gl.toneMapping = THREE.NeutralToneMapping
  }, [gl])

  useEffect(() => {
    turn.current = { ...START }
    view.current.yaw = START.yaw - (reducedMotion ? 0 : 0.7)
    view.current.pitch = START.pitch
  }, [file, turn, reducedMotion])

  useEffect(() => {
    const el = gl.domElement
    const v = view.current
    const down = (e: PointerEvent) => { v.dragging = true; v.x = e.clientX; v.y = e.clientY; el.style.cursor = "grabbing" }
    const move = (e: PointerEvent) => {
      if (!v.dragging) return
      turn.current.yaw += (e.clientX - v.x) * 0.011
      // On a touch screen, moving up and down scrolls the page.
      if (e.pointerType !== "touch") turn.current.pitch += (e.clientY - v.y) * 0.007
      v.x = e.clientX
      v.y = e.clientY
      v.idle = 0
    }
    const up = () => { v.dragging = false; el.style.cursor = "grab" }
    el.style.cursor = "grab"
    el.addEventListener("pointerdown", down)
    window.addEventListener("pointermove", move, { passive: true })
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", up)
    return () => {
      el.removeEventListener("pointerdown", down)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", up)
    }
  }, [gl, turn])

  useFrame((_, delta) => {
    const dt = step(delta)
    const v = view.current
    v.idle += dt
    // Turns by itself until someone takes over, and picks up again later.
    if (!v.dragging && !reducedMotion && v.idle > 1.5) turn.current.yaw += motionStep(delta) * 0.42
    turn.current.pitch = THREE.MathUtils.clamp(turn.current.pitch, ...PITCH)
    v.yaw = damp(v.yaw, turn.current.yaw, 9, dt)
    v.pitch = damp(v.pitch, turn.current.pitch, 9, dt)
    table.current!.rotation.y = v.yaw
    // Far enough back for the whole product to stay in the frame whichever way it is turned.
    const half = Math.atan(Math.tan((FOV / 2) * (Math.PI / 180)) * Math.min(1, size.width / size.height))
    const distance = (RADIUS / Math.sin(half)) * 1.04
    const aim = camera.userData.aim ?? 0.5
    camera.position.set(0, aim + Math.sin(v.pitch) * distance, Math.cos(v.pitch) * distance)
    camera.lookAt(0, aim, 0)
  })

  return (
    <>
      <group ref={table}>
        <SceneBoundary key={file} onError={() => onBroken(file)}>
          <Suspense fallback={null}><ProductModel file={file} /><ReadySignal /></Suspense>
        </SceneBoundary>
      </group>
    </>
  )
}

type ViewerProps = { file: string; turn: RefObject<TurnRequest>; onBroken: (file: string) => void }

/** A real 3D model of a product on a turntable. The page paints the studio behind it. */
export default function Product3DViewer({ file, turn, onBroken, ...props }: SceneProps & ViewerProps) {
  return (
    <Stage {...props} clear ownReady camera={{ position: [0, 3, 6], fov: FOV }} shadowSize={2.4} keyLight={[3, 6.5, 4]} light={{ place: 1.5, key: 2.2, rim: 0.5 }}>
      <Turntable file={file} turn={turn} onBroken={onBroken} />
    </Stage>
  )
}
