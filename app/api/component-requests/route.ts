import type { NextRequest } from "next/server"
import { guardApiRequest } from "@/lib/api-guard"
import { componentRequestSchema } from "@/lib/component-request"
import { queryNeon } from "@/lib/postgres-db"

// Write only. The separate admin application owns reads and manual pricing.
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "component-requests", maxRequests: 6, windowMs: 5 * 60_000,
  })
  if (blocked) return blocked

  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return Response.json({ error: "Please send the reviewed list." }, { status: 415 })
  }
  if (Number(req.headers.get("content-length")) > 192 * 1024) {
    return Response.json({ error: "Please split the list into smaller requests." }, { status: 413 })
  }
  const parsed = componentRequestSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return Response.json({ error: "Check your name, contact details and component quantities." }, { status: 400 })
  }

  const { id, customerName, contact, items } = parsed.data
  try {
    // A retry after a lost response must not create a second request or overwrite
    // the original list (including any work the operator has done since).
    const params = [id, customerName, contact, JSON.stringify(items)]
    const [created] = await queryNeon<{ id: string }>(
      `INSERT INTO public.component_requests (id, customer_name, contact, items)
       VALUES ($1, $2, $3, $4::jsonb) ON CONFLICT (id) DO NOTHING RETURNING id`, params)
    if (!created) {
      const [existing] = await queryNeon<{ id: string }>(
        `SELECT id FROM public.component_requests WHERE id = $1 AND customer_name = $2
         AND contact = $3 AND items = $4::jsonb`, params)
      if (!existing) {
        return Response.json({ error: "This reference is already in use. Please start a new list." }, { status: 409 })
      }
    }
    return Response.json({ id }, { status: created ? 201 : 200 })
  } catch {
    return Response.json({ error: "We couldn’t confirm your request. Keep this page open and try again." }, { status: 503 })
  }
}
