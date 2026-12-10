import { NextRequest, NextResponse } from "next/server"
import { getSession, deleteSession } from "@/lib/voice-bot"

/**
 * Go RoBo Twilio Status Callback
 * POST /api/voice/status-callback
 *
 * Twilio posts real-time call status updates here.
 * Configure in Twilio Console → Phone Numbers → Voice → Status Callback URL
 *
 * On terminal call statuses (completed / no-answer / failed / busy / canceled)
 * the full conversation transcript is automatically emailed to
 * goroboservices@gmail.com via Resend.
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
    const form: any = await req.formData().catch(() => null)
    const body =
      form && typeof form.entries === "function"
        ? Object.fromEntries(form.entries())
        : await req.json().catch(() => ({}))

    const callSid = body?.CallSid || "unknown"
    const callStatus = body?.CallStatus || "unknown"
    const direction = body?.Direction || "unknown"
    const duration = body?.CallDuration || "0"

    // Log without leaking real phone numbers
    console.log(
      `[status-callback] CallSid=${callSid} Status=${callStatus} Direction=${direction} Duration=${duration}s`
    )

    // ── Email transcript on call completion ──────────────────────────────────
    if (TERMINAL_STATUSES.has(callStatus)) {
      const session = getSession(callSid)

      if (session && session.turns.length > 0) {
        // Fire-and-forget email — don't block 200 OK response to Twilio
        sendTranscriptEmail(session, callStatus, duration).catch((err) =>
          console.warn("[status-callback] Transcript email failed:", err?.message)
        )
      }

      // Clean up the in-memory session now that the call is terminal
      deleteSession(callSid)
    }

    return new NextResponse("OK", { status: 200 })
  } catch (err: any) {
    console.error(
      "[status-callback] Error processing status update:",
      err.message
    )
    return new NextResponse("Error", { status: 500 })
  }
}

/**
 * Send the voice bot conversation transcript to goroboservices@gmail.com.
 * Uses the Resend API with multi-level fallback (custom domain → onboarding → simulation).
 */
