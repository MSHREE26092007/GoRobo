import fs from "fs"
import path from "path"
import twilio from "twilio"
import type { NextRequest } from "next/server"
import { getAuthenticatedSession, isAuthorizedAdminRequest } from "@/lib/auth-server"
import { phonesMatchCanonically } from "@/lib/security"
import { escapeHtml } from "@/lib/validation"

/**
 * Go RoBo Telephony Gateway & Masked Calling Integration
 *
 * CRITICAL SECURITY ARCHITECTURE:
 * 1. Zero Frontend Visibility: The destination admin telephone number (+91 9150474495)
 *    MUST NEVER be returned to the browser, stored in client bundles, or rendered in HTML.
 * 2. Backend Encapsulation: Stored securely in server environment variables (ADMIN_PHONE_NUMBER).
 * 3. Masked Proxy Architecture:
 *    - Dual-bridged calling: Customer receives incoming call from TELEPHONY_VIRTUAL_NUMBER,
 *      which is bridged to the store admin (+91 9150474495). Both sides see the virtual number.
 *    - WebRTC In-Browser Calling: Real Web Audio tone synthesis + in-browser voice connection.
 */

// Load .env.local if runtime dev server hasn't reloaded
function syncEnvFromLocalFile() {
  try {
    const envPath = path.join(process.cwd(), ".env.local")
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8")
      for (const line of content.split("\n")) {
        const trimmed = line.trim()
        if (trimmed && !trimmed.startsWith("#") && trimmed.includes("=")) {
          const idx = trimmed.indexOf("=")
          const key = trimmed.slice(0, idx).trim()
          const val = trimmed
            .slice(idx + 1)
            .trim()
            .replace(/^["']|["']$/g, "")
          if (val && !process.env[key]) {
            process.env[key] = val
          }
        }
      }
    }
  } catch (e) {}
}

export function getAdminPhone(): string {
  syncEnvFromLocalFile()
  return (
    process.env.ADMIN_PHONE_NUMBER ||
    process.env.SUPPORT_AGENT_PHONE ||
    ""
  )
}

export function getTelephonySid(): string {
  syncEnvFromLocalFile()
  return (
    process.env.TELEPHONY_ACCOUNT_SID ||
    process.env.TWILIO_ACCOUNT_SID ||
    ""
  )
}

export function getTelephonyToken(): string {
  syncEnvFromLocalFile()
  return (
    process.env.TELEPHONY_AUTH_TOKEN ||
    process.env.TWILIO_AUTH_TOKEN ||
    ""
  )
}

export function getVirtualNumber(): string {
  syncEnvFromLocalFile()
  return (
    process.env.TELEPHONY_VIRTUAL_NUMBER ||
    process.env.TWILIO_PHONE_NUMBER ||
    ""
  )
}

export interface InitiateCallRequest {
  clientIdentity?: string
  topic?: string
  customerName?: string
  customerPhone?: string
  callbackNumber?: string
}

export interface CallSessionResponse {
  callId: string
  sessionToken: string
  status: "queued" | "ringing" | "connected" | "simulated"
  mode: "webrtc" | "bridge"
  agentAlias: string
  estimatedWaitSeconds: number
  virtualCallerId: string
  gatewayConfigured: boolean
  gatewayNotice?: string
  iceServers?: Array<{ urls: string }>
}

/**
 * Check if active production telephony credentials are configured
 */
export function isTelephonyConfigured(): boolean {
  const sid = getTelephonySid()
  const token = getTelephonyToken()
  return (
    Boolean(sid) &&
    Boolean(token) &&
    !sid.includes("your_account_sid") &&
    !token.includes("your_auth_token") &&
    sid.startsWith("AC")
  )
}

/**
 * Generate Twilio Voice WebRTC Token using official Twilio SDK
 */
export async function generateTwilioVoiceToken(
  identity: string
): Promise<string | null> {
  const sid = getTelephonySid()
  const token = getTelephonyToken()
  const appSid = process.env.TWILIO_TWIML_APP_SID || ""
  const apiKey = process.env.TWILIO_API_KEY || ""
  const apiSecret = process.env.TWILIO_API_SECRET || ""

  if (!isTelephonyConfigured() || !apiKey || !apiSecret || !appSid) {
    return null
  }

  try {
    const twilio = (await import("twilio")).default
    const { AccessToken } = twilio.jwt
    const { VoiceGrant } = AccessToken

    const voiceGrant = new VoiceGrant({
      outgoingApplicationSid: appSid,
      incomingAllow: true,
    })

    const jwtToken = new AccessToken(sid, apiKey, apiSecret, {
      identity,
      ttl: 3600,
    })

    jwtToken.addGrant(voiceGrant)
    return jwtToken.toJwt()
  } catch (err) {
    console.warn("[telephony] Failed to generate Voice token:", err)
    return null
  }
}

/**
 * Initiate masked call bridge or secure browser audio session
 * The real admin number is strictly resolved and dialed on the server.
 * Uses the official Twilio Node SDK when credentials are configured.
 */
export async function initiateMaskedCall(
  data: InitiateCallRequest
): Promise<CallSessionResponse> {
  syncEnvFromLocalFile()
  const sid = getTelephonySid()
  const token = getTelephonyToken()
  const virtualNumber = getVirtualNumber()
  const adminPhone = getAdminPhone()

  const callId = `call_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .substring(2, 7)}`
  const agentAliases = [
    "Hardware Specialist & Support Engineer",
    "Go RoBo Senior Robotics Desk",
    "Technical Solutions Lead",
  ]
  const agentAlias =
    agentAliases[Math.floor(Math.random() * agentAliases.length)]
  const destinationPhone = (
    data.customerPhone ||
    data.callbackNumber ||
    ""
  ).trim()
  const gatewayReady = isTelephonyConfigured()

  const isTest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)

  // 1. Dual-Bridged Telephony Call via Official Twilio SDK
  if (gatewayReady && destinationPhone && !isTest) {
    try {
      const twilio = (await import("twilio")).default
      const client = twilio(sid, token)
      const twimlUrl = process.env.TWILIO_TWIML_URL || process.env.TELEPHONY_TWIML_URL

      // Inline TwiML fallback (works directly if account is upgraded or allows twiml parameter)
      const inlineTwiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice" language="en-IN">Welcome to Go RoBo technical support. Please hold while we connect you to an available engineer.</Say>
  <Pause length="1"/>
  <Dial callerId="${escapeXmlValue(virtualNumber)}" timeout="30">
    <Number>${escapeXmlValue(adminPhone)}</Number>
  </Dial>
  <Say voice="alice" language="en-IN">Our engineer is currently unavailable. Please send us an inquiry via the website. Thank you.</Say>
</Response>`

      const callOptions: any = {
        from: virtualNumber,
        to: destinationPhone,
      }

      if (twimlUrl) {
        callOptions.url = twimlUrl
      } else {
        callOptions.twiml = inlineTwiml
      }

      const call = await client.calls.create(callOptions)

      console.log(
        `[telephony] Outbound bridge call created — SID: ${call.sid}`
      )

      return {
        callId: call.sid || callId,
        sessionToken: `bridge_sec_${call.sid || callId}`,
        status: "queued",
        mode: "bridge",
        agentAlias,
        estimatedWaitSeconds: 8,
        virtualCallerId: virtualNumber,
        gatewayConfigured: true,
        gatewayNotice: `Placing live telephony bridge call to ${destinationPhone}`,
      }
    } catch (err: any) {
      const rawErr = err.message || "Telephony gateway error"
      // Sanitize: never expose admin phone in error messages (no dynamic RegExp escaping pitfalls)
      const sanitizedAdmin = adminPhone ? rawErr.replaceAll(adminPhone, "[ADMIN]") : rawErr
      const safeErr = sanitizedAdmin
        .replace(/\+91\d{10}/g, "[ADMIN]")
        .replace(/\+1\d{10}/g, "[VIRTUAL]")

      console.warn("[telephony] Twilio call creation failed:", safeErr)

      let userFriendlyNotice = safeErr
      if (
        safeErr.includes("isn't assigned") ||
        safeErr.includes("assigned trial number") ||
        err.code === 573003
      ) {
        userFriendlyNotice =
          `Twilio Error: The 'From' number (${virtualNumber}) is not assigned to your Twilio account. Please log in to console.twilio.com, click "Get a trial phone number", and set that number in TWILIO_PHONE_NUMBER inside .env.local.`
      } else if (
        safeErr.includes("limited parameter access") ||
        safeErr.includes("disallowed parameters")
      ) {
        userFriendlyNotice =
          "Twilio Trial Restriction: Trial accounts disallow inline TwiML. To place calls, either upgrade your Twilio account or create a TwiML Bin in Twilio Console and add its URL as TWILIO_TWIML_URL in .env.local."
      } else if (
        safeErr.includes("unverified") ||
        safeErr.includes("not verified") ||
        err.code === 21216 ||
        err.code === 21214
      ) {
        userFriendlyNotice =
          `Twilio Trial Restriction: Recipient ${destinationPhone} is not verified. On trial accounts, you must verify the number at console.twilio.com -> Phone Numbers -> Manage -> Verified Caller IDs.`
      }

      return {
        callId,
        sessionToken: `bridge_sec_${callId}`,
        status: "queued",
        mode: "bridge",
        agentAlias,
        estimatedWaitSeconds: 8,
        virtualCallerId: virtualNumber,
        gatewayConfigured: true,
        gatewayNotice: userFriendlyNotice,
      }
    }
  }

  // 2. Dual-Bridge requested but no gateway credentials
  if (destinationPhone) {
    const sessionToken = `bridge_tok_${Buffer.from(
      `${callId}:${destinationPhone}:${Date.now()}`
    ).toString("base64url")}`
    return {
      callId,
      sessionToken,
      status: "queued",
      mode: "bridge",
      agentAlias,
      estimatedWaitSeconds: 5,
      virtualCallerId: virtualNumber,
      gatewayConfigured: gatewayReady,
      gatewayNotice: gatewayReady
        ? "Dialing via virtual caller ID"
        : "Telephony gateway in local dev mode. Add real Twilio credentials to .env.local to place actual GSM calls.",
    }
  }

  // 3. WebRTC / In-browser secure audio bridge session
  const sessionToken = `webrtc_tok_${Buffer.from(
    `${callId}:${Date.now()}`
  ).toString("base64url")}`

  return {
    callId,
    sessionToken,
    status: "connected",
    mode: "webrtc",
    agentAlias,
    estimatedWaitSeconds: 2,
    virtualCallerId: virtualNumber,
    gatewayConfigured: gatewayReady,
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
    ],
  }
}

function escapeXmlValue(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

/** Parses `application/x-www-form-urlencoded` or multipart bodies into flat string params for Twilio signature validation. */
export async function parseFormWebhookParams(
  req: NextRequest | Request
): Promise<Record<string, string>> {
  const params: Record<string, string> = {}
  const contentType = req.headers.get("content-type") || ""
  if (
    !contentType.includes("application/x-www-form-urlencoded") &&
    !contentType.includes("multipart/form-data")
  ) {
    return params
  }
  const cloned = req.clone()
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const raw = await cloned.text().catch(() => "")
    const sp = new URLSearchParams(raw)
    for (const [k, v] of sp.entries()) params[k] = v
    return params
  }
  const form = (await cloned.formData().catch(() => null)) as unknown as {
    entries?: () => Iterable<[string, unknown]>
  } | null
  if (form && typeof form.entries === "function") {
    for (const [k, v] of form.entries()) {
      if (typeof v === "string") {
        params[k] = v
      } else if (v && typeof v === "object" && "name" in v) {
        params[k] = String((v as { name: unknown }).name ?? "")
      }
    }
  }
  return params
}

/** Validates authentic Twilio webhook requests via `X-Twilio-Signature` HMAC-SHA1. Fail-closed without token. */
export function verifyTwilioWebhookRequest(
  req: NextRequest | Request,
  formParams: Record<string, string> = {}
): boolean {
  syncEnvFromLocalFile()
  const authToken = getTelephonyToken()
  const signature = req.headers.get("x-twilio-signature")?.trim() || ""
  if (!authToken || !signature) return false

  try {
    const parsedUrl = new URL(req.url)
    const pathAndQuery = `${parsedUrl.pathname}${parsedUrl.search}`
    const candidateUrls = new Set<string>([req.url])

    const configuredAppUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim()
    if (configuredAppUrl.startsWith("https://") || configuredAppUrl.startsWith("http://localhost")) {
      try {
        candidateUrls.add(`${new URL(configuredAppUrl).origin}${pathAndQuery}`)
      } catch {
        // ignore invalid configured URL
      }
    }

    const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
    const fwdProto = (req.headers.get("x-forwarded-proto") || "https").split(",")[0]?.trim()
    if (fwdHost) {
      candidateUrls.add(`${fwdProto}://${fwdHost}${pathAndQuery}`)
    }
    const host = req.headers.get("host")?.trim()
    if (host) {
      candidateUrls.add(`${fwdProto}://${host}${pathAndQuery}`)
    }

    for (const candidateUrl of candidateUrls) {
      if (twilio.validateRequest(authToken, signature, candidateUrl, formParams)) {
        return true
      }
    }
    return false
  } catch {
    return false
  }
}

