import { NextRequest } from "next/server"
import {
  loadVoiceSession,
  removeVoiceSession,
  sendCallTranscriptEmail,
} from "@/lib/voice-bot"
import { isAuthorizedAdminRequest } from "@/lib/auth-server"
import { isAuthorizedTelephonyWebhook, parseFormWebhookParams } from "@/lib/twilio"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"

const TERMINAL_STATUSES = new Set([
  "completed",
  "no-answer",
  "failed",
  "busy",
  "canceled",
])

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

/**
 * POST /api/voice/transcript
 * Processes terminal call completion webhooks and dispatches transcript email internally.
 */
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "voice-transcript-post",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const contentType = req.headers.get("content-type") || ""
    const isFormPayload =
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")

    const formParams = isFormPayload ? await parseFormWebhookParams(req) : {}
    if (!(await isAuthorizedTelephonyWebhook(req, formParams))) {
      return jsonWithCors(
        req,
        { error: "Unauthorized: Invalid webhook signature or operator token" },
        { status: 401 }
      )
    }

    const body: Record<string, unknown> = isFormPayload
      ? formParams
      : await req.json().catch(() => ({}))

    const callSid = String(body.CallSid || body.callSid || "").trim()
    const callStatus = String(body.CallStatus || body.callStatus || "").trim()

    if (!callSid || callSid.length > 120) {
      return jsonWithCors(req, { error: "Missing or invalid CallSid" }, { status: 400 })
    }

    if (!TERMINAL_STATUSES.has(callStatus.toLowerCase())) {
      return jsonWithCors(
        req,
        { error: "Call has not reached a terminal status" },
        { status: 400 }
      )
    }

    const session = await loadVoiceSession(callSid)
    if (!session) {
      return jsonWithCors(req, { ok: true, message: "Session already processed or expired" })
    }

    if (session.turns.length === 0) {
      await removeVoiceSession(callSid)
      return jsonWithCors(req, { ok: true, message: "No conversation turns to email" })
    }

    const sent = await sendCallTranscriptEmail(session)
    if (!sent) {
      return jsonWithCors(
        req,
        { error: "Failed to dispatch transcript email" },
        { status: 502 }
      )
    }

    await removeVoiceSession(callSid)

    return jsonWithCors(req, {
      ok: true,
      message: "Transcript dispatched successfully",
      turns: session.turns.length,
      callSid,
      callStatus,
    })
  } catch (err: unknown) {
    console.error("[voice/transcript] Error dispatching transcript:", err)
    return jsonWithCors(req, { error: "Internal server error" }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "voice-transcript-get",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  // Never expose caller PII or conversation transcripts to unauthenticated callers
  if (!(await isAuthorizedAdminRequest(req))) {
    return jsonWithCors(
      req,
      { error: "Unauthorized: Operator authorization required" },
      { status: 401 }
    )
  }

  const { searchParams } = new URL(req.url)
  const callSid = (searchParams.get("callSid") || "").trim().slice(0, 120)

  if (callSid) {
    const session = await loadVoiceSession(callSid)
    if (!session) {
      return jsonWithCors(req, { status: "not_found" }, { status: 404 })
    }
    return jsonWithCors(req, {
      callSid: session.callSid,
      callerNumber: session.callerNumber,
      startedAt: session.startedAt,
      turnsCount: session.turns.length,
      turns: session.turns,
    })
  }

  return jsonWithCors(req, {
    service: "Go RoBo Voice Bot Transcript Dispatcher",
    status: "active",
  })
}
