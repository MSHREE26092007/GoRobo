import { queryNeon } from "@/lib/postgres-db"
import { NextRequest } from "next/server"
import { findOrderByTracking } from "@/lib/orders-db"
import { resolveOrderItemName } from "@/lib/orders-local"
import {
  deleteReceivedPhoto,
  getAllReceivedPhotos,
  getReceivedPhotosByOrder,
  saveReceivedPhotosWithStats,
} from "@/lib/received-photos-db"
import { dispatchReceivedPhotosAlert, enrichOrderItemsWithFullNames } from "@/lib/notifications"
import {
  getAuthenticatedSession,
  isAuthorizedAdminRequest,
  isOrderOwnedBySession,
} from "@/lib/auth-server"
import { maskCustomerName, maskPhone } from "@/lib/security"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { escapeHtml, receivedPhotoSubmissionSchema, formatZodError } from "@/lib/validation"
import { scheduleAfterResponse } from "@/lib/background-task"
import { sendInquiryEmail } from "@/lib/email"

export const dynamic = "force-dynamic"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, DELETE, OPTIONS")
}

/** GET /api/orders/received-photos?code=... or (?all=1 for Admin) */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "received-photos-get",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const session = await getAuthenticatedSession(req)
    if (!session.authenticated || !session.userId) {
      return jsonWithCors(req, { success: false, error: "Please sign in to view delivery photos." }, { status: 401 })
    }
    const isAdmin = session.role === "admin"
    const { searchParams } = new URL(req.url)
    const showAll = searchParams.get("all") === "1"

    if (showAll) {
      if (!isAdmin) {
        return jsonWithCors(req, { success: false, error: "Unauthorized" }, { status: 403 })
      }
      const photos = await getAllReceivedPhotos(80)
      return jsonWithCors(req, { success: true, count: photos.length, photos })
    }

    const code = (searchParams.get("code") || searchParams.get("orderId") || "").trim().slice(0, 120)
    if (!code) {
      return jsonWithCors(
        req,
        { success: false, error: "Order tracking code or order ID is required" },
        { status: 400 }
      )
    }

    // Require exact tracking code or order ID (never resolve via phone enumeration or ID prefix)
    const order = await findOrderByTracking(code, { allowPhone: false, allowPrefix: false })
    if (!order) {
      return jsonWithCors(req, { success: false, error: "Order not found" }, { status: 404 })
    }

    if (!isOrderOwnedBySession(session, order)) {
      return jsonWithCors(req, { success: false, error: "Order not found" }, { status: 404 })
    }
    const [enrichedItems, rawPhotos] = await Promise.all([
      enrichOrderItemsWithFullNames(order.items || []),
      getReceivedPhotosByOrder(order.id, order.tracking_number),
    ])
    const photos = isAdmin
      ? rawPhotos
      : rawPhotos.map((p) => ({ ...p, customer_name: maskCustomerName(p.customer_name) }))

    const [proof] = order.status === "delivered"
      ? await queryNeon("SELECT verified_at, attempts FROM public.parcel_receipts WHERE order_id::text = $1", [order.id])
      : []
    return jsonWithCors(req, {
      success: true,
      order: {
        id: order.id,
        tracking_number: order.tracking_number,
        customer_name: maskCustomerName(order.customer_name),
        phone_masked: maskPhone(order.phone),
        delivery_mode: order.delivery_mode,
        status: order.status,
        subtotal: order.subtotal,
        created_at: order.created_at,
        items: enrichedItems.map((it) => ({
          itemId: it.itemId,
          name: resolveOrderItemName(it),
          quantity: it.quantity,
          price: it.price || 0,
        })),
        requires_auth: false,
        parcel_verified: Boolean(proof?.verified_at),
        code_issued: Boolean(proof),
        code_locked: Number(proof?.attempts) >= 5,
      },
      photos,
    })
  } catch (err: unknown) {
    console.error("[api/orders/received-photos GET] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to load order photo proof details" },
      { status: 500 }
    )
  }
}

