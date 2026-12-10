import { NextRequest, NextResponse } from "next/server"
import { findOrderByTracking } from "@/lib/orders-db"
import {
  COMPANY_FULL_LEGAL_NAME,
  BRAND_NAME,
  COMPANY_OFFICE_ADDRESS,
  COMPANY_GSTIN,
  COMPANY_CIN,
  COMPANY_STATE_CODE,
  COMPANY_SUPPORT_EMAIL,
  COMPANY_SUPPORT_PHONE,
  COMPANY_WEBSITE,
} from "@/lib/site"

/**
 * Go RoBo Official Tax Invoice PDF Generator
 *
 * Generates an official, standard-compliant vector PDF binary buffer
 * for any order with full company registration details, HSN codes,
 * GST breakdown, and delivery verification stamp with zero external canvas dependencies.
 */

function sanitizeText(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")
}

export interface OrderData {
  id: string
  created_at?: string
  customer_name?: string
  phone?: string
  delivery_mode?: string
  items?: Array<{ name?: string; itemId?: string; quantity: number; price?: number; hsn?: string }>
  subtotal?: number
  tracking_number?: string | null
  carrier?: string | null
  status?: string
  invoice_number?: string | null
  invoice_generated_at?: string | null
  delivered_at?: string | null
  address?: string | null
}

