import { isPartId, readPhoto } from "@/lib/product-photos"

/** A photo that staff uploaded. A new photo gets a new address, so this one can be kept. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params
  const version = /^([a-f0-9]{12})\.webp$/.exec(file)?.[1]
  const missing = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } })
  if (!version || !isPartId(id)) return missing()
  try {
    const found = await readPhoto(id)
    if (!found) return missing()
    return new Response(new Uint8Array(found.photo), {
      headers: {
        "Content-Type": "image/webp",
        "X-Content-Type-Options": "nosniff",
        // One day at most, so a removed photo is gone everywhere within a day. A product list that is a minute old
        // can still name the photo that was replaced: that address gets the new photo, but only for now.
        "Cache-Control": found.version === version ? "public, max-age=86400, s-maxage=86400" : "no-store",
      },
    })
  } catch (error) {
    console.error("[product-photos]", error)
    return new Response("Try again later", { status: 503, headers: { "Cache-Control": "no-store" } })
  }
}
