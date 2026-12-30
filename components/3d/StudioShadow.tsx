"use client"

import { useEffect, useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import * as THREE from "three"
import { studioLights } from "@/lib/studio-light"
import { damp, step } from "./Model"

/** One hundred and twenty-six lights of 2/255 each add up to just under full black. */
const LIGHTS = studioLights(126)
const STEP = 2 / 255
const PER_FRAME = 7
const PIXELS = 512

/**
 * Flattens the product onto the table along one light's direction, seen from above.
 * Each light sits a little nearer than the last, so within one light a spot is
 * darkened only once however many layers of the product cover it.
 */
const flattened = () => new THREE.ShaderMaterial({
  uniforms: { lean: { value: new THREE.Vector2() }, near: { value: 0 }, reach: { value: 1 } },
  vertexShader: `uniform vec2 lean; uniform float near; uniform float reach;
    void main(){
      vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
      vec2 onTable = p.xz - lean * max(p.y, 0.0);
      gl_Position = vec4(onTable.x / reach, -onTable.y / reach, near, 1.0);
    }`,
  fragmentShader: `void main(){ gl_FragColor = vec4(${STEP.toFixed(8)}); }`,
  side: THREE.DoubleSide,
  depthFunc: THREE.LessDepth,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
})

const ACROSS = "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }"

/** Melts the outlines of the single lights together: a lot in the faint outer shade, hardly where the product touches the table. */
const smoothed = (shade: THREE.Texture) => new THREE.ShaderMaterial({
  uniforms: { shade: { value: shade } },
  vertexShader: ACROSS,
  fragmentShader: `varying vec2 v; uniform sampler2D shade;
    float around(float size){
      float sum = 0.0;
      for (int i = 0; i < 48; i++) {
        float k = float(i);
        sum += texture2D(shade, v + size * sqrt((k + 0.5) / 48.0) * vec2(cos(k * 2.39996), sin(k * 2.39996))).r;
      }
      return sum / 48.0;
    }
    void main(){ gl_FragColor = vec4(around(mix(0.06, 0.006, smoothstep(0.08, 0.6, around(0.03))))); }`,
  depthTest: false,
})

/** Clear plastic and glass let the light through. */
const isClear = (m: THREE.Material) => (m as THREE.MeshPhysicalMaterial).transmission > 0 || (m.transparent && m.opacity < 0.6)

type Props = {
  /** The product, standing on the table and in its final size. */
  product: THREE.Object3D
  /** Half the width of the shaded square. */
  reach: number
  opacity: number
}

/**
 * The soft shade a product casts under a wide studio light: dark where it touches
 * the table, fading as it rises. The light is the same from every side, so the shade
 * can turn with the product and is worked out only once, over a few frames.
 */
export function StudioShadow({ product, reach, opacity }: Props) {
  const mesh = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null)
  const bake = useMemo(() => {
    const material = flattened()
    material.uniforms.reach.value = reach
    const scene = new THREE.Scene()
    const copy = product.clone(true)
    copy.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.visible = ![o.material].flat().every(isClear)
      o.material = material
      o.frustumCulled = false
    })
    scene.add(copy)
    const target = () => new THREE.WebGLRenderTarget(PIXELS, PIXELS, { generateMipmaps: false })
    const [rough, final] = [target(), target()]
    const melt = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), smoothed(rough.texture))
    melt.frustumCulled = false
    return { scene, material, melt, rough, final, camera: new THREE.Camera(), done: 0 }
  }, [product, reach])

  const shade = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { shade: { value: bake.final.texture }, opacity: { value: 0 } },
    vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 v; uniform sampler2D shade; uniform float opacity;
      void main(){
        float edge = 1.0 - smoothstep(0.75, 1.0, length(v - 0.5) * 2.0);
        gl_FragColor = vec4(0.03, 0.045, 0.07, texture2D(shade, v).r * opacity * edge);
      }`,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  }), [bake])

  useEffect(() => () => {
    for (const made of [bake.rough, bake.final, bake.material, bake.melt.geometry, bake.melt.material]) made.dispose()
  }, [bake])
  useEffect(() => () => shade.dispose(), [shade])

  useFrame(({ gl }, delta) => {
    if (bake.done === LIGHTS.length) {
      const { uniforms } = mesh.current!.material
      uniforms.opacity.value = damp(uniforms.opacity.value, opacity, 8, step(delta))
      return
    }
    const before = gl.autoClear
    gl.setRenderTarget(bake.rough)
    gl.autoClear = false
    if (bake.done === 0) gl.clear()
    for (let i = 0; i < PER_FRAME && bake.done < LIGHTS.length; i++) {
      const { lean, near } = bake.material.uniforms
      lean.value.set(...LIGHTS[bake.done])
      near.value = 1 - (2 * (bake.done + 1)) / (LIGHTS.length + 1)
      bake.material.uniformsNeedUpdate = true
      gl.render(bake.scene, bake.camera)
      bake.done++
    }
    gl.autoClear = before
    if (bake.done === LIGHTS.length) {
      gl.setRenderTarget(bake.final)
      gl.render(bake.melt, bake.camera)
    }
    gl.setRenderTarget(null)
  })

  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} position-y={0.002} material={shade}>
      <planeGeometry args={[reach * 2, reach * 2]} />
    </mesh>
  )
}
