import * as THREE from "three"
import names from "./looks.json"

type Finish = {
  /** Paint over metal: chips to bare metal along the edges the models mark as worn. */
  paint?: number
  /** Dirt that settles in joints and low corners. */
  dirt?: number
  /** How unevenly the surface shines: smudges, handling, brushed streaks. */
  smudge?: number
  /** Patchiness of the colour itself. */
  patch?: number
  /** Height of the surface grain. */
  grain?: number
  /** Repeats of the wear pattern across the part. */
  wear?: number
}
type Look = Finish & { color: string; metalness?: number; roughness: number; emissive?: string; emissiveIntensity?: number }
type Textured = Finish & { color?: string; metalness: number; roughness: number; texture: string }

/**
 * One look for every model. The model export joins all plain surfaces of a part
 * into one mesh and stores each vertex's look as its place in looks.json, so a
 * part with ten finishes is still a single draw call.
 */
const LOOKS: Record<string, Look> = {
  paint: { color: "#c8480f", metalness: 0, roughness: 0.42, paint: 1, dirt: 0.55, smudge: 0.35, patch: 0.16 },
  shell: { color: "#b9bcbd", metalness: 0, roughness: 0.46, paint: 0.8, dirt: 0.6, smudge: 0.35, patch: 0.14 },
  yellow: { color: "#d08a08", metalness: 0, roughness: 0.5, paint: 1, dirt: 0.6, smudge: 0.3, patch: 0.16 },
  steelblue: { color: "#1d3f6e", metalness: 0, roughness: 0.48, paint: 0.9, dirt: 0.55, smudge: 0.3, patch: 0.16 },
  graphite: { color: "#2b2e33", metalness: 0.25, roughness: 0.54, paint: 0.4, dirt: 0.4, smudge: 0.16, patch: 0.1 },
  darkmetal: { color: "#4a4d52", metalness: 0.95, roughness: 0.42, dirt: 0.45, smudge: 0.5, patch: 0.2 },
  steel: { color: "#b4b6b8", metalness: 1, roughness: 0.3, dirt: 0.35, smudge: 0.55, patch: 0.12 },
  orange: { color: "#cf5216", metalness: 0, roughness: 0.48, dirt: 0.4, smudge: 0.3, patch: 0.12 },
  rubber: { color: "#18191a", metalness: 0, roughness: 0.88, dirt: 0.5, smudge: 0.25, patch: 0.35, grain: 0.3 },
  plastic: { color: "#1b1c1f", metalness: 0, roughness: 0.52, dirt: 0.3, smudge: 0.3, patch: 0.1, grain: 0.1 },
  white: { color: "#c6c7c4", metalness: 0, roughness: 0.5, dirt: 0.5, smudge: 0.25, patch: 0.12 },
  gold: { color: "#d9a650", metalness: 1, roughness: 0.3, dirt: 0.25, smudge: 0.4, patch: 0.1 },
  brass: { color: "#b98a42", metalness: 1, roughness: 0.34, dirt: 0.35, smudge: 0.45, patch: 0.18 },
  copper: { color: "#b8622f", metalness: 1, roughness: 0.36, dirt: 0.35, smudge: 0.4, patch: 0.2 },
  chip: { color: "#17181a", metalness: 0, roughness: 0.5, dirt: 0.2, smudge: 0.3, patch: 0.1, grain: 0.15 },
  carbon: { color: "#1e2023", metalness: 0.2, roughness: 0.42, dirt: 0.3, smudge: 0.35, patch: 0.2 },
  pcb_black: { color: "#12161c", metalness: 0.1, roughness: 0.42, dirt: 0.25, smudge: 0.3 },
  pcb_blue: { color: "#0b4070", metalness: 0.1, roughness: 0.42, dirt: 0.25, smudge: 0.3 },
  pcb_red: { color: "#6d1212", metalness: 0.1, roughness: 0.42, dirt: 0.25, smudge: 0.3 },
  blue: { color: "#1b4c96", metalness: 0, roughness: 0.46, dirt: 0.3, smudge: 0.3, patch: 0.1 },
  red: { color: "#9c241b", metalness: 0, roughness: 0.46, dirt: 0.35, smudge: 0.3, patch: 0.12 },
  brown: { color: "#4a2a16", metalness: 0, roughness: 0.6 },
  tan: { color: "#a78358", metalness: 0, roughness: 0.62, patch: 0.1 },
  card: { color: "#a07a50", metalness: 0, roughness: 0.88, dirt: 0.35, smudge: 0.1, patch: 0.16, grain: 0.12 },
  tape: { color: "#a98d5e", metalness: 0, roughness: 0.34, dirt: 0.2, smudge: 0.4, patch: 0.1 },
  wood: { color: "#a58a66", metalness: 0, roughness: 0.86, dirt: 0.55, smudge: 0.1, patch: 0.45, grain: 0.35 },
  rock: { color: "#8a6a58", metalness: 0, roughness: 0.94, dirt: 0.12, patch: 0.5, grain: 1.6, wear: 1.3 },
  glass: { color: "#0a1626", metalness: 0.4, roughness: 0.06, smudge: 0.1 },
  floor: { color: "#33373c", metalness: 0, roughness: 0.66, dirt: 0.4, smudge: 0.45, patch: 0.4, grain: 0.1, wear: 5 },
  hole: { color: "#030406", metalness: 0, roughness: 0.95 },
  lamp: { color: "#ffffff", emissive: "#fff2dc", emissiveIntensity: 7, roughness: 0.4 },
  led_cyan: { color: "#0a2530", emissive: "#4fd2ff", emissiveIntensity: 2.2, roughness: 0.4 },
  led_orange: { color: "#2a1206", emissive: "#ff8a3d", emissiveIntensity: 2.2, roughness: 0.4 },
  screen: { color: "#06202a", emissive: "#2aa7d6", emissiveIntensity: 0.9, roughness: 0.2 },
}

