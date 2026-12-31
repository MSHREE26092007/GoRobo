"use client"

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import { OrbitControls } from "@react-three/drei"
import * as THREE from "three"
import { cutBackground } from "@/lib/cutout"
import type { ModelId } from "@/lib/homepage-experience"
import { damp, motionStep, step, useModel } from "./Model"
import { ProductModel } from "./Product3DViewer"
import { SceneBoundary, type SceneProps } from "./SceneLoader"
import { ReadySignal, Stage, useStage } from "./Stage"
import { StudioShadow } from "./StudioShadow"

/** What stands on the pedestal: a model file, one of the site's own models, or a picture on a thick card. */
export type Subject = { kind: "file"; file: string } | { kind: "example"; id: ModelId } | { kind: "picture"; image: string; drawing: boolean }

/** Written by the viewer's buttons, read by the scene. */
export type ViewRequest = { yaw: number; zoom: number; reset: number }

const FOV = 28
/** A model is scaled to fit a ball of this radius, so all look equally big. */
const RADIUS = 1.5
const CARD = 2.4
const LIFT = 0.36
const FRAME = {
  model: { aim: 0.34, ball: 2.0, yaw: 0.5, pitch: 0.42, table: 1.72 },
  picture: { aim: 1.08, ball: 2.14, yaw: -0.42, pitch: 0.16, table: 1.3 },
}
const NEAREST = 0.42
const FARTHEST = 1.7

export const keyOf = (s: Subject) => (s.kind === "file" ? s.file : s.kind === "example" ? s.id : s.image)

function roundedSquare(size: number, radius: number) {
  const h = size / 2
  return new THREE.Shape()
    .moveTo(-h + radius, -h).lineTo(h - radius, -h).absarc(h - radius, -h + radius, radius, -Math.PI / 2, 0, false)
    .lineTo(h, h - radius).absarc(h - radius, h - radius, radius, 0, Math.PI / 2, false)
    .lineTo(-h + radius, h).absarc(-h + radius, h - radius, radius, Math.PI / 2, Math.PI, false)
    .lineTo(-h, -h + radius).absarc(-h + radius, -h + radius, radius, Math.PI, Math.PI * 1.5, false)
}

const THICK = 0.15
const BEVEL = 0.028

/** A thick card with rounded edges, and the flat face that carries its print. */
function cardShapes() {
  const slab = new THREE.ExtrudeGeometry(roundedSquare(CARD - BEVEL * 2, 0.16), {
    depth: THICK - BEVEL * 2, bevelEnabled: true, bevelSize: BEVEL, bevelThickness: BEVEL, bevelSegments: 5, curveSegments: 14,
  })
  slab.translate(0, 0, -(THICK - BEVEL * 2) / 2)
  const face = new THREE.ShapeGeometry(roundedSquare(CARD - BEVEL * 2, 0.16), 14)
  const { position, uv } = face.attributes
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / CARD + 0.5, position.getY(i) / CARD + 0.5)
  return { slab, face }
}

type Prints = { front: THREE.CanvasTexture; back: THREE.CanvasTexture; part: THREE.CanvasTexture | null; paper: string }

async function open(src: string) {
  const img = new Image()
  img.crossOrigin = "anonymous"
  img.src = src
  await img.decode()
  return img
}

function sheet(size: number) {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = size
  return canvas.getContext("2d", { willReadFrequently: true })!
}

const PAPER = "#f4f6f5"

