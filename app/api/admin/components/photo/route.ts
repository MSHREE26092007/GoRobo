import type { NextRequest } from "next/server"
import { guardApiRequest } from "@/lib/api-guard"
import { isAuthorizedAdminRequest } from "@/lib/auth-server"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { invalidateLiveProductsCache } from "@/lib/products-db"
import { isPartId, MAX_PHOTO_BYTES, PhotoError, preparePhoto, removePhoto, savePhoto } from "@/lib/product-photos"

export const dynamic = "force-dynamic"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "POST, DELETE, OPTIONS")
}

/** Runs `work` for signed-in staff only. It returns the part's new picture address, or null if there is nothing to change. */
async function forStaff(req: NextRequest, missing: string, work: (id: string) => Promise<string | null>) {
  const blocked = await guardApiRequest(req, { prefix: "admin-photo", maxRequests: 30, windowMs: 60_000 })
  if (blocked) return blocked
  const refuse = (error: string, status: number) => jsonWithCors(req, { success: false, error }, { status })
  if (!(await isAuthorizedAdminRequest(req))) return refuse("Sign in as staff first.", 401)
  const id = new URL(req.url).searchParams.get("id") ?? ""
  if (!isPartId(id)) return refuse("Choose a part first.", 400)
  try {
    const image = await work(id)
    if (image === null) return refuse(missing, 404)
    invalidateLiveProductsCache()
    return jsonWithCors(req, { success: true, image })
  } catch (error) {
    if (error instanceof PhotoError) return refuse(error.message, error.message === TOO_LARGE ? 413 : 400)
    console.error("[admin/components/photo]", error)
    return refuse("The photo could not be changed, because the shop's database did not answer. Try again in a minute.", 503)
  }
}

const TOO_LARGE = "This photo is too large. Choose one under 4 MB."

/** Body: the photo itself. */
export async function POST(req: NextRequest) {
  return forStaff(req, "This part is not in the shop any more.", async (id) => {
    if (Number(req.headers.get("content-length")) > MAX_PHOTO_BYTES) throw new PhotoError(TOO_LARGE)
    const file = Buffer.from(await req.arrayBuffer())
    if (file.length > MAX_PHOTO_BYTES) throw new PhotoError(TOO_LARGE)
    return savePhoto(id, await preparePhoto(file))
  })
}

export async function DELETE(req: NextRequest) {
  return forStaff(req, "This part has no uploaded photo.", removePhoto)
}