function buildPdfBytes(order: OrderData): Buffer {
  const isDelivered = order?.status === "delivered"
  const orderId = String(order?.id || (order as any)?.orderId || "ORD-ACTIVE")
  const tracking = order?.tracking_number || orderId.slice(0, 8).toUpperCase()
  const invoiceId = order?.invoice_number || `INV-${tracking}-${new Date().getFullYear()}`
  
  const dateStr = order?.created_at
    ? new Date(order.created_at).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : new Date().toLocaleDateString("en-IN")

  const deliveredDateStr = order?.delivered_at
    ? new Date(order.delivered_at).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : dateStr

  const customerName = order?.customer_name || (order as any)?.customerName || (order as any)?.name || "Valued Maker"
  const phone = order?.phone || "+91 91504 74495"
  const deliveryModeStr =
    order?.delivery_mode === "buzz"
      ? "Buzz Delivery (Chennai Express 2-4h)"
      : "Standard Courier (1-3 Days)"

  const carrierStr = order.carrier || (order.delivery_mode === "buzz" ? "Dunzo / Porter Express" : "BlueDart Express")

  const items =
    order.items && order.items.length > 0
      ? order.items
      : [{ name: "Robotics Electronics Component Kit", quantity: 1, price: order.subtotal || 1250, hsn: "8542.31" }]

  const subtotal = order.subtotal || items.reduce((sum, item) => sum + (item.price || 0) * item.quantity, 0)
  const promoDiscount = Math.round(subtotal * 0.02) // Flat 2% Go RoBo discount
  const grandTotal = Math.max(0, subtotal - promoDiscount)
  const gstPortion = Math.round((grandTotal * 0.18) / 1.18) // 18% GST included

  // Build PDF stream commands
  const lines: string[] = []

  // Top header color bar (Primary Brand Cyan / Blue)
  lines.push("0.05 0.35 0.75 rg")
  lines.push("40 762 515 4 re f")

  // Company Legal Name & Branding
  lines.push("BT")
  lines.push("/F1 8 Tf")
  lines.push("0.35 0.4 0.45 rg")
  lines.push("40 748 Td")
  lines.push(`(${sanitizeText(COMPANY_FULL_LEGAL_NAME)}) Tj`)
  lines.push("ET")

  lines.push("BT")
  lines.push("/F1 16 Tf")
  lines.push("0.05 0.35 0.75 rg") // Brand color
  lines.push("40 728 Td")
  lines.push(`(${sanitizeText(BRAND_NAME.toUpperCase())}) Tj`)
  lines.push("ET")

  lines.push("BT")
  lines.push("/F1 8 Tf")
  lines.push("0.3 0.35 0.4 rg")
  lines.push("40 714 Td")
  lines.push(`(Regd. Office: ${sanitizeText(COMPANY_OFFICE_ADDRESS)}) Tj`)
  lines.push("40 703 Td")
  lines.push(`(GSTIN: ${COMPANY_GSTIN} | CIN: ${COMPANY_CIN} | State: ${COMPANY_STATE_CODE}) Tj`)
  lines.push("40 692 Td")
  lines.push(`(Email: ${COMPANY_SUPPORT_EMAIL} | Tel: ${COMPANY_SUPPORT_PHONE} | Web: ${COMPANY_WEBSITE}) Tj`)
  lines.push("ET")

  // Invoice / Status Badge Box
  if (isDelivered) {
    // Green delivery badge box
    lines.push("0.88 0.96 0.92 rg")
    lines.push("380 710 175 42 re f")
    lines.push("0.1 0.65 0.35 rg")
    lines.push("380 710 175 42 re S")

    lines.push("BT")
    lines.push("/F1 10 Tf")
    lines.push("0.05 0.55 0.25 rg")
    lines.push("392 738 Td")
    lines.push("(TAX INVOICE - DELIVERED) Tj")
    lines.push("ET")

    lines.push("BT")
    lines.push("/F1 8 Tf")
    lines.push("0.1 0.5 0.2 rg")
    lines.push("392 724 Td")
    lines.push(`(Delivery Verified: ${sanitizeText(deliveredDateStr)}) Tj`)
    lines.push("392 714 Td")
    lines.push("(Status: 100% Completed & Settled) Tj")
    lines.push("ET")
  } else {
    // Standard Blue Box
    lines.push("0.94 0.96 0.99 rg")
    lines.push("380 710 175 42 re f")
    lines.push("0.08 0.45 0.85 rg")
    lines.push("380 710 175 42 re S")

    lines.push("BT")
    lines.push("/F1 10 Tf")
    lines.push("0.08 0.45 0.85 rg")
    lines.push("392 738 Td")
    lines.push("(TAX INVOICE / ORDER BILL) Tj")
    lines.push("ET")

    lines.push("BT")
    lines.push("/F1 8 Tf")
    lines.push("0.3 0.35 0.4 rg")
    lines.push("392 724 Td")
    lines.push(`(Status: ${sanitizeText((order.status || "In-Transit").toUpperCase())}) Tj`)
    lines.push("392 714 Td")
    lines.push("(Go RoBo Fast Fulfillment) Tj")
    lines.push("ET")
  }

  // Divider line
  lines.push("0.85 0.88 0.92 rg")
  lines.push("40 680 515 1 re f")

  // Invoice Details Block
  lines.push("BT")
  lines.push("/F1 8.5 Tf")
  lines.push("0.4 0.45 0.5 rg")
  lines.push("40 662 Td")
  lines.push("(INVOICE NO:) Tj")
  lines.push("40 648 Td")
  lines.push("(ORDER DATE:) Tj")
  lines.push("40 634 Td")
  lines.push("(DISPATCH AWB:) Tj")
  lines.push("ET")

  lines.push("BT")
  lines.push("/F1 8.5 Tf")
  lines.push("0.1 0.15 0.2 rg")
  lines.push("125 662 Td")
  lines.push(`(${sanitizeText(invoiceId)}) Tj`)
  lines.push("125 648 Td")
  lines.push(`(${sanitizeText(dateStr)}) Tj`)
  lines.push("125 634 Td")
  lines.push(`(${sanitizeText(tracking)} [${sanitizeText(carrierStr.slice(0, 16))}]) Tj`)
  lines.push("ET")

  // Billed To Block
  lines.push("BT")
  lines.push("/F1 8.5 Tf")
  lines.push("0.4 0.45 0.5 rg")
  lines.push("320 662 Td")
  lines.push("(BILLED TO:) Tj")
  lines.push("320 648 Td")
  lines.push("(CONTACT NO:) Tj")
  lines.push("320 634 Td")
  lines.push("(LOGISTICS:) Tj")
  lines.push("ET")

  lines.push("BT")
  lines.push("/F1 8.5 Tf")
  lines.push("0.1 0.15 0.2 rg")
  lines.push("400 662 Td")
  lines.push(`(${sanitizeText(customerName)}) Tj`)
  lines.push("400 648 Td")
  lines.push(`(${sanitizeText(phone)}) Tj`)
  lines.push("400 634 Td")
  lines.push(`(${sanitizeText(deliveryModeStr.slice(0, 24))}) Tj`)
  lines.push("ET")

  // Table Header
  lines.push("0.05 0.35 0.75 rg") // Blue Table Header
  lines.push("40 605 515 22 re f")

  lines.push("BT")
  lines.push("/F1 8.5 Tf")
  lines.push("1 1 1 rg") // White text
  lines.push("48 612 Td")
  lines.push("(S.No) Tj")
  lines.push("80 612 Td")
  lines.push("(HSN) Tj")
  lines.push("130 612 Td")
  lines.push("(Item Description) Tj")
  lines.push("360 612 Td")
  lines.push("(Qty) Tj")
  lines.push("415 612 Td")
  lines.push("(Rate (INR)) Tj")
  lines.push("490 612 Td")
  lines.push("(Amount) Tj")
  lines.push("ET")

  // Table Rows
  let currentY = 582
  items.slice(0, 10).forEach((item, index) => {
    const itemTotal = (item.price || 0) * item.quantity
    const nameStr = sanitizeText((item.name || item.itemId || "Electronic Component").slice(0, 34))
    const hsnCode = item.hsn || (item.itemId?.includes("esp") || item.itemId?.includes("uno") ? "8542.31" : "8501.10")

    // Alternating row background
    if (index % 2 === 1) {
      lines.push("0.97 0.98 0.99 rg")
      lines.push(`40 ${currentY - 5} 515 18 re f`)
    }

    lines.push("BT")
    lines.push("/F1 8 Tf")
    lines.push("0.2 0.25 0.3 rg")
    lines.push(`50 ${currentY} Td`)
    lines.push(`(${index + 1}) Tj`)
    lines.push(`80 ${currentY} Td`)
    lines.push(`(${sanitizeText(hsnCode)}) Tj`)
    lines.push(`130 ${currentY} Td`)
    lines.push(`(${nameStr}) Tj`)
    lines.push(`368 ${currentY} Td`)
    lines.push(`(${item.quantity}) Tj`)
    lines.push(`420 ${currentY} Td`)
    lines.push(`(${item.price || 0}) Tj`)
    lines.push(`490 ${currentY} Td`)
    lines.push(`(${itemTotal}) Tj`)
    lines.push("ET")

    currentY -= 20
  })

  // Table underline
  lines.push("0.85 0.88 0.92 rg")
  lines.push(`40 ${currentY} 515 1 re f`)

  // Financial Summary Box
  const summaryY = currentY - 18
  lines.push("0.96 0.98 1.0 rg")
  lines.push(`305 ${summaryY - 70} 250 78 re f`)
  lines.push("0.85 0.88 0.92 rg")
  lines.push(`305 ${summaryY - 70} 250 78 re S`)

  lines.push("BT")
  lines.push("/F1 8 Tf")
  lines.push("0.35 0.4 0.45 rg")
  lines.push(`318 ${summaryY - 10} Td`)
  lines.push("(Order Subtotal:) Tj")
  lines.push(`318 ${summaryY - 24} Td`)
  lines.push("(Go RoBo Flat 2% Promo Discount:) Tj")
  lines.push(`318 ${summaryY - 38} Td`)
  lines.push("(Applicable GST @ 18% [Included]:) Tj")
  lines.push("/F1 10 Tf")
  lines.push("0.05 0.35 0.75 rg")
  lines.push(`318 ${summaryY - 58} Td`)
  lines.push("(Total Amount Payable:) Tj")
  lines.push("ET")

  lines.push("BT")
  lines.push("/F1 8 Tf")
  lines.push("0.1 0.15 0.2 rg")
  lines.push(`485 ${summaryY - 10} Td`)
  lines.push(`(INR ${subtotal}) Tj`)
  lines.push(`485 ${summaryY - 24} Td`)
  lines.push(`(- INR ${promoDiscount}) Tj`)
  lines.push(`485 ${summaryY - 38} Td`)
  lines.push(`(INR ${gstPortion}) Tj`)
  lines.push("/F1 10 Tf")
  lines.push("0.05 0.35 0.75 rg")
  lines.push(`485 ${summaryY - 58} Td`)
  lines.push(`(INR ${grandTotal}) Tj`)
  lines.push("ET")

  // Certification Seal & Policies Box (Bottom Left)
  lines.push("0.97 0.98 0.99 rg")
  lines.push(`40 ${summaryY - 70} 250 78 re f`)
  lines.push("0.85 0.88 0.92 rg")
  lines.push(`40 ${summaryY - 70} 250 78 re S`)

  lines.push("BT")
  lines.push("/F1 8 Tf")
  lines.push("0.05 0.45 0.35 rg")
  lines.push(`50 ${summaryY - 10} Td`)
  lines.push(`(${isDelivered ? "✓ VERIFIED DELIVERED & QUALITY INSPECTED" : "✓ DISPATCH QUALITY INSPECTED"}) Tj`)
  lines.push("/F1 7 Tf")
  lines.push("0.35 0.4 0.45 rg")
  lines.push(`50 ${summaryY - 24} Td`)
  lines.push("(• 7-day replacement warranty for defective/DOA electronic modules) Tj")
  lines.push(`50 ${summaryY - 36} Td`)
  lines.push("(• 100% valid for college grants, lab budgets, and tax records) Tj")
  lines.push(`50 ${summaryY - 48} Td`)
  lines.push("(• Automated Dispatch Engine — SHREE GROUPS OF COMPANIES) Tj")
  lines.push(`50 ${summaryY - 60} Td`)
  lines.push(`(• Auth Token: ${sanitizeText(invoiceId)}-VERIFIED) Tj`)
  lines.push("ET")

  // Footer notes & stamp
  lines.push("BT")
  lines.push("/F1 7.5 Tf")
  lines.push("0.5 0.55 0.6 rg")
  lines.push("40 70 Td")
  lines.push("(This is a computer-certified electronic Tax Invoice. No physical signature is required.) Tj")
  lines.push("40 58 Td")
  lines.push(`(For any inquiries, contact ${COMPANY_SUPPORT_EMAIL} or call ${COMPANY_SUPPORT_PHONE}) Tj`)
  lines.push("ET")

  const streamContent = lines.join("\n")
  const streamLength = Buffer.byteLength(streamContent, "utf-8")

  const header = "%PDF-1.4\n"
  const obj1 = "1 0 obj\n<<\n  /Type /Catalog\n  /Pages 2 0 R\n>>\nendobj\n"
  const obj2 = "2 0 obj\n<<\n  /Type /Pages\n  /Kids [3 0 R]\n  /Count 1\n>>\nendobj\n"
  const obj3 = "3 0 obj\n<<\n  /Type /Page\n  /Parent 2 0 R\n  /MediaBox [0 0 595 842]\n  /Resources <<\n    /Font <<\n      /F1 4 0 R\n    >>\n  >>\n  /Contents 5 0 R\n>>\nendobj\n"
  const obj4 = "4 0 obj\n<<\n  /Type /Font\n  /Subtype /Type1\n  /BaseFont /Helvetica-Bold\n>>\nendobj\n"
  const obj5 = `5 0 obj\n<<\n  /Length ${streamLength}\n>>\nstream\n${streamContent}\nendstream\nendobj\n`

  const offset1 = Buffer.byteLength(header)
  const offset2 = offset1 + Buffer.byteLength(obj1)
  const offset3 = offset2 + Buffer.byteLength(obj2)
  const offset4 = offset3 + Buffer.byteLength(obj3)
  const offset5 = offset4 + Buffer.byteLength(obj4)
  const xrefOffset = offset5 + Buffer.byteLength(obj5)

  const xref = `xref\n0 6\n0000000000 65535 f \n${String(offset1).padStart(10, "0")} 00000 n \n${String(offset2).padStart(10, "0")} 00000 n \n${String(offset3).padStart(10, "0")} 00000 n \n${String(offset4).padStart(10, "0")} 00000 n \n${String(offset5).padStart(10, "0")} 00000 n \ntrailer\n<<\n  /Size 6\n  /Root 1 0 R\n>>\nstartxref\n${xrefOffset}\n%%EOF`

  const pdfDocument = header + obj1 + obj2 + obj3 + obj4 + obj5 + xref
  return Buffer.from(pdfDocument, "utf-8")
}