/** Paints what the card carries. A part on plain white is cut out, to stand in front of the card with its own shade. */
async function print(image: string, drawing: boolean, size: number): Promise<Prints> {
  const [img, logo] = await Promise.all([open(image), open(drawing ? "/gorobolight.svg" : "/gorobodark.svg").catch(() => null)])
  const texture = (ctx: CanvasRenderingContext2D) => {
    const made = new THREE.CanvasTexture(ctx.canvas)
    made.colorSpace = THREE.SRGBColorSpace
    made.anisotropy = 8
    return made
  }
  const part = sheet(size)
  const room = drawing ? 1 : 0.9
  const scale = (size * room) / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
  const [w, h] = [(img.naturalWidth || 1) * scale, (img.naturalHeight || 1) * scale]
  part.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)

  let paper = PAPER
  let cut = false
  const ground = sheet(size)
  if (drawing) {
    const [r, g, b, a] = part.getImageData(4, 4, 1, 1).data
    if (a > 250) paper = `rgb(${r}, ${g}, ${b})`
  } else {
    // White behind the photo, so its background and the room around it are cut away together.
    part.globalCompositeOperation = "destination-over"
    part.fillStyle = "#fff"
    part.fillRect(0, 0, size, size)
    part.globalCompositeOperation = "source-over"
    const pixels = part.getImageData(0, 0, size, size)
    const rest = new ImageData(pixels.data.slice(), size, size)
    cut = cutBackground(pixels.data, size, size)
    if (cut) {
      part.putImageData(pixels, 0, 0)
      for (let i = 3; i < rest.data.length; i += 4) rest.data[i] = pixels.data[i] === 0 ? 255 : 0
      ground.putImageData(rest, 0, 0)
    }
  }

  const front = sheet(size)
  front.fillStyle = paper
  front.fillRect(0, 0, size, size)
  if (cut) {
    // What was behind the part, such as the shop's pale logo, is printed on the card.
    front.globalCompositeOperation = "multiply"
    front.drawImage(ground.canvas, 0, 0)
    front.globalCompositeOperation = "source-over"
    // Only the shade is wanted, so the part itself is drawn outside the sheet.
    for (const [blur, down, strength] of [[0.05, 0.03, 0.34], [0.014, 0.01, 0.3]]) {
      front.shadowColor = `rgba(12, 26, 22, ${strength})`
      front.shadowBlur = blur * size
      front.shadowOffsetX = size * 2
      front.shadowOffsetY = down * size
      front.drawImage(part.canvas, -size * 2, 0)
    }
  } else front.drawImage(part.canvas, 0, 0)

  const back = sheet(512)
  back.fillStyle = paper
  back.fillRect(0, 0, 512, 512)
  if (logo) back.drawImage(logo, 128, 256 - (128 * logo.naturalHeight) / logo.naturalWidth, 256, (256 * logo.naturalHeight) / logo.naturalWidth)
  return { front: texture(front), back: texture(back), part: cut ? texture(part) : null, paper }
}

function PictureCard({ image, drawing }: { image: string; drawing: boolean }) {
  const { tier } = useStage()
  const [prints, setPrints] = useState<Prints | null>(null)
  const [error, setError] = useState(false)
  if (error) throw new Error("The picture did not load.") // caught by the boundary, which leaves the flat picture up

  useEffect(() => {
    let gone = false
    let made: Prints | null = null
    const free = () => { for (const t of [made?.front, made?.back, made?.part]) t?.dispose() }
    print(image, drawing, tier === "high" ? 1024 : 768).then(
      (p) => { made = p; if (gone) free(); else setPrints(p) },
      () => { if (!gone) setError(true) },
    )
    return () => { gone = true; free() }
  }, [image, drawing, tier])

  const shapes = useMemo(() => cardShapes(), [])
  const body = useMemo(() => {
    const mesh = new THREE.Mesh(shapes.slab, new THREE.MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.14 }))
    mesh.position.y = LIFT + CARD / 2
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }, [shapes])
  useEffect(() => () => {
    shapes.slab.dispose()
    shapes.face.dispose()
    body.material.dispose()
  }, [shapes, body])
  useLayoutEffect(() => { if (prints) body.material.color.set(prints.paper) }, [body, prints])

  if (!prints) return null
  return (
    <>
      <primitive object={body} dispose={null}>
        <mesh geometry={shapes.face} position-z={THICK / 2 + 0.002} dispose={null}>
          <meshPhysicalMaterial map={prints.front} {...(drawing && { emissive: "#ffffff", emissiveMap: prints.front, emissiveIntensity: 0.45 })} roughness={0.34} clearcoat={1} clearcoatRoughness={0.14} />
        </mesh>
        <mesh geometry={shapes.face} position-z={-THICK / 2 - 0.002} rotation-y={Math.PI} dispose={null}>
          <meshPhysicalMaterial map={prints.back} roughness={0.34} clearcoat={1} clearcoatRoughness={0.14} />
        </mesh>
        {prints.part && (
          <mesh position-z={THICK / 2 + 0.11}>
            <planeGeometry args={[CARD, CARD]} />
            <meshPhysicalMaterial map={prints.part} transparent depthWrite={false} roughness={0.42} clearcoat={0.5} clearcoatRoughness={0.25} />
          </mesh>
        )}
      </primitive>
      <StudioShadow product={body} reach={FRAME.picture.table} opacity={0.75} />
      <ReadySignal />
    </>
  )
}

