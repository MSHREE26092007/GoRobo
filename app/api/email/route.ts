import { NextRequest } from "next/server"
import { z } from "zod"
import { recordRequest } from "@/lib/support"
import { isZohoCrmConfigured, syncLeadToZohoCrm } from "@/lib/zoho-crm"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError } from "@/lib/validation"

const emailInquirySchema = z.object({
  customerName: z.string().trim().max(100).optional(),
  customerEmail: z.string().trim().email("Valid email address is required").max(254),
  customerPhone: z.string().trim().regex(/^[+]?[\d\s\-().]{7,20}$/, "Invalid phone number").optional().or(z.literal("")),
  subject: z.string().trim().max(150).optional(),
  message: z.string().trim().min(2, "Inquiry message is required").max(4000),
  source: z.string().trim().max(100).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
})

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "POST, OPTIONS")
}

/**
 * Go-RoBo Email Inquiry Endpoint
 * Dispatches inquiries strictly to internal Go-RoBo admin desk (not an arbitrary email relay).
 */
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "email-inquiry",
    maxRequests: 5,
    windowMs: 5 * 60 * 1000,
  })
  if (blocked) return blocked

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = emailInquirySchema.safeParse(rawBody)

    if (!parsed.success) {
      return jsonWithCors(
        req,
        { error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const data = parsed.data
    await recordRequest({kind:"Message",name:data.customerName||"Visitor",phone:data.customerPhone,email:data.customerEmail,message:data.message})

    if (isZohoCrmConfigured()) {
      await syncLeadToZohoCrm({
        name: data.customerName || "Prospective Client",
        email: data.customerEmail,
        phone: data.customerPhone,
        source: data.source || "Go-RoBo AI Chatbot Widget",
        subject: data.subject || "Customer Inquiry from Go-RoBo AI Assistant",
        message: data.message,
      }).catch(() => {})
    }

    return jsonWithCors(req,{success:true,message:"Your inquiry is saved in the support inbox."},{status:201})
  } catch (err: unknown) {
    console.error("[email/route] Error sending notification email:", err)
    return jsonWithCors(
      req,
      { error: "Failed to process email dispatch." },
      { status: 500 }
    )
  }
}