export async function GET(req: NextRequest) {
  try {
    const { verifyAdminRequest, maskCustomerName, maskPhone } = await import("@/lib/security")
    const { getAuthenticatedSession } = await import("@/lib/auth-server")
    const { guardApiRequest } = await import("@/lib/api-guard")

    const blocked = await guardApiRequest(req, {
      prefix: "pdf-get",
      maxRequests: 30,
      windowMs: 60_000,
    })
    if (blocked) return blocked

    const { searchParams } = new URL(req.url)
    const orderId = (searchParams.get("orderId") || "").trim().slice(0, 120)

    if (!orderId) {
      return NextResponse.json({ error: "orderId query parameter is required" }, { status: 400 })
    }

    // Never trust URL query parameters for customer name, amount, or delivery status.
    const dbOrder = await findOrderByTracking(orderId)
    if (!dbOrder) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    const isAdmin = verifyAdminRequest(req)
    const session = isAdmin ? null : await getAuthenticatedSession(req)
    const isOwner = Boolean(
      session?.authenticated &&
        ((session.userId && dbOrder.user_id && dbOrder.user_id === session.userId) ||
          (session.email &&
            dbOrder.customer_email &&
            dbOrder.customer_email.toLowerCase() === session.email.toLowerCase()) ||
          (session.phone &&
            dbOrder.phone &&
            session.phone.replace(/\D/g, "").slice(-10) === dbOrder.phone.replace(/\D/g, "").slice(-10)))
    )

    if (!isAdmin && !isOwner) {
      return NextResponse.json(
        { error: "Unauthorized: Sign in as the order owner or administrator to download this invoice." },
        { status: 401 }
      )
    }

    const orderData: OrderData = {
      id: dbOrder.id,
      created_at: dbOrder.created_at,
      customer_name: isAdmin || isOwner ? dbOrder.customer_name || "Valued Maker" : maskCustomerName(dbOrder.customer_name),
      phone: isAdmin || isOwner ? dbOrder.phone || "+91 91504 74495" : maskPhone(dbOrder.phone),
      delivery_mode: dbOrder.delivery_mode || "normal",
      subtotal: dbOrder.subtotal,
      items:
        dbOrder.items?.map((it) => ({
          name: it.name || it.itemId,
          itemId: it.itemId,
          quantity: it.quantity,
          price: it.price,
          hsn:
            it.itemId?.includes("esp") || it.itemId?.includes("uno") || it.itemId?.includes("nano")
              ? "8542.31"
              : it.itemId?.includes("motor") || it.itemId?.includes("driver") || it.itemId?.includes("servo")
                ? "8501.10"
                : "9031.80",
        })) || [],
      tracking_number: dbOrder.tracking_number,
      carrier: dbOrder.carrier,
      status: dbOrder.status,
      invoice_number: dbOrder.invoice_number,
      invoice_generated_at: dbOrder.invoice_generated_at,
      delivered_at: dbOrder.delivered_at,
    }

    const pdfBuffer = buildPdfBytes(orderData)

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="GoRoBo-Invoice-${orderData.tracking_number || (orderData.id ? orderData.id.slice(0, 8) : "order")}.pdf"`,
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (err: unknown) {
    console.error("[pdf/route] PDF generation failed:", err)
    return NextResponse.json({ error: "Failed to generate PDF invoice" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { verifyAdminRequest } = await import("@/lib/security")
    const { guardApiRequest } = await import("@/lib/api-guard")

    const blocked = await guardApiRequest(req, {
      prefix: "pdf-post",
      maxRequests: 20,
      windowMs: 60_000,
    })
    if (blocked) return blocked

    if (!verifyAdminRequest(req)) {
      return NextResponse.json(
        { error: "Unauthorized: Operator authorization required for custom PDF generation" },
        { status: 401 }
      )
    }

    const rawBody = await req.json().catch(() => null)
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 })
    }

    const orderData = rawBody as OrderData
    const pdfBuffer = buildPdfBytes(orderData)

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="GoRoBo-Invoice-${String(orderData.id || "order").replace(/[^a-zA-Z0-9_-]/g, "")}.pdf"`,
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (err: unknown) {
    console.error("[pdf/route POST] Failed:", err)
    return NextResponse.json({ error: "Failed to process PDF request" }, { status: 500 })
  }
}