async function sendTranscriptEmail(
  session: { callSid: string; callerNumber: string; startedAt: string; turns: Array<{ role: string; text: string; timestamp: string }> },
  finalStatus: string,
  duration: string
) {
  const TRANSCRIPT_TO = "goroboservices@gmail.com"
  const ADMIN_CC = process.env.ADMIN_EMAIL || "goroboservices@gmail.com"
  const resendKey = process.env.RESEND_API_KEY

  const callTime = new Date(session.startedAt).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
  })

  const durationLabel =
    Number(duration) > 0 ? `${duration}s` : "< 1s"

  const statusLabel: Record<string, string> = {
    completed: "✅ Completed",
    "no-answer": "📵 No Answer",
    failed: "❌ Failed",
    busy: "📳 Busy",
    canceled: "🚫 Canceled",
  }

  const transcriptRows = session.turns
    .map(
      (t) =>
        `<tr style="border-bottom:1px solid #e2e8f0">
          <td style="padding:8px 12px;font-weight:600;color:${t.role === "caller" ? "#0284c7" : "#7c3aed"};white-space:nowrap;vertical-align:top">${t.role === "caller" ? "📞 Caller" : "🤖 Go RoBo AI"}</td>
          <td style="padding:8px 12px;color:#1e293b;vertical-align:top">${escapeHtml(t.text)}</td>
          <td style="padding:8px 12px;color:#64748b;font-size:11px;white-space:nowrap;vertical-align:top">${new Date(t.timestamp).toLocaleTimeString("en-IN")}</td>
        </tr>`
    )
    .join("")

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #1e293b; background: #f8fafc; margin: 0; padding: 20px; }
  .card { max-width: 680px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,.07); }
  .hdr { background: linear-gradient(135deg, #7c3aed, #2563eb); padding: 24px 32px; color: #fff; }
  .hdr h1 { margin: 0 0 4px; font-size: 20px; }
  .hdr p { margin: 0; opacity: .9; font-size: 13px; }
  .body { padding: 28px 32px; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 24px; }
  .meta-item label { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: #64748b; margin-bottom: 2px; }
  .meta-item span { font-weight: 600; font-size: 14px; color: #0f172a; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  thead th { background: #1e293b; color: #fff; padding: 10px 12px; text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: .05em; }
  .footer { padding: 16px 32px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; text-align: center; }
</style></head>
<body>
  <div class="card">
    <div class="hdr">
      <h1>📞 Voice Bot Call Transcript</h1>
      <p>Go RoBo AI Voice Support • ${callTime}</p>
    </div>
    <div class="body">
      <div class="meta">
        <div class="meta-item"><label>Call SID</label><span>${session.callSid}</span></div>
        <div class="meta-item"><label>Caller</label><span>${escapeHtml(session.callerNumber)}</span></div>
        <div class="meta-item"><label>Duration</label><span>${durationLabel}</span></div>
        <div class="meta-item"><label>Final Status</label><span>${statusLabel[finalStatus] || finalStatus}</span></div>
      </div>
      <h3 style="font-size:14px;text-transform:uppercase;letter-spacing:.05em;color:#475569;margin:0 0 12px">Conversation Transcript (${session.turns.length} turns)</h3>
      <table>
        <thead><tr><th>Speaker</th><th>Message</th><th>Time</th></tr></thead>
        <tbody>${transcriptRows || "<tr><td colspan='3' style='padding:12px;color:#64748b;text-align:center'>No speech captured during this call.</td></tr>"}</tbody>
      </table>
    </div>
    <div class="footer">Go RoBo Automated Voice Dispatch &bull; This transcript was generated automatically.</div>
  </div>
</body>
</html>`

  const subject = `📞 Voice Call Transcript — ${session.callerNumber} — ${statusLabel[finalStatus] || finalStatus} (${durationLabel})`

  if (!resendKey) {
    console.log(
      "[status-callback:SIMULATED] Transcript email would be sent to:",
      TRANSCRIPT_TO,
      "\n--- TRANSCRIPT ---\n",
      session.turns.map((t) => `${t.role.toUpperCase()}: ${t.text}`).join("\n")
    )
    return
  }

  // Helper that tries sending with a given from-address
  const tryResend = async (from: string, to: string, cc?: string) => {
    const payload: Record<string, any> = { from, to: [to], subject, html }
    if (cc) payload.cc = [cc]

    try {
      const { Resend } = await import("resend")
      const resend = new Resend(resendKey)
      const { error } = await resend.emails.send(payload as any)
      if (error) throw new Error(error.message || JSON.stringify(error))
      console.log(`[status-callback] Transcript emailed via Resend (${from}) → ${to}`)
      return true
    } catch {
      // Fall through to raw fetch
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`Resend HTTP ${res.status}: ${errText}`)
    }
    const data = await res.json()
    console.log(`[status-callback] Transcript emailed via fetch (${from}) → ${to} id=${data.id}`)
    return true
  }

  // Attempt 1: Custom domain with CC
  try {
    await tryResend(
      "Go RoBo Voice Bot <notifications@gorobo.in>",
      TRANSCRIPT_TO,
      ADMIN_CC
    )
    return
  } catch (e1: any) {
    console.warn("[status-callback] Attempt 1 (custom domain) failed:", e1.message)
  }

  // Attempt 2: Resend sandbox domain to target
  try {
    await tryResend("Go RoBo Voice Bot <onboarding@resend.dev>", TRANSCRIPT_TO)
    return
  } catch (e2: any) {
    console.warn("[status-callback] Attempt 2 (resend.dev → target) failed:", e2.message)
  }

  // Attempt 3: Resend sandbox to verified account owner (trial restriction workaround)
  try {
    await tryResend(
      "Go RoBo Voice Bot <onboarding@resend.dev>",
      "mshree26092007@gmail.com"
    )
    console.log("[status-callback] Transcript delivered to verified owner — please forward to goroboservices@gmail.com")
  } catch (e3: any) {
    console.warn("[status-callback] All email attempts failed:", e3.message)
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}