/** One of the site's own models, made to stand on the pedestal. */
function ExampleModel({ id }: { id: ModelId }) {
  const { root } = useModel(id)
  const product = useMemo(() => {
    const copy = root.clone(true)
    const box = new THREE.Box3().setFromObject(copy)
    const centre = box.getCenter(new THREE.Vector3())
    const scale = RADIUS / box.getBoundingSphere(new THREE.Sphere()).radius
    const group = new THREE.Group().add(copy)
    group.scale.setScalar(scale)
    group.position.set(-centre.x * scale, LIFT * 0.6 - box.min.y * scale, -centre.z * scale)
    return group
  }, [root])
  return (
    <>
      <primitive object={product} dispose={null} />
      <StudioShadow product={product} reach={FRAME.model.table} opacity={0.75} />
      <ReadySignal />
    </>
  )
}

/** A low round pedestal with a thin line of light, the same as in the shop's other scenes. */
function Pedestal({ radius, bright }: { radius: number; bright: boolean }) {
  const shape = useMemo(() => new THREE.LatheGeometry(
    [[0, 0], [radius - 0.05, 0], [radius - 0.015, -0.015], [radius, -0.05], [radius + 0.04, -0.2], [radius + 0.03, -0.24], [0, -0.24]].map(([x, y]) => new THREE.Vector2(x, y)), 96,
  ), [radius])
  useEffect(() => () => shape.dispose(), [shape])
  return (
    <group position-y={-0.004}>
      <mesh geometry={shape} receiveShadow dispose={null}>
        <meshStandardMaterial color={bright ? "#aebab5" : "#15201f"} metalness={bright ? 0.1 : 0.55} roughness={bright ? 0.55 : 0.42} side={THREE.DoubleSide} />
      </mesh>
      <mesh position-y={0.003} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[radius - 0.13, radius - 0.105, 96]} />
        <meshBasicMaterial color="#1fd69c" toneMapped={false} />
      </mesh>
    </group>
  )
}

type SceneContents = { subject: Subject; view: RefObject<ViewRequest>; auto: boolean; bright: boolean; onBroken: (key: string) => void }

