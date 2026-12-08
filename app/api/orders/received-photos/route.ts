import { NextRequest } from "next/server"
import { findOrderByTracking } from "@/lib/orders-db"
import { resolveOrderItemName, type Order } from "@/lib/orders-local"
import {
  deleteReceivedPhoto,
  getAllReceivedPhotos,
  getReceivedPhotosByOrder,
  saveReceivedPhotos,
} from "@/lib/received-photos-db"
import { dispatchReceivedPhotosAlert, enrichOrderItemsWithFullNames } from "@/lib/notifications"
import {
  getAuthenticatedSession,
  isAuthorizedAdminRequest,
  type AuthenticatedSession,
} from "@/lib/auth-server"
import { maskCustomerName, maskPhone } from "@/lib/security"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { escapeHtml, receivedPhotoSubmissionSchema, formatZodError } from "@/lib/validation"
import { scheduleAfterResponse } from "@/lib/background-task"
import { sendInquiryEmail } from "@/lib/email"

export const dynamic = "force-dynamic"

function isOrderOwnerSession(session: AuthenticatedSession, order: Order): boolean {
  if (!session.authenticated || !session.userId) return false
  if (session.role === "admin") return true
  if (order.user_id && order.user_id === session.userId) return true
  const sessionDigits = (session.phone || "").replace(/\D/g, "").slice(-10)
  const orderDigits = (order.phone || "").replace(/\D/g, "").slice(-10)
  if (sessionDigits.length === 10 && sessionDigits === orderDigits) return true
  if (
    session.email &&
    order.customer_email &&
    session.email.trim().toLowerCase() === order.customer_email.trim().toLowerCase()
  ) {
    return true
  }
  return false
}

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
    const { searchParams } = new URL(req.url)
    const showAll = searchParams.get("all") === "1"

    if (showAll) {
      if (!(await isAuthorizedAdminRequest(req))) {
        return jsonWithCors(req, { success: false, error: "Unauthorized" }, { status: 401 })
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

    // Require exact tracking code or order ID (never resolve via phone enumeration)
    const order = await findOrderByTracking(code, { allowPhone: false })
    if (!order) {
      return jsonWithCors(req, { success: false, error: "Order not found" }, { status: 404 })
    }

    const [isAdmin, session, enrichedItems] = await Promise.all([
      isAuthorizedAdminRequest(req),
      getAuthenticatedSession(req),
      enrichOrderItemsWithFullNames(order.items || []),
    ])
    const canViewPhotos = isAdmin || isOrderOwnerSession(session, order)

    const rawPhotos = canViewPhotos
      ? await getReceivedPhotosByOrder(order.id, order.tracking_number)
      : []
    const photos = isAdmin
      ? rawPhotos
      : rawPhotos.map((p) => ({ ...p, customer_name: maskCustomerName(p.customer_name) }))

    const isDelivered = order.status === "delivered"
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
        requires_auth: !canViewPhotos,
        can_upload_directly: canViewPhotos && isDelivered,
        requires_phone_last4: canViewPhotos && !isDelivered,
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
    const order = await findOrderByTracking(data.codeOrOrderId, { allowPhone: false })
    if (!order) {
      return jsonWithCors(req, { success: false, error: "Order not found" }, { status: 404 })
    }

    const [isAdmin, session] = await Promise.all([
      isAuthorizedAdminRequest(req),
      getAuthenticatedSession(req),
    ])
    const isOwner = isOrderOwnerSession(session, order)

    if (!isAdmin && !isOwner) {
      return jsonWithCors(
        req,
        {
          success: false,
          error: "Please sign in with the email or mobile number used on this order to upload delivery photos.",
        },
        { status: session.authenticated ? 403 : 401 }
      )
    }

    if (order.status !== "delivered" && !isAdmin && !isOwner) {
      return jsonWithCors(
        req,
        { success: false, error: "Unauthorized order upload" },
        { status: 403 }
      )
    }

    const saved = await saveReceivedPhotos({
      orderId: order.id,
      trackingNumber: order.tracking_number,
      customerName: order.customer_name,
      customerNote: data.customerNote || null,
      photos: data.photos.map((p) => ({
        itemId: p.itemId,
        itemName: p.itemName,
        imageDataUrl: p.imageDataUrl,
        caption: p.caption || null,
      })),
    })

    const trackingLabel = order.tracking_number || order.id.slice(0, 8).toUpperCase()
    const summaryList = saved.map((s) => `• ${escapeHtml(s.item_name)}`).join("\n")

    scheduleAfterResponse("received-photos-notify", async () => {
      await Promise.allSettled([
        dispatchReceivedPhotosAlert({
          orderId: order.id,
          trackingNumber: order.tracking_number,
          customerName: order.customer_name,
          phone: order.phone,
          itemNames: saved.map((s) => s.item_name),
          photoCount: saved.length,
          customerNote: data.customerNote || null,
        }),
        sendInquiryEmail({
          customerName: order.customer_name,
          customerEmail: order.customer_email || "goroboservices@gmail.com",
          customerPhone: order.phone,
          subject: `📸 Received Component Photos Uploaded (#${trackingLabel})`,
          message: `Customer ${escapeHtml(order.customer_name)} uploaded ${saved.length} photo(s) of received components for Order #${escapeHtml(trackingLabel)}:\n${summaryList}${
            data.customerNote ? `\n\nCustomer Note: ${escapeHtml(data.customerNote)}` : ""
          }`,
          source: "Received Components Photo Proof",
        }),
      ])
    })

    const rawPhotos = await getReceivedPhotosByOrder(order.id, order.tracking_number)
    const allPhotos = isAdmin
      ? rawPhotos
      : rawPhotos.map((p) => ({ ...p, customer_name: maskCustomerName(p.customer_name) }))
    return jsonWithCors(
      req,
      {
        success: true,
        uploadedCount: saved.length,
        photos: allPhotos,
      },
      { status: 201 }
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
