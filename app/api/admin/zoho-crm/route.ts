import { NextRequest } from "next/server"
import { z } from "zod"
import { isAuthorizedAdminRequest } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError } from "@/lib/validation"
import { fetchAllOrders } from "@/lib/orders-db"
import {
  getZohoCrmStatusSummary,
  syncLeadToZohoCrm,
  syncOrderToZohoCrm,
  verifyZohoCrmConnection,
} from "@/lib/zoho-crm"

const zohoAdminActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("check") }),
  z.object({
    action: z.literal("sync-lead"),
    name: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().email().max(254).optional(),
    phone: z.string().trim().min(7).max(20).optional(),
    message: z.string().trim().max(2000).optional(),
  }),
  z.object({
    action: z.literal("sync-orders"),
    limit: z.coerce.number().int().min(1).max(50).optional(),
    offset: z.coerce.number().int().min(0).max(5000).optional(),
    onlyOngoing: z.boolean().optional(),
  }),
])

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-zoho-get",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  if (!(await isAuthorizedAdminRequest(req))) {
    return jsonWithCors(
      req,
      { success: false, error: "Unauthorized: Administrator session required" },
      { status: 401 }
    )
  }

  const summary = getZohoCrmStatusSummary()
  const health = await verifyZohoCrmConnection()

  return jsonWithCors(req, {
    success: true,
    ...summary,
    ...health,
  })
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-zoho-post",
    maxRequests: 20,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  if (!(await isAuthorizedAdminRequest(req))) {
    return jsonWithCors(
      req,
      { success: false, error: "Unauthorized: Administrator session required" },
      { status: 401 }
    )
  }

  const rawBody = await req.json().catch(() => null)
  const parsed = zohoAdminActionSchema.safeParse(rawBody)
  if (!parsed.success) {
    return jsonWithCors(
      req,
      { success: false, error: formatZodError(parsed.error) },
      { status: 400 }
    )
  }

  const body = parsed.data
  if (body.action === "check") {
    const health = await verifyZohoCrmConnection()
    return jsonWithCors(req, { success: true, ...getZohoCrmStatusSummary(), ...health })
  }

  if (body.action === "sync-lead") {
    const res = await syncLeadToZohoCrm(
      {
        name: body.name || "Go RoBo Test Lead",
        email: body.email,
        phone: body.phone,
        source: "Admin Smoke Test",
        subject: "Zoho CRM Integration Verification",
        message: body.message || "Automated verification lead triggered from Go RoBo Admin Dashboard.",
      },
      { createOnly: true }
    )
    return jsonWithCors(req, { success: res.synced, result: res }, { status: res.synced ? 200 : 400 })
  }

  const maxOrders = body.limit ?? 25
  const offset = body.offset ?? 0
  const onlyOngoing = body.onlyOngoing !== false
  const allOrders = await fetchAllOrders()
  const eligibleOrders = onlyOngoing
    ? allOrders.filter((o) => o.status !== "delivered" && o.status !== "cancelled")
    : allOrders
  const targets = eligibleOrders.slice(offset, offset + maxOrders)
  const nextOffset = offset + targets.length < eligibleOrders.length ? offset + targets.length : null

  let syncedCount = 0
  let failedCount = 0
  const errors: string[] = []

  for (const order of targets) {
    const res = await syncOrderToZohoCrm(order)
    if (res.synced) {
      syncedCount += 1
    } else {
      failedCount += 1
      if (res.error && errors.length < 5) {
        errors.push(`${order.tracking_number || order.id}: ${res.error}`)
      }
    }
  }

  return jsonWithCors(req, {
    success: failedCount === 0 || syncedCount > 0,
    totalEligible: eligibleOrders.length,
    offset,
    nextOffset,
    totalAttempted: targets.length,
    syncedCount,
    failedCount,
    errors,
  })
}
