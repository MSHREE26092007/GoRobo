import { NextRequest, NextResponse } from "next/server"
import {
  getOrCreateSession,
  appendTurn,
  generateVoiceReply,
  loadVoiceSession,
  persistVoiceSession,
  removeVoiceSession,
  sendCallTranscriptEmail,
} from "@/lib/voice-bot"
import { isAuthorizedTelephonyWebhook, parseFormWebhookParams } from "@/lib/twilio"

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
 * POST /api/voice/respond
 *
 * Twilio speech result webhook.
 * Called after the caller speaks — receives the transcribed speech,
 * generates an AI reply from Go RoBo knowledge base via GPT-4o,
 * and responds with TwiML <Say> + <Gather> for continued conversation.
 *
 * Also handles ?timeout=true for caller silence.
 */
export async function POST(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const isTimeout = searchParams.get("timeout") === "true"

  const formParams = await parseFormWebhookParams(req)
  if (!(await isAuthorizedTelephonyWebhook(req, formParams))) {
    return new NextResponse("Unauthorized", { status: 401 })
  }

  const callSid = String(formParams.CallSid || `sim_${Date.now()}`).slice(0, 120)
  const callerNumber = String(formParams.From || "Unknown").slice(0, 40)
  const speechResult = String(formParams.SpeechResult || "").trim()
  const confidence = parseFloat(String(formParams.Confidence || "0")) || 0

  await loadVoiceSession(callSid)
  const session = getOrCreateSession(callSid, callerNumber)

  const appUrl = resolveSafeWebhookBaseUrl(req)
  const respondUrl = `${appUrl}/api/voice/respond`

  // ── Handle silence / timeout ───────────────────────────────────────────────
  if (isTimeout || !speechResult) {
    const silenceReply = "I did not catch that. Could you please repeat your question? I am here to help with products, delivery, and orders."
    appendTurn(callSid, "bot", silenceReply)
    await persistVoiceSession(session)

    return new NextResponse(
      buildGatherTwiml(silenceReply, respondUrl),
      { status: 200, headers: { "Content-Type": "application/xml" } }
    )
  }

  // ── Log caller speech ──────────────────────────────────────────────────────
  console.log(`[voice/respond] [${callSid}] Turn recorded (confidence: ${confidence.toFixed(2)})`)
  appendTurn(callSid, "caller", speechResult)

  // ── Detect end-of-call intent ──────────────────────────────────────────────
  const q = speechResult.toLowerCase()
  if (q.match(/bye|goodbye|thank you|thanks|that.?s all|no thanks|hang up|disconnect|end call/)) {
    const farewell = "Thank you for calling Go RoBo! A summary of our conversation will be sent to our support team. Have a great day and happy building!"
    appendTurn(callSid, "bot", farewell)
    await persistVoiceSession(session)

    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Aditi" language="en-IN">${escapeXml(farewell)}</Say>
  <Hangup/>
</Response>`

    const sent = await sendCallTranscriptEmail(session).catch(() => false)
    if (sent) {
      await removeVoiceSession(callSid)
    }

    return new NextResponse(twiml, {
      status: 200,
      headers: { "Content-Type": "application/xml" },
    })
  }

  // ── Generate AI reply ──────────────────────────────────────────────────────
  let botReply: string
  try {
    botReply = await generateVoiceReply(speechResult, session.turns)
  } catch (err) {
    console.error("[voice/respond] AI generation failed:", err)
    botReply = "I am sorry, I had trouble processing that. Could you please try asking again?"
  }

  appendTurn(callSid, "bot", botReply)
  await persistVoiceSession(session)

  return new NextResponse(
    buildGatherTwiml(botReply, respondUrl),
    { status: 200, headers: { "Content-Type": "application/xml" } }
  )
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildGatherTwiml(botReply: string, respondUrl: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Aditi" language="en-IN">${escapeXml(botReply)}</Say>
  <Gather input="speech" action="${respondUrl}" method="POST"
          speechTimeout="4" speechModel="phone_call"
          language="en-IN" hints="ESP32, Arduino, sensor, servo, delivery, price, order, invoice, Buzz, motor, warranty, yes, no, bye">
    <Say voice="Polly.Aditi" language="en-IN">Is there anything else I can help you with?</Say>
  </Gather>
  <Say voice="Polly.Aditi" language="en-IN">Thank you for calling Go RoBo. Have a great day!</Say>
  <Hangup/>
</Response>`
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}