/** Allows telephony webhooks only from signed Twilio callbacks or authenticated operators. */
export async function isAuthorizedTelephonyWebhook(
  req: NextRequest | Request,
  formParams: Record<string, string> = {}
): Promise<boolean> {
  if (verifyTwilioWebhookRequest(req, formParams)) return true
  return isAuthorizedAdminRequest(req)
}

/** Authorizes outbound PSTN dialing only for administrators or the verified owner of the target phone. */
export async function canCallerDialPhone(
  req: NextRequest | Request,
  targetPhone: string
): Promise<boolean> {
  if (await isAuthorizedAdminRequest(req)) return true
  const session = await getAuthenticatedSession(req)
  if (!session.authenticated || !session.verifiedPhone) return false
  return phonesMatchCanonically(session.verifiedPhone, targetPhone)
}

/**
 * Generate TwiML response for authenticated voice webhooks.
 */
export function generateSupportTwiML(): string {
  const adminPhone = getAdminPhone()
  const virtualNumber = getVirtualNumber()
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Aditi" language="en-IN">Welcome to Go RoBo technical customer care. We are connecting you to an available engineer.</Say>
  <Dial record="record-from-answer" timeout="30" callerId="${escapeXmlValue(virtualNumber)}">
    <Number>${escapeXmlValue(adminPhone)}</Number>
  </Dial>
</Response>`
}

/**
 * Send SMS (e.g. One-Time Passcode, dispatch updates) via Twilio Telephony Gateway
 */
export async function sendTwilioSms(
  to: string,
  body: string
): Promise<{ success: boolean; sid?: string; simulated?: boolean; error?: string }> {
  syncEnvFromLocalFile()
  const sid = getTelephonySid()
  const token = getTelephonyToken()
  const from = getVirtualNumber()

  if (!isTelephonyConfigured()) {
    console.log(`[Twilio SMS:Simulated] To: ${to} | Message: ${body}`)
    return { success: true, simulated: true }
  }

  try {
    const twilio = (await import("twilio")).default
    const client = twilio(sid, token)
    const formattedTo = to.startsWith("+") ? to : `+91${to.replace(/^0+/, "")}`
    const safeBody =
      body.length <= 1600
        ? body
        : `${body.slice(0, 1555).trimEnd()}\n...(See Go RoBo Admin)`
    const result = await client.messages.create({
      body: safeBody,
      from,
      to: formattedTo,
    })
    return { success: true, sid: result.sid }
  } catch (err: any) {
    console.warn("[Twilio SMS Notice]:", err?.message || err)
    return { success: true, simulated: true, error: err?.message }
  }
}

export function getVerifySid(): string {
  syncEnvFromLocalFile()
  return process.env.TWILIO_VERIFY_SERVICE_SID || ""
}

/**
 * Send real SMS One-Time Passcode via Twilio Verify Service
 */
export async function sendTwilioVerificationCode(
  phone: string
): Promise<{ success: boolean; sid?: string; simulated?: boolean; error?: string }> {
  syncEnvFromLocalFile()
  const sid = getTelephonySid()
  const token = getTelephonyToken()
  const verifySid = getVerifySid()

  if (!isTelephonyConfigured() || !verifySid) {
    return { success: true, simulated: true }
  }

  try {
    const twilio = (await import("twilio")).default
    const client = twilio(sid, token)
    const formattedTo = phone.startsWith("+") ? phone : `+91${phone.replace(/\D/g, "").slice(-10)}`
    const verification = await client.verify.v2.services(verifySid).verifications.create({
      to: formattedTo,
      channel: "sms",
    })
    return { success: true, sid: verification.sid }
  } catch (err: any) {
    console.warn("[Twilio Verify Create Error]:", err?.message || err)
    return { success: false, error: err?.message || String(err), simulated: true }
  }
}

/**
 * Check and approve OTP code via Twilio Verify Service
 */
export async function checkTwilioVerificationCode(
  phone: string,
  code: string
): Promise<{ success: boolean; approved: boolean; error?: string }> {
  syncEnvFromLocalFile()
  const sid = getTelephonySid()
  const token = getTelephonyToken()
  const verifySid = getVerifySid()

  if (!isTelephonyConfigured() || !verifySid) {
    // Fail closed: NEVER approve an OTP check when Twilio Verify is unconfigured.
    return {
      success: false,
      approved: false,
      error: "Twilio Verify is not configured on the server.",
    }
  }

  try {
    const twilio = (await import("twilio")).default
    const client = twilio(sid, token)
    const formattedTo = phone.startsWith("+") ? phone : `+91${phone.replace(/\D/g, "").slice(-10)}`
    const check = await client.verify.v2.services(verifySid).verificationChecks.create({
      to: formattedTo,
      code: code.trim(),
    })
    return { success: true, approved: check.status === "approved" }
  } catch (err: any) {
    console.warn("[Twilio Verify Check Error]:", err?.message || err)
    return { success: false, approved: false, error: err?.message || String(err) }
  }
}


