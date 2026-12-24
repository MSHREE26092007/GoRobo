"use client"

import { useEffect, useMemo, type RefObject } from "react"
import { useFrame, useLoader, useThree } from "@react-three/fiber"
import * as THREE from "three"

export type Place = "indoor" | "dawn" | "field"

/** Longitude and latitude each backdrop photo covers, in degrees. See build_environments.py. */
const SPAN: Record<Place, { width: number; low: number; high: number }> = {
  indoor: { width: 180, low: -14, high: 52 },
  dawn: { width: 150, low: -10, high: 42 },
  field: { width: 150, low: -10, high: 42 },
}

export const surfaceUrl = (name: string) => `/models/env/${name}.webp`

/** Frees the GPU copy with the canvas. The image stays cached for the next scene. */
export function useSurface(name: string, setup?: (t: THREE.Texture) => void) {
  const texture = useLoader(THREE.TextureLoader, surfaceUrl(name))
  useMemo(() => setup?.(texture), [texture, setup])
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}

const asData = (t: THREE.Texture) => { t.colorSpace = THREE.NoColorSpace }
const asPhoto = (t: THREE.Texture) => { t.colorSpace = THREE.SRGBColorSpace }

/**
 * Lights the scene from a real place: a photographed panorama, stored
 * log-encoded and turned into a filtered reflection map once on the GPU.
 */
export function PlaceLight({ place, turn = 0, intensity = 1 }: { place: Place; turn?: number; intensity?: number }) {
  const { gl, scene } = useThree()
  const map = useSurface(`light-${place}`, asData)
  useEffect(() => {
    const room = new THREE.Scene()
    const ball = new THREE.SphereGeometry(10, 48, 24)
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
      uniforms: { map: { value: map } },
      vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      // The constants are PEAK and LIFT in scripts/3d/build_environments.py.
      fragmentShader: `varying vec3 d; uniform sampler2D map;
        void main(){
          vec3 n = normalize(d);
          vec2 uv = vec2(atan(n.z, n.x) * 0.15915494 + 0.5, asin(clamp(n.y, -1.0, 1.0)) * 0.31830989 + 0.5);
          vec3 v = textureLod(map, uv, 0.0).rgb;
          gl_FragColor = vec4((exp2(v * log2(1.0 + 48.0 * 16.0)) - 1.0) / 16.0, 1.0);
        }`,
    })
    room.add(new THREE.Mesh(ball, material))
    const pmrem = new THREE.PMREMGenerator(gl)
    const target = pmrem.fromScene(room, 0.012, 0.1, 40)
    scene.environment = target.texture
    pmrem.dispose()
    ball.dispose()
    material.dispose()
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene, map])
  useEffect(() => {
    scene.environmentRotation.set(0, turn, 0)
    scene.environmentIntensity = intensity
  }, [scene, turn, intensity])
  return null
}

type BackdropProps = {
  place: Place
  /** Turns the photo around the viewer, in radians. */
  turn?: number
  /** Multiplies the photo, to sit it behind text or match the lab's blue light. */
  color?: string
  /** Height of the photo's horizon. */
  horizon?: number
  radius?: number
}

/** A photograph of a real place far behind the set. It moves with the camera, so it never slides. */
export function Backdrop({ place, turn = 0, color = "#ffffff", horizon, radius = 60 }: BackdropProps) {
  const map = useSurface(`backdrop-${place}`, asPhoto)
  const { width, low, high } = SPAN[place]
  const rad = Math.PI / 180
  const mesh = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ camera }) => {
    mesh.position.set(camera.position.x, horizon ?? camera.position.y, camera.position.z)
  }, -1)
  return (
    <primitive object={mesh}>
      <mesh rotation-y={turn} scale-x={-1} renderOrder={-10} frustumCulled={false}>
        {/* Centred on -Z, seen from inside. */}
        <sphereGeometry args={[radius, 48, 20, (90 - width / 2) * rad + Math.PI, width * rad, (90 - high) * rad, (high - low) * rad]} />
        <meshBasicMaterial map={map} color={color} side={THREE.BackSide} depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
    </primitive>
  )
}

/** Slides the ground under a vehicle that stays in place. */
export type GroundShift = RefObject<{ x: number; y: number }>

type GroundProps = {
  surface: "concrete" | "soil" | "grass"
  /** Metres covered by one copy of the texture. */
  tile?: number
  size?: number
  color?: string
  y?: number
  roughness?: number
  /** `size` is how far you can see: the ground fades with distance from the camera.
   *  Share of that distance that stays fully opaque before it fades into the backdrop. */
  solid?: number
  geometry?: THREE.BufferGeometry
  shift?: GroundShift
}

const repeat = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8 }
const tiledPhoto = (t: THREE.Texture) => { asPhoto(t); repeat(t) }
const tiledData = (t: THREE.Texture) => { asData(t); repeat(t) }

/** Real ground: tiled in world space so it never stretches, and faded at the rim into the backdrop. */
export function Ground({ surface, tile = 4, size = 60, color = "#ffffff", y = 0, roughness = surface === "concrete" ? 1.18 : 1, solid = 0.45, geometry, shift }: GroundProps) {
  const map = useSurface(surface, tiledPhoto)
  const detail = useSurface(surface === "concrete" ? "concrete-n" : "soil-n", tiledData)
  const moved = useMemo(() => ({ value: new THREE.Vector2() }), [])
  useFrame(() => { if (shift?.current) moved.value.set(shift.current.x, shift.current.y) })
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map, normalMap: detail, color, roughness, metalness: 0, transparent: true })
    m.normalScale.setScalar(surface === "concrete" ? 0.22 : surface === "grass" ? 0.5 : 1)
    m.envMapIntensity = 0.85
    m.onBeforeCompile = (s) => {
      s.uniforms.uTile = { value: tile }
      s.uniforms.uShift = moved
      s.uniforms.uFade = { value: new THREE.Vector2((size / 2) * solid, size / 2) }
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vGround; uniform float uTile; uniform vec2 uShift;")
        .replace("#include <uv_vertex>", `#include <uv_vertex>
          vGround = (modelMatrix * vec4(position, 1.0)).xz;
          vMapUv = vNormalMapUv = vec2(vGround.x + uShift.x, -vGround.y - uShift.y) / uTile;`)
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vGround; uniform vec2 uFade;")
        // A second, larger and turned copy hides the repeat.
        .replace("#include <map_fragment>", `
          vec3 g1 = texture2D(map, vMapUv).rgb;
          vec3 g2 = texture2D(map, mat2(0.36, 0.23, -0.23, 0.36) * vMapUv).rgb;
          diffuseColor.rgb *= g1 * (0.45 + g2 * ${surface === "grass" ? "2.6" : "1.15"});
          diffuseColor.a *= 1.0 - smoothstep(uFade.x, uFade.y, length(vGround - cameraPosition.xz));`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(roughness * texture2D(normalMap, vNormalMapUv).b, 0.12, 1.0);")
        .replace("#include <normal_fragment_maps>", `
          vec3 mapN = vec3(texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0, 0.0);
          mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));
          mapN.xy *= normalScale;
          normal = normalize(tbn * mapN);`)
    }
    m.customProgramCacheKey = () => `ground-${surface}`
    return m
  }, [map, detail, color, roughness, surface, tile, size, solid, moved])
  useEffect(() => () => material.dispose(), [material])
  return (
    <mesh position-y={y} rotation-x={geometry ? 0 : -Math.PI / 2} receiveShadow material={material} geometry={geometry} renderOrder={-5}>
      {!geometry && <circleGeometry args={[size / 2, 64]} />}
    </mesh>
  )
}
