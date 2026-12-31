/** How light a pixel must be to count as background. The shop's own photos carry its logo in a very pale green. */
const WHITE = 232
/** Share of a photo's edge that must be white before its background is taken away. */
const EDGE = 0.94

/**
 * Makes the white around a part see-through, so the part can stand in front of its card.
 * Only white that touches the edge of the photo goes: white areas of the part itself stay.
 * Returns false, and changes nothing, when the photo has no plain white background.
 */
export function cutBackground(data: Uint8ClampedArray, width: number, height: number): boolean {
  const light = (i: number) => Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])
  const edge: number[] = []
  for (let x = 0; x < width; x++) edge.push(x, (height - 1) * width + x)
  for (let y = 0; y < height; y++) edge.push(y * width, y * width + width - 1)
  if (edge.filter((i) => light(i) >= WHITE).length < edge.length * EDGE) return false

  const total = width * height
  const cleared = new Uint8Array(total)
  const queue = new Int32Array(total)
  let end = 0
  const visit = (i: number) => {
    if (cleared[i] || light(i) < WHITE) return
    cleared[i] = 1
    queue[end++] = i
  }
  edge.forEach(visit)
  for (let n = 0; n < end; n++) {
    const i = queue[n]
    const x = i % width
    if (x > 0) visit(i - 1)
    if (x < width - 1) visit(i + 1)
    if (i >= width) visit(i - width)
    if (i < total - width) visit(i + width)
  }
  if (end > total * 0.99) return false

  for (let n = 0; n < end; n++) {
    const i = queue[n]
    data[i * 4 + 3] = 0
    const x = i % width
    // The rim is a mix of the part and the white behind it: the paler, the clearer.
    for (const j of [x > 0 ? i - 1 : i, x < width - 1 ? i + 1 : i, i - width, i + width]) {
      if (j >= 0 && j < total && !cleared[j]) data[j * 4 + 3] = Math.min(255, Math.max(40, (255 - light(j)) * 3))
    }
  }
  return true
}
