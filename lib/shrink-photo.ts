/** The largest size with the same shape that fits in a square of `max`. Never larger than the original. */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** Makes a phone photo small enough to send quickly. Runs in the browser. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const address = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = address
    await image.decode()
    const { width, height } = fitWithin(image.naturalWidth, image.naturalHeight, 1200)
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")!
    context.fillStyle = "#fff"
    context.fillRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88))
    if (!small) throw new Error("empty")
    return small
  } catch {
    throw new Error("This photo could not be opened here. Save it as a JPG, or take a new photo.")
  } finally {
    URL.revokeObjectURL(address)
  }
}