/** Surfaces with their own picture stay separate. Keys match the material names in the GLB files. */
const TEXTURED: Record<string, Textured> = {
  tex_esp32: { texture: "pcb-esp32", metalness: 0.1, roughness: 0.42, dirt: 0.2, smudge: 0.25 },
  tex_uno: { texture: "pcb-uno", metalness: 0.1, roughness: 0.42, dirt: 0.2, smudge: 0.25 },
  tex_sensor: { texture: "pcb-sensor", metalness: 0.1, roughness: 0.42, dirt: 0.2, smudge: 0.25 },
  tex_driver: { texture: "pcb-driver", metalness: 0.1, roughness: 0.42, dirt: 0.2, smudge: 0.25 },
  tex_marks: { texture: "marks", metalness: 0, roughness: 0.5 },
  tex_solar: { color: "#aeb2ba", texture: "env/solar", metalness: 0.35, roughness: 0.16, dirt: 0.35, smudge: 0.25, patch: 0.1 },
}

const SIZE = 128

let noisePixels: Uint8Array | null = null

/** Seamless noise for the wear shader: blotches, scratches, smudges and grain, one per channel. */
function makeNoise() {
  const hash = (x: number, y: number, k: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453
    return s - Math.floor(s)
  }
  const value = (x: number, y: number, cx: number, cy: number, k: number) => {
    const u = (x / SIZE) * cx
    const v = (y / SIZE) * cy
    const i = Math.floor(u)
    const j = Math.floor(v)
    const fu = (u - i) ** 2 * (3 - 2 * (u - i))
    const fv = (v - j) ** 2 * (3 - 2 * (v - j))
    const at = (a: number, b: number) => hash(a % cx, b % cy, k)
    return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv
  }
  const data = new Uint8Array(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const o = (y * SIZE + x) * 4
    const n = (c: number, k: number) => value(x, y, c, c, k)
    data[o] = 255 * (n(3, 1) * 0.45 + n(7, 2) * 0.27 + n(17, 3) * 0.16 + n(41, 4) * 0.12)
    data[o + 1] = 255 * (n(11, 5) * 0.4 + n(29, 6) * 0.35 + n(64, 7) * 0.25)
    data[o + 2] = 255 * (value(x, y, 2, 42, 8) * 0.4 + value(x, y, 4, 64, 9) * 0.25 + n(5, 10) * 0.35)
    data[o + 3] = 255 * (n(64, 11) * 0.5 + n(32, 12) * 0.3 + n(13, 13) * 0.2)
  }
  return data
}

