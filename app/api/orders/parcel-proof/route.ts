import { createHash, scrypt } from "node:crypto"
import { promisify } from "node:util"
import sharp from "sharp"
import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { guardApiRequest } from "@/lib/api-guard"
import { getAuthenticatedSession } from "@/lib/auth-server"
import { matchesOrderOwner } from "@/lib/orders-local"
import { mapPostgresOrderRow, queryNeon } from "@/lib/postgres-db"
import { receivedPhotoItemSchema } from "@/lib/validation"

const deriveKey = promisify(scrypt)
const submission = z.object({
  orderId: z.string().uuid(),
  deliveryCode: z.string().regex(/^\d{8}$/),
  photo: receivedPhotoItemSchema.shape.imageDataUrl,
})

function reply(message: string, status: number) {
  return NextResponse.json({ message }, { status, headers: { "Cache-Control": "private, no-store" } })
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, { prefix: "confirm-parcel", maxRequests: 12, windowMs: 60000 })
  if (blocked) return blocked
  const session = await getAuthenticatedSession(req)
  if (!session.authenticated || !session.userId || session.provider === "admin_key") {
    return reply("Sign in with the account used for this order.", 401)
  }
  const parsed = submission.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return reply("Add a parcel photo and the eight-digit delivery code.", 400)
  const { orderId, deliveryCode, photo } = parsed.data

  try {
    const [row] = await queryNeon(
      `SELECT o.*, r.generation, r.verified_at, r.attempts
       FROM public.orders o LEFT JOIN public.parcel_receipts r ON o.id = r.order_id
       WHERE o.id = $1`, [orderId]
    )
    if (!row || !matchesOrderOwner(mapPostgresOrderRow(row), {
      userId: session.userId, email: session.verifiedEmail, phone: session.verifiedPhone,
    })) return reply("Sign in with the account used for this order.", 403)
    if (row.status !== "delivered") return reply("Wait until the order is marked delivered.", 409)
    if (row.verified_at) return reply("Parcel already verified.", 200)
    if (!row.generation) return reply("No delivery code has been issued. Contact GoRobo.", 409)
    if (Number(row.attempts) >= 5) return reply("Code locked. Contact GoRobo for a replacement.", 429)

    let jpeg: Buffer
    try {
      const image = sharp(Buffer.from(photo.split(",")[1], "base64"), { limitInputPixels: 4000000 })
      const info = await image.metadata()
      if (info.format !== "jpeg" || Math.min(info.width, info.height) < 200) {
        return reply("Choose a larger, clear photo of the parcel.", 400)
      }
      jpeg = await image.rotate().resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 82 }).toBuffer()
    } catch {
      return reply("This photo could not be read. Take a new photo.", 400)
    }
    const hash = (await deriveKey(deliveryCode, String(row.generation), 32) as Buffer).toString("hex")
    const digest = createHash("sha256").update(jpeg).digest("hex")
    // A single conditional write consumes the code and records the image together.
    const [saved] = await queryNeon(
      `UPDATE public.parcel_receipts r SET
         attempts = CASE WHEN code_hash = $3 THEN attempts ELSE attempts + 1 END,
         verified_at = CASE WHEN code_hash = $3 THEN now() END,
         verified_by = CASE WHEN code_hash = $3 THEN $4::text END,
         parcel_photo = CASE WHEN code_hash = $3 THEN $5::text END,
         photo_digest = CASE WHEN code_hash = $3 THEN $6::text END,
         code_hash = CASE WHEN code_hash <> $3 THEN code_hash END
       WHERE r.order_id = $1 AND r.generation = $2 AND r.verified_at IS NULL AND r.attempts < 5
         AND EXISTS (SELECT 1 FROM public.orders o WHERE o.id = r.order_id AND o.status = 'delivered'
           AND o.user_id IS NOT DISTINCT FROM $7 AND o.phone IS NOT DISTINCT FROM $8
           AND o.customer_email IS NOT DISTINCT FROM $9 AND o.notes IS NOT DISTINCT FROM $10)
       RETURNING verified_at, attempts`,
      [orderId, row.generation, hash, session.userId, "data:image/jpeg;base64," + jpeg.toString("base64"),
        digest, row.user_id, row.phone, row.customer_email, row.notes]
    )
    if (!saved) return reply("Order or code changed. Reload the order and try again.", 409)
    if (saved.verified_at) return reply("Delivery code verified and parcel photo saved.", 200)
    if (Number(saved.attempts) >= 5) return reply("Code locked. Contact GoRobo for a replacement.", 429)
    return reply("Incorrect code. Attempts remaining: " + (5 - Number(saved.attempts)), 400)
  } catch (error) {
    if (error instanceof Error && error.message.includes("parcel_receipts_photo_digest_key")) {
      return reply("This photo was used for another order. Take a new photo.", 409)
    }
    return reply("Could not confirm delivery. Check your order and try again.", 503)
  }
}
