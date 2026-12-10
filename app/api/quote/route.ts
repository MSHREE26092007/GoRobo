import { NextRequest } from "next/server"
import { z } from "zod"
import {
  calculateQuotation,
  sendQuotationEmailToGoRobo,
  formatQuotationMarkdown,
} from "@/lib/quotation"
import { getLiveProducts } from "@/lib/products-db"
import { isZohoCrmConfigured, syncLeadToZohoCrm } from "@/lib/zoho-crm"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError } from "@/lib/validation"

const quoteBodySchema = z.object({
  text: z.string().trim().max(4000).optional(),
  message: z.string().trim().max(4000).optional(),
  query: z.string().trim().max(4000).optional(),
  notes: z.string().trim().max(4000).optional(),
  customerName: z.string().trim().max(120).optional(),
  name: z.string().trim().max(120).optional(),
  customerEmail: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  customerPhone: z.string().trim().max(20).optional(),
  phone: z.string().trim().max(20).optional(),
  items: z
    .array(
      z.object({
        qty: z.coerce.number().int().min(1).max(500).optional(),
        quantity: z.coerce.number().int().min(1).max(500).optional(),
        name: z.string().trim().max(200).optional(),
        title: z.string().trim().max(200).optional(),
        product: z.object({ name: z.string().trim().max(200).optional() }).optional(),
      })
    )
    .max(100)
    .optional(),
})

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "POST, OPTIONS")
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "quote-post",
    maxRequests: 10,
    windowMs: 5 * 60 * 1000,
  })
  if (blocked) return blocked

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = quoteBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const body = parsed.data
    let rawText = (body.text || body.message || body.query || body.notes || "").trim()

    if (!rawText && Array.isArray(body.items) && body.items.length > 0) {
      rawText = body.items
        .map((it) => {
          const qty = it.qty || it.quantity || 1
          const name = it.name || it.product?.name || it.title || "Electronic Component"
          return `${qty}x ${name}`
        })
        .join("\n")
    }

    if (!rawText) {
      return jsonWithCors(
        req,
        { success: false, error: "Please provide a list of electronic components or parts to quote." },
        { status: 400 }
      )
    }

    const customerInfo = {
      name: body.customerName || body.name || "Customer",
      email: body.customerEmail || body.email || "",
      phone: body.customerPhone || body.phone || "",
    }

    const { items: liveCatalog } = await getLiveProducts()
    const quotation = calculateQuotation(rawText, customerInfo, liveCatalog)

    const emailResult = await sendQuotationEmailToGoRobo(quotation)
    quotation.emailSent = emailResult.success
    quotation.emailRecipient = "goroboservices@gmail.com"

    const formattedMarkdown = formatQuotationMarkdown(quotation)

    if (isZohoCrmConfigured() && (customerInfo.email || customerInfo.phone)) {
      await syncLeadToZohoCrm({
        name: customerInfo.name,
        email: customerInfo.email || undefined,
        phone: customerInfo.phone || undefined,
        source: "Component Quotation",
        subject: `BOM Quotation ${quotation.id} (${quotation.items.length} items)`,
        message: rawText,
        estimatedAmount: quotation.grandTotal,
      }).catch(() => {})
    }

    return jsonWithCors(req, {
      success: true,
      quotation,
      emailStatus: emailResult,
      formattedMarkdown,
      itemCount: quotation.items.length,
      grandTotal: quotation.grandTotal,
      message: `Quotation ${quotation.id} calculated successfully for ₹${quotation.grandTotal.toLocaleString("en-IN")}.`,
    })
  } catch (err: unknown) {
    console.error("[api/quote] Error calculating quotation:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to process component quotation" },
      { status: 500 }
    )
  }
}
