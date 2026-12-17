import { publicCode } from "@/lib/private-delivery"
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
  discount_amount?: number
  delivery_fee?: number
  total?: number
  payment_status?: string | null
  tracking_number?: string | null
  carrier?: string | null
  status?: string
  invoice_number?: string | null
  invoice_generated_at?: string | null
  delivered_at?: string | null
  address?: string | null
}

function drawPdfText(
  lines: string[],
  x: number,
  y: number,
  fontSize: number,
  rgb: string,
  text: string
): void {
  lines.push("BT")
  lines.push(`/F1 ${fontSize} Tf`)
  lines.push(`${rgb} rg`)
  lines.push(`1 0 0 1 ${x} ${y} Tm`)
  lines.push(`(${sanitizeText(text)}) Tj`)
  lines.push("ET")
}

function formatPaymentStatusLabel(paymentStatus?: string | null): string {
  switch (String(paymentStatus || "").toLowerCase()) {
    case "paid":
      return "Payment: Settled / Paid"
    case "refunded":
      return "Payment: Refunded"
    case "failed":
      return "Payment: Failed"
    default:
      return "Payment: Pending / COD"
  }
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
      : order?.delivery_mode === "bolt"
        ? "Bolt Delivery (Priority 1-2h)"
        : "Standard Courier (1-3 Days)"

  const carrierStr = order.carrier || (order.delivery_mode === "buzz" ? "Dunzo / Porter Express" : "BlueDart Express")

  const items =
    order.items && order.items.length > 0
      ? order.items
      : [{ name: "Robotics Electronics Component Kit", quantity: 1, price: order.subtotal || 1250, hsn: "8542.31" }]

  const computedItemsSubtotal = items.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1),
    0
  )
  const subtotal =
    typeof order.subtotal === "number" && order.subtotal >= 0 ? order.subtotal : computedItemsSubtotal
  const discountAmount = Math.max(0, Number(order.discount_amount || 0))
  const deliveryFee = Math.max(0, Number(order.delivery_fee || 0))
  const grandTotal =
    typeof order.total === "number" && order.total >= 0
      ? order.total
      : Math.max(0, subtotal - discountAmount + deliveryFee)
  const gstPortion = Math.round((grandTotal * 0.18) / 1.18)
  const paymentLabel = formatPaymentStatusLabel(order.payment_status)

  const pages: string[][] = []
  let lines: string[] = []

  const drawTableHeader = (yBar: number) => {
    lines.push("0.05 0.35 0.75 rg")
    lines.push(`40 ${yBar} 515 22 re f`)
    const yTxt = yBar + 7
    drawPdfText(lines, 48, yTxt, 8.5, "1 1 1", "S.No")
    drawPdfText(lines, 80, yTxt, 8.5, "1 1 1", "HSN")
    drawPdfText(lines, 130, yTxt, 8.5, "1 1 1", "Item Description")
    drawPdfText(lines, 360, yTxt, 8.5, "1 1 1", "Qty")
    drawPdfText(lines, 415, yTxt, 8.5, "1 1 1", "Rate (INR)")
    drawPdfText(lines, 490, yTxt, 8.5, "1 1 1", "Amount")
  }

  const drawPageFooter = (pageNum: number) => {
    drawPdfText(
      lines,
      40,
      70,
      7.5,
      "0.5 0.55 0.6",
      `This is a computer-certified electronic Tax Invoice (Page ${pageNum}). No physical signature is required.`
    )
    drawPdfText(
      lines,
      40,
      58,
      7.5,
      "0.5 0.55 0.6",
      `For any inquiries, contact ${COMPANY_SUPPORT_EMAIL} or call ${COMPANY_SUPPORT_PHONE}`
    )
  }

  // Page 1 header & metadata
  lines.push("0.05 0.35 0.75 rg")
  lines.push("40 762 515 4 re f")
  drawPdfText(lines, 40, 748, 8, "0.35 0.4 0.45", COMPANY_FULL_LEGAL_NAME)
  drawPdfText(lines, 40, 728, 16, "0.05 0.35 0.75", BRAND_NAME.toUpperCase())
  drawPdfText(lines, 40, 714, 8, "0.3 0.35 0.4", `Regd. Office: ${COMPANY_OFFICE_ADDRESS}`)
  drawPdfText(
    lines,
    40,
    703,
    8,
    "0.3 0.35 0.4",
    `GSTIN: ${COMPANY_GSTIN} | CIN: ${COMPANY_CIN} | State: ${COMPANY_STATE_CODE}`
  )
  drawPdfText(
    lines,
    40,
    692,
    8,
    "0.3 0.35 0.4",
    `Email: ${COMPANY_SUPPORT_EMAIL} | Tel: ${COMPANY_SUPPORT_PHONE} | Web: ${COMPANY_WEBSITE}`
  )

  if (isDelivered) {
    lines.push("0.88 0.96 0.92 rg")
    lines.push("380 710 175 42 re f")
    lines.push("0.1 0.65 0.35 rg")
    lines.push("380 710 175 42 re S")
    drawPdfText(lines, 392, 738, 10, "0.05 0.55 0.25", "TAX INVOICE - DELIVERED")
    drawPdfText(lines, 392, 724, 8, "0.1 0.5 0.2", `Delivery Verified: ${deliveredDateStr}`)
    drawPdfText(lines, 392, 714, 8, "0.1 0.5 0.2", paymentLabel)
  } else {
    lines.push("0.94 0.96 0.99 rg")
    lines.push("380 710 175 42 re f")
    lines.push("0.08 0.45 0.85 rg")
    lines.push("380 710 175 42 re S")
    drawPdfText(lines, 392, 738, 10, "0.08 0.45 0.85", "TAX INVOICE / ORDER BILL")
    drawPdfText(
      lines,
      392,
      724,
      8,
      "0.3 0.35 0.4",
      `Status: ${(order.status || "In-Transit").toUpperCase()}`
    )
    drawPdfText(lines, 392, 714, 8, "0.3 0.35 0.4", paymentLabel)
  }

  lines.push("0.85 0.88 0.92 rg")
  lines.push("40 680 515 1 re f")

  drawPdfText(lines, 40, 662, 8.5, "0.4 0.45 0.5", "INVOICE NO:")
  drawPdfText(lines, 40, 648, 8.5, "0.4 0.45 0.5", "ORDER DATE:")
  drawPdfText(lines, 40, 634, 8.5, "0.4 0.45 0.5", "DISPATCH AWB:")

  drawPdfText(lines, 125, 662, 8.5, "0.1 0.15 0.2", invoiceId)
  drawPdfText(lines, 125, 648, 8.5, "0.1 0.15 0.2", dateStr)
  drawPdfText(lines, 125, 634, 8.5, "0.1 0.15 0.2", `${tracking} [${carrierStr.slice(0, 16)}]`)

  drawPdfText(lines, 320, 662, 8.5, "0.4 0.45 0.5", "BILLED TO:")
  drawPdfText(lines, 320, 648, 8.5, "0.4 0.45 0.5", "CONTACT NO:")
  drawPdfText(lines, 320, 634, 8.5, "0.4 0.45 0.5", "LOGISTICS:")

  drawPdfText(lines, 400, 662, 8.5, "0.1 0.15 0.2", customerName)
  drawPdfText(lines, 400, 648, 8.5, "0.1 0.15 0.2", phone)
  drawPdfText(lines, 400, 634, 8.5, "0.1 0.15 0.2", deliveryModeStr.slice(0, 24))

  drawTableHeader(605)
  let currentY = 582

  const startContinuationPage = () => {
    drawPageFooter(pages.length + 1)
    pages.push(lines)
    lines = []
    lines.push("0.05 0.35 0.75 rg")
    lines.push("40 780 515 3 re f")
    drawPdfText(
      lines,
      40,
      764,
      10,
      "0.05 0.35 0.75",
      `${BRAND_NAME.toUpperCase()} — TAX INVOICE ${invoiceId} (Continued)`
    )
    drawTableHeader(730)
    currentY = 708
  }

  items.forEach((item, index) => {
    if (currentY < 120) {
      startContinuationPage()
    }

    const qty = Number(item.quantity) || 1
    const unitRate = Number(item.price) || 0
    const itemTotal = unitRate * qty
    const nameStr = (item.name || item.itemId || "Electronic Component").slice(0, 34)
    const hsnCode =
      item.hsn || (item.itemId?.includes("esp") || item.itemId?.includes("uno") ? "8542.31" : "8501.10")

    if (index % 2 === 1) {
      lines.push("0.97 0.98 0.99 rg")
      lines.push(`40 ${currentY - 5} 515 18 re f`)
    }

    drawPdfText(lines, 50, currentY, 8, "0.2 0.25 0.3", String(index + 1))
    drawPdfText(lines, 80, currentY, 8, "0.2 0.25 0.3", hsnCode)
    drawPdfText(lines, 130, currentY, 8, "0.2 0.25 0.3", nameStr)
    drawPdfText(lines, 368, currentY, 8, "0.2 0.25 0.3", String(qty))
    drawPdfText(lines, 420, currentY, 8, "0.2 0.25 0.3", String(unitRate))
    drawPdfText(lines, 490, currentY, 8, "0.2 0.25 0.3", String(itemTotal))

    currentY -= 20
  })

  if (currentY < 185) {
    startContinuationPage()
  }

  lines.push("0.85 0.88 0.92 rg")
  lines.push(`40 ${currentY} 515 1 re f`)

  // Financial Summary Box
  const summaryY = currentY - 18
  lines.push("0.96 0.98 1.0 rg")
  lines.push(`305 ${summaryY - 78} 250 86 re f`)
  lines.push("0.85 0.88 0.92 rg")
  lines.push(`305 ${summaryY - 78} 250 86 re S`)

  drawPdfText(lines, 318, summaryY - 10, 8, "0.35 0.4 0.45", "Order Subtotal:")
  drawPdfText(lines, 485, summaryY - 10, 8, "0.1 0.15 0.2", `INR ${subtotal}`)

  if (discountAmount > 0) {
    drawPdfText(lines, 318, summaryY - 24, 8, "0.35 0.4 0.45", "Discount Applied:")
    drawPdfText(lines, 485, summaryY - 24, 8, "0.1 0.15 0.2", `- INR ${discountAmount}`)
  } else {
    drawPdfText(lines, 318, summaryY - 24, 8, "0.35 0.4 0.45", "Shipping & Handling:")
    drawPdfText(
      lines,
      485,
      summaryY - 24,
      8,
      "0.1 0.15 0.2",
      deliveryFee > 0 ? `INR ${deliveryFee}` : "FREE"
    )
  }

  drawPdfText(lines, 318, summaryY - 38, 8, "0.35 0.4 0.45", "Applicable GST @ 18% [Included]:")
  drawPdfText(lines, 485, summaryY - 38, 8, "0.1 0.15 0.2", `INR ${gstPortion}`)

  drawPdfText(lines, 318, summaryY - 58, 10, "0.05 0.35 0.75", "Total Amount Payable:")
  drawPdfText(lines, 485, summaryY - 58, 10, "0.05 0.35 0.75", `INR ${grandTotal}`)

  // Certification Seal & Policies Box (Bottom Left)
  lines.push("0.97 0.98 0.99 rg")
  lines.push(`40 ${summaryY - 78} 250 86 re f`)
  lines.push("0.85 0.88 0.92 rg")
  lines.push(`40 ${summaryY - 78} 250 86 re S`)

  drawPdfText(
    lines,
    50,
    summaryY - 10,
    8,
    "0.05 0.45 0.35",
    isDelivered ? "VERIFIED DELIVERED & QUALITY INSPECTED" : "DISPATCH QUALITY INSPECTED"
  )
  drawPdfText(
    lines,
    50,
    summaryY - 24,
    7,
    "0.35 0.4 0.45",
    "7-day replacement warranty for defective/DOA modules"
  )
  drawPdfText(
    lines,
    50,
    summaryY - 36,
    7,
    "0.35 0.4 0.45",
    "100% valid for college grants, lab budgets, and GST records"
  )
  drawPdfText(
    lines,
    50,
    summaryY - 48,
    7,
    "0.35 0.4 0.45",
    "Automated Dispatch Engine - SHREE GROUPS OF COMPANIES"
  )
  drawPdfText(lines, 50, summaryY - 60, 7, "0.35 0.4 0.45", `Auth Token: ${invoiceId}-VERIFIED`)

  drawPageFooter(pages.length + 1)
  pages.push(lines)

  // Assemble valid multi-page PDF binary
  const header = "%PDF-1.4\n"
  const pageCount = pages.length
  const firstPageObjNum = 4
  const kidRefs = pages.map((_, i) => `${firstPageObjNum + i * 2} 0 R`).join(" ")

  const objects: string[] = []
  objects.push("1 0 obj\n<<\n  /Type /Catalog\n  /Pages 2 0 R\n>>\nendobj\n")
  objects.push(`2 0 obj\n<<\n  /Type /Pages\n  /Kids [${kidRefs}]\n  /Count ${pageCount}\n>>\nendobj\n`)
  objects.push("3 0 obj\n<<\n  /Type /Font\n  /Subtype /Type1\n  /BaseFont /Helvetica-Bold\n>>\nendobj\n")

  pages.forEach((pageLines, i) => {
    const content = pageLines.join("\n")
    const contentLen = Buffer.byteLength(content, "utf-8")
    const pageObjNum = firstPageObjNum + i * 2
    const streamObjNum = pageObjNum + 1
    objects.push(
      `${pageObjNum} 0 obj\n<<\n  /Type /Page\n  /Parent 2 0 R\n  /MediaBox [0 0 595 842]\n  /Resources <<\n    /Font <<\n      /F1 3 0 R\n    >>\n  >>\n  /Contents ${streamObjNum} 0 R\n>>\nendobj\n`
    )
    objects.push(
      `${streamObjNum} 0 obj\n<<\n  /Length ${contentLen}\n>>\nstream\n${content}\nendstream\nendobj\n`
    )
  })

  const offsets: number[] = []
  let cursor = Buffer.byteLength(header, "utf-8")
  for (const obj of objects) {
    offsets.push(cursor)
    cursor += Buffer.byteLength(obj, "utf-8")
  }

  const totalObjects = objects.length + 1
  const xrefEntries = offsets
    .map((off) => `${String(off).padStart(10, "0")} 00000 n `)
    .join("\n")
  const xref = `xref\n0 ${totalObjects}\n0000000000 65535 f \n${xrefEntries}\ntrailer\n<<\n  /Size ${totalObjects}\n  /Root 1 0 R\n>>\nstartxref\n${cursor}\n%%EOF`

  const pdfDocument = header + objects.join("") + xref
  return Buffer.from(pdfDocument, "utf-8")
}

export async function GET(req: NextRequest) {
  try {
    const { maskCustomerName, maskPhone } = await import("@/lib/security")
    const {
      getAuthenticatedSession,
      isAuthorizedAdminRequest,
      isOrderOwnedBySession,
    } = await import("@/lib/auth-server")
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
    const dbOrder = await findOrderByTracking(orderId, {
      allowPhone: false,
      allowPrefix: false,
    })
    if (!dbOrder) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    const isAdmin = await isAuthorizedAdminRequest(req)
    const session = isAdmin ? null : await getAuthenticatedSession(req)
    const isOwner = Boolean(session && isOrderOwnedBySession(session, dbOrder))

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
      total: dbOrder.subtotal,
      payment_status: dbOrder.payment_status ?? null,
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
      tracking_number: publicCode(dbOrder),
      carrier: "Go RoBo",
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
    const { isAuthorizedAdminRequest } = await import("@/lib/auth-server")
    const { guardApiRequest } = await import("@/lib/api-guard")

    const blocked = await guardApiRequest(req, {
      prefix: "pdf-post",
      maxRequests: 20,
      windowMs: 60_000,
    })
    if (blocked) return blocked

    if (!(await isAuthorizedAdminRequest(req))) {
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
