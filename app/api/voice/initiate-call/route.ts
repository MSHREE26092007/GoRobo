import { NextRequest } from "next/server"
import twilio from "twilio"
import { z } from "zod"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { canCallerDialPhone } from "@/lib/twilio"
import { escapeHtml, formatZodError } from "@/lib/validation"

const initiateCallSchema = z.object({
  customerNumber: z
    .string()
    .trim()
    .regex(/^[+]?[\d\s\-().]{7,20}$/, "Valid customer phone number is required"),
  customerName: z.string().trim().max(120).optional(),
})

function getAdminPhone(): string {
  return process.env.ADMIN_PHONE_NUMBER || process.env.SUPPORT_AGENT_PHONE || ""
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "POST, OPTIONS")
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "voice-initiate-call",
    maxRequests: 5,
    windowMs: 15 * 60 * 1000,
  })
  if (blocked) return blocked

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = initiateCallSchema.safeParse(rawBody)
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const { customerNumber, customerName } = parsed.data
    if (!(await canCallerDialPhone(req, customerNumber))) {
      return jsonWithCors(
        req,
        {
          success: false,
          error: "Verify this phone number via OTP or sign in as administrator before initiating an outbound call.",
        },
        { status: 401 }
      )
    }

    const accountSid = process.env.TWILIO_ACCOUNT_SID || process.env.TELEPHONY_ACCOUNT_SID
    const authToken = process.env.TWILIO_AUTH_TOKEN || process.env.TELEPHONY_AUTH_TOKEN
    const twilioNumber = process.env.TWILIO_PHONE_NUMBER || process.env.TELEPHONY_VIRTUAL_NUMBER
    const adminPhone = getAdminPhone()

    if (!accountSid || !authToken || !twilioNumber) {
      return jsonWithCors(
        req,
        {
          success: false,
          error: "Telephony gateway not configured on server.",
        },
        { status: 503 }
      )
    }

    if (!adminPhone) {
      return jsonWithCors(
        req,
        { success: false, error: "Admin phone not configured server-side." },
        { status: 503 }
      )
    }

    const client = twilio(accountSid, authToken)
    const twimlUrl = process.env.TWILIO_TWIML_URL || process.env.TELEPHONY_TWIML_URL

    const inlineTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice" language="en-IN">Welcome to Go RoBo technical support. Please hold while we connect you to an available engineer.</Say>
  <Pause length="1"/>
  <Dial callerId="${escapeHtml(twilioNumber)}" timeout="30">
    <Number>${escapeHtml(adminPhone)}</Number>
  </Dial>
  <Say voice="alice" language="en-IN">Our technical desk is temporarily assisting other makers. Please send your inquiry on our website chat or WhatsApp. Thank you!</Say>
</Response>`

    let cleaned = customerNumber.replace(/[\s\-()]/g, "")
    if (!cleaned.startsWith("+")) {
      cleaned = cleaned.length === 10 ? `+91${cleaned}` : `+${cleaned}`
    }

    const callOptions: Record<string, unknown> = {
      to: cleaned,
      from: twilioNumber,
      timeout: 30,
    }

    if (twimlUrl) {
      callOptions.url = twimlUrl
    } else {
      callOptions.twiml = inlineTwiml
    }

    const call = await client.calls.create(
      callOptions as unknown as Parameters<typeof client.calls.create>[0]
    )

    return jsonWithCors(req, {
      success: true,
      callSid: call.sid,
      status: call.status,
      virtualCallerId: twilioNumber,
      customerName: customerName || "Customer",
      masked: true,
    })
  } catch (err: unknown) {
    const safeMessage = (err instanceof Error ? err.message : String(err)).toLowerCase()
    let userFriendlyError = "Failed to initiate masked call."
    if (safeMessage.includes("trial") || safeMessage.includes("twiml")) {
      userFriendlyError = "Telephony trial account requires verified destination or TwiML Bin URL."
    } else if (safeMessage.includes("unverified") || safeMessage.includes("not verified")) {
      userFriendlyError = "Destination number must be verified for trial telephony accounts."
    }

    return jsonWithCors(
      req,
      { success: false, error: userFriendlyError },
      { status: 500 }
    )
  }
}
