import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import {
  canCallerDialPhone,
  initiateMaskedCall,
  isAuthorizedTelephonyWebhook,
  generateTwilioVoiceToken,
  generateSupportTwiML,
} from "@/lib/twilio"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError } from "@/lib/validation"
import { isZohoCrmConfigured, syncLeadToZohoCrm } from "@/lib/zoho-crm"

const callPostSchema = z.object({
  clientIdentity: z.string().trim().max(80).optional(),
  topic: z.string().trim().max(200).optional(),
  customerName: z.string().trim().max(120).optional(),
  customerPhone: z.string().trim().regex(/^[+]?[\d\s\-().]{7,20}$/).optional().or(z.literal("")),
  callbackNumber: z.string().trim().regex(/^[+]?[\d\s\-().]{7,20}$/).optional().or(z.literal("")),
})

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "call-post",
    maxRequests: 5,
    windowMs: 15 * 60 * 1000,
  })
  if (blocked) return blocked

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = callPostSchema.safeParse(rawBody || {})
    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const { clientIdentity, topic, customerName, customerPhone, callbackNumber } = parsed.data
    const phone = (customerPhone || callbackNumber || "").trim()

    if (phone && !(await canCallerDialPhone(req, phone))) {
      return jsonWithCors(
        req,
        {
          success: false,
          error: "Verify your phone number via OTP to request an automated callback.",
        },
        { status: 401 }
      )
    }

    const session = await initiateMaskedCall({
      clientIdentity: clientIdentity || `web_user_${Date.now()}`,
      topic: topic || "Hardware & Component Technical Support",
      customerName: customerName || "Web Customer",
      customerPhone: phone,
      callbackNumber: phone,
    })

    let twilioToken: string | null = null
    if (clientIdentity && session.mode === "webrtc") {
      twilioToken = await generateTwilioVoiceToken(clientIdentity)
    }

    if (isZohoCrmConfigured() && phone) {
      await syncLeadToZohoCrm({
        name: customerName || "Web Customer",
        phone,
        source: "Voice Support Call",
        subject: topic || "Hardware & Component Technical Support",
        message: `Call ID: ${session.callId} (${session.mode})`,
      }).catch(() => {})
    }

    return jsonWithCors(req, {
      success: true,
      callId: session.callId,
      sessionToken: session.sessionToken,
      twilioToken,
      status: session.status,
      mode: session.mode,
      agentAlias: session.agentAlias,
      virtualCallerId: session.virtualCallerId,
      estimatedWaitSeconds: session.estimatedWaitSeconds,
      gatewayConfigured: session.gatewayConfigured,
      gatewayNotice: session.gatewayNotice,
      iceServers: session.iceServers || [{ urls: "stun:stun.l.google.com:19302" }],
      security: {
        masked: true,
        destinationExposed: false,
        protocol:
          session.mode === "bridge"
            ? "Dual-Bridged Telephony Gateway"
            : "Twilio Voice WebRTC / Encrypted Audio Bridge",
        callerId: session.virtualCallerId,
      },
    })
  } catch (err: unknown) {
    console.error("[call/route] Failed to initiate call:", err)
    return jsonWithCors(
      req,
      { error: "Failed to initiate support call" },
      { status: 500 }
    )
  }
}

export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "call-twiml",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  if (!(await isAuthorizedTelephonyWebhook(req))) {
    return new NextResponse("Unauthorized", { status: 401 })
  }

  const twiml = generateSupportTwiML()
  return new NextResponse(twiml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