/** POST /api/orders/received-photos — saves photos uploaded by customer after receiving components. */
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "received-photos-post",
    maxRequests: 15,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const session = await getAuthenticatedSession(req)
    if (!session.authenticated || !session.userId) {
      return jsonWithCors(req, { success: false, error: "Please sign in to upload delivery photos." }, { status: 401 })
    }
    const rawBody = await req.json().catch(() => null)
    const parsed = receivedPhotoSubmissionSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const data = parsed.data
    const order = await findOrderByTracking(data.codeOrOrderId, {
      allowPhone: false,
      allowPrefix: false,
    })
    if (!order) {
      return jsonWithCors(req, { success: false, error: "Order not found" }, { status: 404 })
    }

    if (!isOrderOwnedBySession(session, order)) {
      return jsonWithCors(req, { success: false, error: "Order not found" }, { status: 404 })
    }

    const [proof] = await queryNeon(
      "SELECT verified_at FROM public.parcel_receipts WHERE order_id::text = $1", [order.id]
    )
    if (order.status !== "delivered" || !proof?.verified_at) {
      return jsonWithCors(req, { success: false, error: "Confirm your parcel with a photo and delivery code first." }, { status: 409 })
    }

    const { records: saved, insertedCount } = await saveReceivedPhotosWithStats({
      orderId: order.id,
      trackingNumber: order.tracking_number,
      customerName: order.customer_name,
      customerNote: data.customerNote || null,
      photos: data.photos.map((p) => ({
        id: p.id,
        itemId: p.itemId,
        itemName: p.itemName,
        imageDataUrl: p.imageDataUrl,
        caption: p.caption || null,
      })),
    })

    const trackingLabel = order.tracking_number || order.id.slice(0, 8).toUpperCase()
    const summaryList = saved.map((s) => `• ${escapeHtml(s.item_name)}`).join("\n")

    if (insertedCount > 0) {
      scheduleAfterResponse("received-photos-notify", async () => {
        await Promise.allSettled([
          dispatchReceivedPhotosAlert({
            orderId: order.id,
            trackingNumber: order.tracking_number,
            customerName: order.customer_name,
            phone: order.phone,
            itemNames: saved.map((s) => s.item_name),
            photoCount: insertedCount,
            customerNote: data.customerNote || null,
          }),
          sendInquiryEmail({
            customerName: order.customer_name,
            customerEmail: order.customer_email || "goroboservices@gmail.com",
            customerPhone: order.phone,
            subject: `📸 Received Component Photos Uploaded (#${trackingLabel})`,
            message: `Customer ${escapeHtml(order.customer_name)} uploaded ${insertedCount} photo(s) of received components for Order #${escapeHtml(trackingLabel)}:\n${summaryList}${
              data.customerNote ? `\n\nCustomer Note: ${escapeHtml(data.customerNote)}` : ""
            }`,
            source: "Received Components Photo Proof",
          }),
        ])
      })
    }

    const maskedSaved = session.role === "admin"
      ? saved
      : saved.map((p) => ({ ...p, customer_name: maskCustomerName(p.customer_name) }))
    return jsonWithCors(
      req,
      {
        success: true,
        uploadedCount: insertedCount,
        deduplicated: insertedCount === 0,
        photos: maskedSaved,
      },
      { status: insertedCount > 0 ? 201 : 200 }
    )
  } catch (err: unknown) {
    console.error("[api/orders/received-photos POST] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to save received component photos" },
      { status: 500 }
    )
  }
}

/** DELETE /api/orders/received-photos?id=... (Admin only) */
export async function DELETE(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "received-photos-delete",
    maxRequests: 20,
    windowMs: 60_000,
  })
  if (blocked) return blocked
  if (!(await isAuthorizedAdminRequest(req))) {
    return jsonWithCors(req, { success: false, error: "Unauthorized" }, { status: 401 })
  }

  try {
    const id = (new URL(req.url).searchParams.get("id") || "").trim()
    if (!id) {
      return jsonWithCors(req, { success: false, error: "Missing photo id" }, { status: 400 })
    }
    await deleteReceivedPhoto(id)
    return jsonWithCors(req, { success: true })
  } catch (err: unknown) {
    console.error("[api/orders/received-photos DELETE] Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to delete photo" },
      { status: 500 }
    )
  }
}