function wearTexture() {
  const t = new THREE.DataTexture((noisePixels ??= makeNoise()), SIZE, SIZE)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

/** How worn a surface looks. Products are shown as sold: no chips, no dirt. */
function wearOf(f: Finish, fresh: boolean): [paint: number, dirt: number, smudge: number, patch: number] {
  const { paint = 0, dirt = 0, smudge = 0, patch = 0 } = f
  return fresh ? [0, 0, smudge * 0.35, patch * 0.3] : [paint, dirt, smudge, patch]
}

/** Place of a named look in the table the shader reads. */
export const lookIndex = (name: string) => names.indexOf(name)

/** One row per look: colour + metalness, glow + roughness, wear, pattern size + grain. */
export function lookTable(fresh: boolean) {
  const data = new Float32Array(names.length * 16)
  names.forEach((name, row) => {
    const l = LOOKS[name]
    if (!l) throw new Error(`No look called "${name}"`)
    const c = new THREE.Color(l.color)
    const glow = new THREE.Color(l.emissive ?? "#000000").multiplyScalar(l.emissiveIntensity ?? 1)
    data.set([
      c.r, c.g, c.b, l.metalness ?? 0,
      glow.r, glow.g, glow.b, l.roughness,
      ...wearOf(l, fresh),
      l.wear ?? 1.4, l.grain ?? 0, 0, 0,
    ], row * 16)
  })
  return data
}

function lookTexture(fresh: boolean) {
  const t = new THREE.DataTexture(lookTable(fresh), 4, names.length, THREE.RGBAFormat, THREE.FloatType)
  t.needsUpdate = true
  return t
}

const LOOK_NAMES = ["vTint", "vGlow", "vAge"].map((n) => `vec4 ${n};`)

/**
 * Colours, uses and ages a standard material. The models carry baked occlusion
 * in the red vertex colour, worn edges in green and the look in blue; noise is
 * projected from three sides in the part's own space, so no texture coordinates
 * are needed. `source` is the look table, or the one look of a textured surface.
 */
function dress(material: THREE.MeshStandardMaterial, noise: THREE.Texture, source: { table: THREE.Texture } | { look: Textured; fresh: boolean }) {
  const table = "table" in source
  const uniforms: Record<string, THREE.IUniform> = { uNoise: { value: noise } }
  if (table) uniforms.uLooks = { value: source.table }
  else {
    const c = new THREE.Color(source.look.color ?? "#ffffff")
    uniforms.vTint = { value: new THREE.Vector4(c.r, c.g, c.b, source.look.metalness) }
    uniforms.vGlow = { value: new THREE.Vector4(0, 0, 0, source.look.roughness) }
    uniforms.vAge = { value: new THREE.Vector4(...wearOf(source.look, source.fresh)) }
    uniforms.vWear = { value: new THREE.Vector2(source.look.wear ?? 1.4, source.look.grain ?? 0) }
  }
  const declare = [...LOOK_NAMES, "vec2 vWear;"].map((d) => (table ? `flat varying ${d}` : `uniform ${d}`)).join(" ")
  material.vertexColors = true
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        varying vec3 vPart; varying vec3 vSide;
        ${table ? `uniform highp sampler2D uLooks; ${declare}` : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPart = position; vSide = normal;
        ${table ? `int look = int(color.b * 255.0 + 0.5);
        vTint = texelFetch(uLooks, ivec2(0, look), 0); vGlow = texelFetch(uLooks, ivec2(1, look), 0);
        vAge = texelFetch(uLooks, ivec2(2, look), 0); vWear = texelFetch(uLooks, ivec2(3, look), 0).xy;` : ""}`)
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vPart; varying vec3 vSide;
        uniform sampler2D uNoise; ${declare}`)
      .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = vGlow.rgb;")
      .replace("#include <color_fragment>", `
        vec3 side = pow(abs(normalize(vSide)), vec3(4.0)); side /= side.x + side.y + side.z;
        vec3 at = vPart * vWear.x;
        vec4 worn = texture2D(uNoise, at.yz) * side.x + texture2D(uNoise, at.xz) * side.y + texture2D(uNoise, at.xy) * side.z;
        vec4 tiny = texture2D(uNoise, at.yz * 4.3) * side.x + texture2D(uNoise, at.xz * 4.3) * side.y + texture2D(uNoise, at.xy * 4.3) * side.z;
        float shut = vColor.r;
        float edge = vColor.g * smoothstep(0.38, 0.62, worn.g * 0.55 + tiny.g * 0.45 + 0.05);
        float nick = smoothstep(0.64, 0.68, tiny.g * 0.6 + worn.r * 0.4);
        float bare = vAge.x * clamp(edge * 0.85 + nick * 0.8, 0.0, 1.0);
        float dirt = vAge.y * clamp((1.0 - shut) * 1.25 + smoothstep(0.52, 0.8, worn.r) * 0.45, 0.0, 1.0);
        diffuseColor.rgb *= vTint.rgb * (1.0 + (worn.r + tiny.r * 0.5 - 0.75) * 1.8 * vAge.w);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.41, 0.40), bare);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.038, 0.032), dirt * 0.62);
        diffuseColor.rgb *= mix(1.0, shut, 0.45);`)
      .replace("#include <roughnessmap_fragment>", `
        float roughnessFactor = vGlow.a + (worn.b + tiny.a * 0.5 - 0.75) * vAge.z;
        roughnessFactor = clamp(mix(mix(roughnessFactor, 0.4, bare), 0.92, dirt * 0.7), 0.06, 1.0);`)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = mix(vTint.a, 0.95, bare) * (1.0 - dirt * 0.55);")
      .replace("#include <normal_fragment_maps>", `
        float bump = (worn.r * 0.9 + tiny.a * 0.35 + tiny.r * 0.3) * vWear.y * 0.05;
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
        float bx = dFdx(bump), by = dFdy(bump);
        float reach = length(fwidth(vPart)) / max(length(fwidth(vViewPosition)), 1e-6);
        vec3 r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1);
        if (vWear.y > 0.0 && det != 0.0) normal = normalize(abs(det) * normal - sign(det) * (bx * r1 + by * r2) / max(reach, 1e-4));`)
      .replace("#include <aomap_fragment>", `
        reflectedLight.indirectDiffuse *= shut;
        reflectedLight.indirectSpecular *= mix(shut * shut, 1.0, 0.12);`)
  }
  material.customProgramCacheKey = () => (table ? "dressed-table" : "dressed-one")
}

