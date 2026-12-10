import { NextRequest, NextResponse } from "next/server"
import { isAuthorizedTelephonyWebhook, parseFormWebhookParams } from "@/lib/twilio"
import { escapeHtml } from "@/lib/validation"

/**
 * Go RoBo TwiML Bridge Webhook
 * POST /api/voice/twiml-bridge
 *
 * Called by Twilio automatically once the customer answers the outbound call.
 * Returns TwiML XML that instructs Twilio to:
 *  1. Play a greeting to the customer.
 *  2. Dial and bridge the call to the admin's real number.
 *  3. Mask the caller-ID using the virtual Twilio number on BOTH legs.
 *
 * SECURITY: The admin phone number is strictly server-side only.
 *   It is injected from process.env.ADMIN_PHONE_NUMBER — never sent to browser.
 */

function getAdminPhone(): string {
  return (
    process.env.ADMIN_PHONE_NUMBER ||
    process.env.SUPPORT_AGENT_PHONE ||
    ""
  )
}

function getVirtualNumber(): string {
  return (
    process.env.TWILIO_PHONE_NUMBER ||
    process.env.TELEPHONY_VIRTUAL_NUMBER ||
    ""
  )
}

export async function POST(req: NextRequest) {
  const formParams =
    req.method === "POST" ? await parseFormWebhookParams(req) : {}
  if (!(await isAuthorizedTelephonyWebhook(req, formParams))) {
    return new NextResponse("Unauthorized", { status: 401 })
  }

  const adminPhone = getAdminPhone()
  const virtualNumber = getVirtualNumber()

  if (!adminPhone) {
    console.error(
      "[twiml-bridge] ADMIN_PHONE_NUMBER not configured. Cannot bridge call."
    )
    // Return TwiML that says the service is unavailable
    const errorTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Aditi" language="en-IN">
    We are sorry, our support team is temporarily unavailable. Please try again shortly or send us an email.
  </Say>
  <Hangup/>
</Response>`
    return new NextResponse(errorTwiml, {
      status: 200,
      headers: { "Content-Type": "application/xml" },
    })
  }

  // TwiML: greet customer → bridge to admin with masked caller-ID
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice" language="en-IN">
    Welcome to Go RoBo technical support. Please hold while we connect you to an available engineer.
  </Say>
  <Pause length="1"/>
  <Dial callerId="${escapeHtml(virtualNumber)}" timeout="30">
    <Number>${escapeHtml(adminPhone)}</Number>
  </Dial>
  <Say voice="alice" language="en-IN">
    Our engineer is currently unavailable. Please leave your details via the Go RoBo website. Thank you.
  </Say>
</Response>`

  return new NextResponse(twiml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  })
}

/**
 * GET fallback — some Twilio configurations may use GET for webhooks
 */
export async function GET(req: NextRequest) {
  return POST(req)
}
