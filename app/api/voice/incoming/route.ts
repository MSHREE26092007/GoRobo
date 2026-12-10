import { NextRequest, NextResponse } from "next/server"
import { getOrCreateSession, loadVoiceSession, persistVoiceSession } from "@/lib/voice-bot"
import { isAuthorizedTelephonyWebhook, parseFormWebhookParams } from "@/lib/twilio"
import { guardApiRequest } from "@/lib/api-guard"

function resolveSafeWebhookBaseUrl(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL
  if (configured && configured.startsWith("https://")) {
    try {
      return new URL(configured).origin
    } catch {}
  }
  if (process.env.NODE_ENV === "production") {
    return "https://gorobo.vercel.app"
  }
  return new URL(req.url).origin
}

/**
 * POST /api/voice/incoming
 * Twilio webhook — fires when someone calls the Twilio virtual number.
 */
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "voice-incoming",
    maxRequests: 60,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  const formParams = await parseFormWebhookParams(req)
  if (!(await isAuthorizedTelephonyWebhook(req, formParams))) {
    return new NextResponse("Unauthorized", { status: 401 })
  }

  const callSid = String(formParams.CallSid || `sim_${Date.now()}`)
  const callerNumber = String(formParams.From || "Unknown")

  await loadVoiceSession(callSid)
  const session = getOrCreateSession(callSid, callerNumber)
  await persistVoiceSession(session)

  const appUrl = resolveSafeWebhookBaseUrl(req)
  const respondUrl = `${appUrl}/api/voice/respond`

  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Aditi" language="en-IN">
    Welcome to Go RoBo, your robotics and electronics store in Chennai.
    I am Priya, your AI voice assistant.
    I can help you with product information, delivery options, pricing, and order queries.
    Please speak your question after the tone, and press any key when done.
  </Say>
  <Gather input="speech" action="${respondUrl}" method="POST"
          speechTimeout="3" speechModel="phone_call"
          language="en-IN" hints="ESP32, Arduino, sensor, servo, delivery, price, order, invoice, Buzz, motor, battery, warranty">
    <Say voice="Polly.Aditi" language="en-IN">How can I help you today?</Say>
  </Gather>
  <Redirect method="POST">${respondUrl}?timeout=true</Redirect>
</Response>`

  return new NextResponse(twiml, {
    status: 200,
    headers: { "Content-Type": "application/xml" },
  })
}

export async function GET(req: NextRequest) {
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Aditi" language="en-IN">Welcome to Go RoBo AI Voice Support.</Say>
</Response>`
  return new NextResponse(twiml, {
    status: 200,
    headers: { "Content-Type": "application/xml" },
  })
}
