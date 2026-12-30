import { isPartId, readPhoto } from "@/lib/product-photos"

/** A photo that staff uploaded. A new photo gets a new address, so this one can be kept. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params
  const version = /^([a-f0-9]{12})\.webp$/.exec(file)?.[1]
  const missing = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } })
  if (!version || !isPartId(id)) return missing()
  try {
    const photo = await readPhoto(id, version)
    if (!photo) return missing()
    return new Response(new Uint8Array(photo), {
      headers: {
        "Content-Type": "image/webp",
        "X-Content-Type-Options": "nosniff",
        // Vercel keeps it for a day, so a removed photo is gone from there within a day.
        "Cache-Control": "public, max-age=604800, s-maxage=86400",
      },
    })
  } catch (error) {
    console.error("[product-photos]", error)
    return new Response("Try again later", { status: 503, headers: { "Cache-Control": "no-store" } })
  }
}
