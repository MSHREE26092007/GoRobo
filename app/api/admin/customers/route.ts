import { NextRequest } from "next/server"
import {
  deleteCustomerRecord,
  listMergedCustomers,
  patchCustomerRecord,
  syncHistoricalCustomersToDb,
  upsertCustomerRecord,
} from "@/lib/customers-db"
import { verifyAdminRequest, isSafeOutboundUrl } from "@/lib/security"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import {
  adminCustomerCreateSchema,
  adminCustomerPatchSchema,
  formatZodError,
} from "@/lib/validation"

export const dynamic = "force-dynamic"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, PATCH, DELETE, OPTIONS")
}

function unauthorizedResponse(req: NextRequest) {
  return jsonWithCors(
    req,
    { success: false, error: "Unauthorized: Operator authorization required" },
    { status: 401 }
  )
}

/** GET /api/admin/customers — lists merged customers + their order histories for admin dashboard. */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-customers-get",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked
  if (!verifyAdminRequest(req)) return unauthorizedResponse(req)

  try {
    const customers = await listMergedCustomers()
    return jsonWithCors(req, {
      success: true,
      count: customers.length,
      customers,
    })
  } catch (err: unknown) {
    console.error("[api/admin/customers GET] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to load customer directory" },
      { status: 500 }
    )
  }
}

/** POST /api/admin/customers — adds/upserts a custom customer or syncs historical archive customers. */
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-customers-post",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked
  if (!verifyAdminRequest(req)) return unauthorizedResponse(req)

  try {
    const rawBody = await req.json().catch(() => null)
    if (rawBody && typeof rawBody === "object" && (rawBody as { action?: string }).action === "sync-historical") {
      const syncedCount = await syncHistoricalCustomersToDb()
      const customers = await listMergedCustomers()
      return jsonWithCors(req, {
        success: true,
        syncedCount,
        count: customers.length,
        customers,
      })
    }

    const parsed = adminCustomerCreateSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const data = parsed.data
    if (data.maps_url && !isSafeOutboundUrl(data.maps_url)) {
      return jsonWithCors(req, { success: false, error: "Invalid Google Maps URL" }, { status: 400 })
    }

    const saved = await upsertCustomerRecord({
      name: data.name,
      custom_name: data.custom_name ?? data.name,
      phone: data.phone,
      email: data.email || null,
      maps_url: data.maps_url || null,
      doorstep_address: data.doorstep_address || null,
      notes: data.notes || null,
      source: "custom",
    })

    const customers = await listMergedCustomers()
    const mergedCustomer = customers.find((c) => c.id === saved.id) || saved
    return jsonWithCors(req, { success: true, customer: mergedCustomer }, { status: 201 })
  } catch (err: unknown) {
    console.error("[api/admin/customers POST] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to save customer" },
      { status: 500 }
    )
  }
}

/** PATCH /api/admin/customers — updates a custom customer profile or notes. */
export async function PATCH(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-customers-patch",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked
  if (!verifyAdminRequest(req)) return unauthorizedResponse(req)

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = adminCustomerPatchSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const { id, maps_url, name, phone, ...rest } = parsed.data
    if (maps_url && !isSafeOutboundUrl(maps_url)) {
      return jsonWithCors(req, { success: false, error: "Invalid Google Maps URL" }, { status: 400 })
    }

    const updated = await patchCustomerRecord(id, {
      ...rest,
      ...(name ? { name } : {}),
      ...(phone ? { phone } : {}),
      ...(maps_url !== undefined ? { maps_url } : {}),
    })

    if (!updated) {
      return jsonWithCors(
        req,
        { success: false, error: "Customer record not found" },
        { status: 404 }
      )
    }

    const customers = await listMergedCustomers()
    const mergedCustomer = customers.find((c) => c.id === updated.id) || updated
    return jsonWithCors(req, { success: true, customer: mergedCustomer })
  } catch (err: unknown) {
    console.error("[api/admin/customers PATCH] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to update customer" },
      { status: 500 }
    )
  }
}

/** DELETE /api/admin/customers?id=... — removes a custom directory entry. */
export async function DELETE(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "admin-customers-delete",
    maxRequests: 20,
    windowMs: 60_000,
  })
  if (blocked) return blocked
  if (!verifyAdminRequest(req)) return unauthorizedResponse(req)

  try {
    const id = (new URL(req.url).searchParams.get("id") || "").trim()
    if (!id) {
      return jsonWithCors(req, { success: false, error: "Missing customer id" }, { status: 400 })
    }
    await deleteCustomerRecord(id)
    return jsonWithCors(req, { success: true })
  } catch (err: unknown) {
    console.error("[api/admin/customers DELETE] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to delete customer" },
      { status: 500 }
    )
  }
}