/** The material the model export gives to every surface without its own picture. */
export const SOLID = "solid"

/**
 * Materials for one canvas. Each canvas owns its own set so that closing one
 * scene can free its GPU memory without touching another that is still running.
 */
export class MaterialLibrary {
  private readonly made = new Map<string, THREE.MeshStandardMaterial>()
  private readonly loader = new THREE.TextureLoader()
  private readonly noise = wearTexture()
  private readonly looks: THREE.Texture

  /** `fresh` leaves out chips and dirt, for products shown as they are sold. */
  constructor(private readonly rich: boolean, private readonly fresh = false) {
    this.looks = lookTexture(fresh)
  }

  get(name: string): THREE.MeshStandardMaterial {
    const existing = this.made.get(name)
    if (existing) return existing
    const material = new THREE.MeshStandardMaterial()
    material.name = name
    const look = TEXTURED[name]
    if (look) {
      const map = this.loader.load(`/models/${look.texture}.webp`)
      map.flipY = false // glTF texture coordinates start at the top
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = this.rich ? 8 : 2
      material.map = map
      dress(material, this.noise, { look, fresh: this.fresh })
    } else dress(material, this.noise, { table: this.looks })
    this.made.set(name, material)
    return material
  }

  dispose() {
    for (const m of this.made.values()) {
      m.map?.dispose()
      m.dispose()
    }
    this.made.clear()
    this.noise.dispose()
    this.looks.dispose()
  }
}
