import { NextRequest, NextResponse } from "next/server"
import { isAuthorizedTelephonyWebhook, parseFormWebhookParams } from "@/lib/twilio"
import {
  loadVoiceSession,
  removeVoiceSession,
  sendCallTranscriptEmail,
} from "@/lib/voice-bot"

/**
 * Go RoBo Twilio Status Callback
 * POST /api/voice/status-callback
 *
 * Twilio posts real-time call status updates here.
 * On terminal call statuses (completed / no-answer / failed / busy / canceled)
 * the full conversation transcript is dispatched via the shared voice-bot mailer.
 */

const TERMINAL_STATUSES = new Set([
  "completed",
  "no-answer",
  "failed",
  "busy",
  "canceled",
])

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || ""
    const isFormPayload =
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")

    const formParams = isFormPayload ? await parseFormWebhookParams(req) : {}
    if (!(await isAuthorizedTelephonyWebhook(req, formParams))) {
      return new NextResponse("Unauthorized", { status: 401 })
    }

    const body: Record<string, unknown> = isFormPayload
      ? formParams
      : await req.json().catch(() => ({}))

    const callSid = String(body?.CallSid || body?.callSid || "").trim()
    const callStatus = String(body?.CallStatus || body?.callStatus || "").trim()
    const direction = String(body?.Direction || body?.direction || "unknown").trim()
    const duration = String(body?.CallDuration || body?.callDuration || "0").trim()

    if (!callSid || callSid.length > 120) {
      return new NextResponse("Missing or invalid CallSid", { status: 400 })
    }

    // Log metadata only — avoid dumping raw phone numbers or conversation turns
    console.log(
      `[status-callback] CallSid=${callSid} Status=${callStatus || "unknown"} Direction=${direction} Duration=${duration}s`
    )

    if (TERMINAL_STATUSES.has(callStatus.toLowerCase())) {
      const session = await loadVoiceSession(callSid)

      if (session) {
        if (session.turns.length > 0) {
          const sent = await sendCallTranscriptEmail(session)
          if (!sent) {
            console.warn(
              `[status-callback] Transcript delivery failed for CallSid=${callSid}; keeping session for retry`
            )
            return new NextResponse("Transcript delivery failed", { status: 500 })
          }
        }

        await removeVoiceSession(callSid)
      }
    }

    return new NextResponse("OK", { status: 200 })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error"
    console.error("[status-callback] Error processing status update:", message)
    return new NextResponse("Error", { status: 500 })
  }
}
