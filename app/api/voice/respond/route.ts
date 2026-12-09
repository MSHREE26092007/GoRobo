import { NextRequest, NextResponse } from "next/server"
import {
  getOrCreateSession,
  appendTurn,
  generateVoiceReply,
} from "@/lib/voice-bot"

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

  const formData: any = await req.formData().catch(() => ({}))
  const callSid = (formData.get ? formData.get("CallSid") : "") || `sim_${Date.now()}`
  const callerNumber = (formData.get ? formData.get("From") : "") || "Unknown"
  const speechResult = ((formData.get ? formData.get("SpeechResult") : "") || "").trim()
  const confidence = parseFloat((formData.get ? formData.get("Confidence") : "") || "0")

  const session = getOrCreateSession(callSid, callerNumber)

  const host = req.headers.get("x-forwarded-host") || req.headers.get("host")
  const proto = req.headers.get("x-forwarded-proto") || "https"
  const appUrl =
    (host && !host.includes("localhost"))
      ? `${proto}://${host}`
      : (process.env.NEXT_PUBLIC_APP_URL || `http://${host || "localhost:3000"}`)

  const respondUrl = `${appUrl}/api/voice/respond`
  const transcriptUrl = `${appUrl}/api/voice/transcript`

  // ── Handle silence / timeout ───────────────────────────────────────────────
  if (isTimeout || !speechResult) {
    const silenceReply = "I did not catch that. Could you please repeat your question? I am here to help with products, delivery, and orders."
    appendTurn(callSid, "bot", silenceReply)

    return new NextResponse(
      buildGatherTwiml(silenceReply, respondUrl, transcriptUrl),
      { status: 200, headers: { "Content-Type": "application/xml" } }
    )
  }

  // ── Log caller speech ──────────────────────────────────────────────────────
  console.log(`[voice/respond] [${callSid}] Caller said: "${speechResult}" (confidence: ${confidence.toFixed(2)})`)
  appendTurn(callSid, "caller", speechResult)

  // ── Detect end-of-call intent ──────────────────────────────────────────────
  const q = speechResult.toLowerCase()
  if (q.match(/bye|goodbye|thank you|thanks|that.?s all|no thanks|hang up|disconnect|end call/)) {
    const farewell = "Thank you for calling Go RoBo! A summary of our conversation will be sent to our support team. Have a great day and happy building!"
    appendTurn(callSid, "bot", farewell)

    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Aditi" language="en-IN">${escapeXml(farewell)}</Say>
  <Hangup/>
</Response>`

    // Trigger async transcript email (fire and forget)
    triggerTranscriptEmail(callSid, transcriptUrl).catch(console.warn)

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
  console.log(`[voice/respond] [${callSid}] Bot replies: "${botReply}"`)

  return new NextResponse(
    buildGatherTwiml(botReply, respondUrl, transcriptUrl),
    { status: 200, headers: { "Content-Type": "application/xml" } }
  )
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildGatherTwiml(botReply: string, respondUrl: string, transcriptUrl: string): string {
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

async function triggerTranscriptEmail(callSid: string, transcriptUrl: string) {
  try {
    await fetch(transcriptUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ CallSid: callSid, CallStatus: "completed" }).toString(),
    })
  } catch (err) {
    console.warn("[voice/respond] Failed to trigger transcript email:", err)
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}