function Contents({ subject, view, auto, bright, onBroken }: SceneContents) {
  const { gl, camera, size } = useThree()
  const { reducedMotion } = useStage()
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const turning = useRef<THREE.Group>(null)
  const state = useRef({ yaw: 0, sway: 0, swayTime: 0, time: 0, tiltX: 0, tiltY: 0, zoom: null as number | null, reset: 0, fit: 0, held: false })
  const mouse = useRef({ x: 0, y: 0 })
  const isPicture = subject.kind === "picture"
  const frame = isPicture ? FRAME.picture : FRAME.model
  const key = keyOf(subject)

  // Far enough back for the whole part to stay in the frame whichever way it is turned.
  const half = Math.atan(Math.tan((FOV / 2) * (Math.PI / 180)) * Math.min(1, size.width / size.height))
  const fit = frame.ball / Math.sin(half)

  const home = useRef(() => {})
  useLayoutEffect(() => {
    home.current = () => {
      const flat = Math.cos(frame.pitch) * fit
      camera.position.set(Math.sin(frame.yaw) * flat, frame.aim + Math.sin(frame.pitch) * fit, Math.cos(frame.yaw) * flat)
      controls.current?.target.set(0, frame.aim, 0)
      camera.lookAt(0, frame.aim, 0)
      Object.assign(state.current, { yaw: 0, zoom: null, fit })
      view.current.yaw = 0
      view.current.zoom = 1
    }
  })

  useLayoutEffect(() => {
    // Made for product pictures: colours stay as they are in the photo.
    gl.toneMapping = THREE.NeutralToneMapping
    gl.toneMappingExposure = 1
  }, [gl])

  useLayoutEffect(() => home.current(), [key])

  // A turned phone or a resized window keeps the same view, only nearer or farther.
  useLayoutEffect(() => {
    const s = state.current
    if (s.fit && s.fit !== fit) {
      const aim = new THREE.Vector3(0, frame.aim, 0)
      camera.position.sub(aim).multiplyScalar(fit / s.fit).add(aim)
    }
    s.fit = fit
  }, [camera, fit, frame.aim])

  useEffect(() => {
    const el = gl.domElement
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return
      const box = el.getBoundingClientRect()
      mouse.current = { x: ((e.clientX - box.left) / box.width) * 2 - 1, y: ((e.clientY - box.top) / box.height) * 2 - 1 }
    }
    const leave = () => { mouse.current = { x: 0, y: 0 } }
    el.addEventListener("pointermove", move, { passive: true })
    el.addEventListener("pointerleave", leave)
    return () => {
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerleave", leave)
    }
  }, [gl])

  useFrame((_, delta) => {
    const dt = step(delta)
    const s = state.current
    const v = view.current
    if (v.reset !== s.reset) {
      s.reset = v.reset
      home.current()
    }
    const going = auto && !reducedMotion && !s.held
    if (going) {
      s.time += motionStep(delta)
      // A model turns all the way round. A picture sways, so its front stays in view.
      if (isPicture) s.swayTime += motionStep(delta)
      else v.yaw += motionStep(delta) * 0.42
    }
    s.yaw = damp(s.yaw, v.yaw, 9, dt)
    s.sway = damp(s.sway, isPicture ? Math.sin(s.swayTime * 0.7) * 0.42 : 0, 6, dt)
    s.tiltX = damp(s.tiltX, s.held || reducedMotion ? 0 : mouse.current.y * 0.12, 7, dt)
    s.tiltY = damp(s.tiltY, s.held || reducedMotion ? 0 : mouse.current.x * 0.2, 7, dt)
    turning.current!.rotation.set(isPicture ? s.tiltX : 0, s.yaw + s.sway + s.tiltY, 0)
    turning.current!.position.y = Math.sin(s.time * 1.3) * 0.03

    if (v.zoom !== 1) {
      const from = s.zoom ?? camera.position.distanceTo(controls.current!.target)
      s.zoom = THREE.MathUtils.clamp(from / v.zoom, fit * NEAREST, fit * FARTHEST)
      v.zoom = 1
    }
    if (s.zoom !== null) {
      const aim = controls.current!.target
      const offset = camera.position.clone().sub(aim)
      const length = damp(offset.length(), s.zoom, 9, dt)
      camera.position.copy(aim).add(offset.setLength(length))
      if (Math.abs(length - s.zoom) < 0.01) s.zoom = null
    }
  })

  return (
    <>
      <OrbitControls
        ref={controls} enablePan={false} dampingFactor={0.09} rotateSpeed={0.85} zoomSpeed={0.8}
        minDistance={fit * NEAREST} maxDistance={fit * FARTHEST} minPolarAngle={0.12} maxPolarAngle={Math.PI / 2 + 0.05}
        onStart={() => { state.current.held = true; state.current.zoom = null }} onEnd={() => { state.current.held = false }}
      />
      <Pedestal radius={frame.table} bright={bright} />
      <group ref={turning}>
        <SceneBoundary key={key} onError={() => onBroken(key)}>
          <Suspense fallback={null}>
            {subject.kind === "picture" ? <PictureCard image={subject.image} drawing={subject.drawing} />
              : subject.kind === "example" ? <ExampleModel id={subject.id} />
              : <><ProductModel file={subject.file} /><ReadySignal /></>}
          </Suspense>
        </SceneBoundary>
      </group>
    </>
  )
}

/** A part on a pedestal, to turn, tilt and zoom. The page paints the studio behind it. */
export default function ComponentScene({ subject, view, auto, bright, onBroken, ...props }: SceneProps & SceneContents) {
  return (
    <Stage
      {...props} clear ownReady fresh camera={{ position: [0, 2, 8], fov: FOV }} shadowSize={2.6} keyLight={[3, 6.5, 4.5]}
      light={bright ? { place: 1.15, key: 2.5, rim: 0.4, keyColor: "#eef4ff" } : { place: 0.75, key: 2.9, rim: 1.5, keyColor: "#eef4ff" }}
    >
      <Contents subject={subject} view={view} auto={auto} bright={bright} onBroken={onBroken} />
    </Stage>
  )
}
