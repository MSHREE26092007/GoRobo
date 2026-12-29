const WIDEST = Math.PI / 3
const GOLDEN = Math.PI * (3 - Math.sqrt(5))

/**
 * Directions of a wide overhead studio light, split into `count` equal small lights.
 * Each is how far a shadow leans sideways, [x, z], for every unit of height.
 */
export function studioLights(count: number): [x: number, z: number][] {
  return Array.from({ length: count }, (_, i) => {
    const s = ((i + 0.5) / count) * Math.sin(WIDEST) ** 2
    const lean = Math.sqrt(s / (1 - s))
    return [Math.cos(i * GOLDEN) * lean, Math.sin(i * GOLDEN) * lean]
  })
}
