import * as THREE from "three"

type Spec = Omit<THREE.MeshPhysicalMaterialParameters, "map"> & { texture?: string }

/** One look for every model. Keys match the material names in the GLB files. */
const SPECS: Record<string, Spec> = {
  shell: { color: "#c9ced6", metalness: 0.05, roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.28 },
  graphite: { color: "#2a2f38", metalness: 0.7, roughness: 0.42 },
  darkmetal: { color: "#3b414c", metalness: 0.9, roughness: 0.36 },
  steel: { color: "#c3c8d0", metalness: 1, roughness: 0.24 },
  orange: { color: "#f0641e", metalness: 0.05, roughness: 0.4, clearcoat: 0.4 },
  rubber: { color: "#15171b", metalness: 0, roughness: 0.82 },
  plastic: { color: "#191c21", metalness: 0, roughness: 0.46 },
  white: { color: "#d9dce0", metalness: 0, roughness: 0.5 },
  gold: { color: "#e8b75a", metalness: 1, roughness: 0.26 },
  brass: { color: "#c99a4b", metalness: 1, roughness: 0.3 },
  copper: { color: "#d2713a", metalness: 1, roughness: 0.34 },
  chip: { color: "#14161a", metalness: 0, roughness: 0.4 },
  carbon: { color: "#23272e", metalness: 0.4, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.3 },
  pcb_black: { color: "#12161c", metalness: 0.1, roughness: 0.42 },
  pcb_blue: { color: "#0b4778", metalness: 0.1, roughness: 0.42 },
  pcb_red: { color: "#7c1213", metalness: 0.1, roughness: 0.42 },
  blue: { color: "#1f5fc4", metalness: 0, roughness: 0.42 },
  red: { color: "#b3261c", metalness: 0, roughness: 0.5 },
  brown: { color: "#4a2a16", metalness: 0, roughness: 0.6 },
  tan: { color: "#b28c5c", metalness: 0, roughness: 0.62 },
  glass: { color: "#0a1626", metalness: 0.4, roughness: 0.06, clearcoat: 1 },
  floor: { color: "#141c29", metalness: 0.5, roughness: 0.46 },
  hole: { color: "#030406", metalness: 0, roughness: 0.95 },
  led_cyan: { color: "#0a2530", emissive: "#4fd2ff", emissiveIntensity: 2.4, roughness: 0.4 },
  led_orange: { color: "#2a1206", emissive: "#ff8a3d", emissiveIntensity: 2.2, roughness: 0.4 },
  screen: { color: "#06202a", emissive: "#2aa7d6", emissiveIntensity: 1.1, roughness: 0.2 },
  tex_esp32: { texture: "pcb-esp32", metalness: 0.1, roughness: 0.42 },
  tex_uno: { texture: "pcb-uno", metalness: 0.1, roughness: 0.42 },
  tex_sensor: { texture: "pcb-sensor", metalness: 0.1, roughness: 0.42 },
  tex_driver: { texture: "pcb-driver", metalness: 0.1, roughness: 0.42 },
  tex_marks: { texture: "marks", metalness: 0, roughness: 0.5 },
}

/**
 * Materials for one canvas. Each canvas owns its own set so that closing one
 * scene can free its GPU memory without touching another that is still running.
 */
export class MaterialLibrary {
  private readonly made = new Map<string, THREE.MeshStandardMaterial>()
  private readonly loader = new THREE.TextureLoader()

  constructor(private readonly rich: boolean) {}

  get(name: string): THREE.MeshStandardMaterial {
    const existing = this.made.get(name)
    if (existing) return existing
    const { texture, clearcoat, clearcoatRoughness = 0.2, ...spec } = SPECS[name] ?? SPECS.graphite
    // Clearcoat costs a second specular lobe, so only capable devices pay for it.
    const material = this.rich && clearcoat
      ? new THREE.MeshPhysicalMaterial({ ...spec, clearcoat, clearcoatRoughness })
      : new THREE.MeshStandardMaterial(spec)
    material.name = name
    if (texture) {
      const map = this.loader.load(`/models/${texture}.webp`)
      map.flipY = false // glTF texture coordinates start at the top
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = this.rich ? 8 : 2
      material.map = map
    }
    this.made.set(name, material)
    return material
  }

  dispose() {
    for (const m of this.made.values()) {
      m.map?.dispose()
      m.dispose()
    }
    this.made.clear()
  }
}
