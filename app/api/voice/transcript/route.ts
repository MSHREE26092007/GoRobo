import { NextRequest } from "next/server"
import { getSession, deleteSession, sendCallTranscriptEmail } from "@/lib/voice-bot"
import { verifyAdminRequest } from "@/lib/security"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

/**
 * POST /api/voice/transcript
 * Processes call completion webhooks and dispatches transcript email internally.
 */
export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "voice-transcript-post",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    let callSid = ""
    let callStatus = ""

    const contentType = req.headers.get("content-type") || ""
    if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const form = (await req.formData().catch(() => null)) as unknown as {
        get(key: string): unknown
      } | null
      callSid = String(form?.get("CallSid") || "")
      callStatus = String(form?.get("CallStatus") || "")
    } else {
      const json = await req.json().catch(() => ({}))
      callSid = String(json.CallSid || json.callSid || "")
      callStatus = String(json.CallStatus || json.callStatus || "")
    }

    if (!callSid || callSid.length > 120) {
      return jsonWithCors(req, { error: "Missing or invalid CallSid" }, { status: 400 })
    }

    const session = getSession(callSid)
    if (!session) {
      return jsonWithCors(req, { ok: true, message: "Session already processed or expired" })
    }

    if (session.turns.length === 0) {
      deleteSession(callSid)
      return jsonWithCors(req, { ok: true, message: "No conversation turns to email" })
    }

    await sendCallTranscriptEmail(session)
    deleteSession(callSid)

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
  if (!verifyAdminRequest(req)) {
    return jsonWithCors(
      req,
      { error: "Unauthorized: Operator authorization required" },
      { status: 401 }
    )
  }

  const { searchParams } = new URL(req.url)
  const callSid = (searchParams.get("callSid") || "").trim().slice(0, 120)

  if (callSid) {
    const session = getSession(callSid)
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
