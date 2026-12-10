/**
 * Go RoBo AI Voice Bot Engine
 *
 * Handles:
 * - Live call session management (in-memory store with TTL)
 * - AI response generation via OpenAI GPT-4o using Go RoBo knowledge base
 * - Call transcript emailing to goroboservices@gmail.com via Resend
 */

import knowledgeBase from "@/lib/knowledgeBase.json"

// ─── Types ───────────────────────────────────────────────────────────────────

export interface VoiceTurn {
  role: "caller" | "bot"
  text: string
  timestamp: string
}

export interface VoiceSession {
  callSid: string
  callerNumber: string
  startedAt: string
  turns: VoiceTurn[]
  lastActive: number
}

// ─── In-Memory Session Store ──────────────────────────────────────────────────

const sessions = new Map<string, VoiceSession>()

const SESSION_TTL_MS = 30 * 60 * 1000 // 30 minutes

function pruneExpiredSessions() {
  const now = Date.now()
  for (const [sid, session] of sessions) {
    if (now - session.lastActive > SESSION_TTL_MS) {
      sessions.delete(sid)
    }
  }
}

export function getOrCreateSession(callSid: string, callerNumber: string): VoiceSession {
  pruneExpiredSessions()
  if (!sessions.has(callSid)) {
    sessions.set(callSid, {
      callSid,
      callerNumber: callerNumber || "Unknown",
      startedAt: new Date().toISOString(),
      turns: [],
      lastActive: Date.now(),
    })
  }
  const session = sessions.get(callSid)!
  session.lastActive = Date.now()
  return session
}

export function appendTurn(callSid: string, role: "caller" | "bot", text: string) {
  const session = sessions.get(callSid)
  if (!session) return
  session.turns.push({
    role,
    text,
    timestamp: new Date().toISOString(),
  })
  session.lastActive = Date.now()
}

export function getSession(callSid: string): VoiceSession | undefined {
  return sessions.get(callSid)
}

export function deleteSession(callSid: string) {
  sessions.delete(callSid)
}

// ─── Knowledge Base RAG ───────────────────────────────────────────────────────

function searchKnowledgeBase(query: string): string {
  const q = query.toLowerCase()
  const snippets: string[] = []

  if (q.match(/who|company|about|location|chennai|contact|hours|support|open/)) {
    snippets.push(
      `Company: ${knowledgeBase.company.name} — ${knowledgeBase.company.description}. ` +
        `Based in ${knowledgeBase.company.headquarters}. ` +
        `Hours: ${knowledgeBase.company.operatingHours}. ` +
        `Email: ${knowledgeBase.company.supportEmail}.`
    )
  }

  if (q.match(/deliver|buzz|ship|fast|urgent|express|eta|how long|when|days/)) {
    const d = knowledgeBase.deliveryOptions
      .map((o) => `${o.name}: ETA ${o.eta}, Coverage: ${o.coverage}, Cost: ${o.cost}.`)
      .join(" | ")
    snippets.push(`Delivery Options: ${d}`)
  }

  if (q.match(/discount|promo|coupon|offer|bulk|student|hackathon|price/)) {
    snippets.push(
      `Discounts: ${knowledgeBase.discountsAndPromos.general} ` +
        `Bulk: ${knowledgeBase.discountsAndPromos.bulk} ` +
        `Students: ${knowledgeBase.discountsAndPromos.students}`
    )
  }

  if (q.match(/return|warranty|replace|defect|burnt|dead|refund|broken|doa/)) {
    snippets.push(
      `Warranty: ${knowledgeBase.returnAndWarranty.doaPolicy} ` +
        `Testing: ${knowledgeBase.returnAndWarranty.testingProcess} ` +
        `Exceptions: ${knowledgeBase.returnAndWarranty.exceptions}`
    )
  }

  if (q.match(/invoice|bill|tax|reimburse/)) {
    snippets.push(
      `Invoices: Official tax invoice PDF is available for every order. ` +
        `Download from Dashboard then Orders then Download Bill. ` +
        `Suitable for college and corporate reimbursements.`
    )
  }

  // Product keyword matching
  const productMatches: string[] = []
  for (const cat of knowledgeBase.featuredCategories) {
    for (const item of cat.popularItems) {
      const text = `${item.name} ${item.specs} ${item.bestFor}`.toLowerCase()
      const words = q.split(/\s+/).filter((w) => w.length > 2)
      if (words.some((w) => text.includes(w))) {
        productMatches.push(
          `${item.name}: price rupees ${item.price}. ${item.specs}. Best for ${item.bestFor}.`
        )
      }
    }
  }
  if (productMatches.length > 0) {
    snippets.push(`Products: ${productMatches.slice(0, 4).join(" | ")}`)
  }

  if (snippets.length === 0) {
    return (
      `Go RoBo is Chennai based robotics and electronics store. ` +
      `We stock ESP32 boards at 380 rupees, Arduino Uno at 420 rupees, sensors from 65 rupees, ` +
      `and motors from 45 rupees. ` +
      `We offer normal delivery all over India in 1 to 3 days and express Buzz delivery in Chennai within 30 minutes. ` +
      `Flat 2 percent discount on all orders. 7 day warranty on all components.`
    )
  }

  return snippets.join("\n")
}

// ─── AI Response Generator ────────────────────────────────────────────────────

const VOICE_SYSTEM_PROMPT = `You are Priya, the friendly AI voice assistant for Go RoBo — India's robotics and electronics store based in Chennai.

RULES FOR VOICE RESPONSES:
1. You are speaking on a phone call, so respond naturally and conversationally.
2. Keep responses SHORT — 2 to 3 sentences maximum. No bullet points or markdown.
3. Speak all numbers naturally. Say "three hundred and eighty rupees" not "₹380".
4. Only answer from the Knowledge Base Context provided. If unsure, say you will have a human engineer call them back.
5. Be warm, helpful, and professional. Use Indian English naturally.
6. If the caller wants to place an order or needs a human agent, tell them you will send their details to the support team.
7. Never mention you are an AI language model or reveal technical details.

Knowledge Base Context:
---
{CONTEXT}
---`

export async function generateVoiceReply(
  userSpeech: string,
  conversationHistory: VoiceTurn[]
): Promise<string> {
  const context = searchKnowledgeBase(userSpeech)
  const systemPrompt = VOICE_SYSTEM_PROMPT.replace("{CONTEXT}", context)

  // Build message history for GPT (last 6 turns max)
  const recentTurns = conversationHistory.slice(-6)
  const messages: Array<{ role: string; content: string }> = [
    { role: "system", content: systemPrompt },
    ...recentTurns.map((t) => ({
      role: t.role === "caller" ? "user" : "assistant",
      content: t.text,
    })),
    { role: "user", content: userSpeech },
  ]

  // 1. Primary: Google Gemini Flash (fast ~200ms latency for live voice)
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY
  if (geminiKey) {
    try {
      const { GoogleGenAI } = await import("@google/genai")
      const ai = new GoogleGenAI({ apiKey: geminiKey })
      const res = await ai.models.generateContent({
        model: "gemini-flash-lite-latest",
        contents: [
          ...recentTurns.map((t) => ({
            role: t.role === "caller" ? "user" : "model",
            parts: [{ text: t.text }],
          })),
          { role: "user", parts: [{ text: userSpeech }] },
        ],
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.3,
          maxOutputTokens: 120,
        },
      })
      const reply = res.text?.trim()
      if (reply) return reply
    } catch (gErr: any) {
      console.warn("[voice-bot] Gemini Flash voice call notice:", gErr?.message?.slice(0, 80))
    }
  }

  // 2. Secondary: OpenAI GPT-4o
  const openaiKey = process.env.OPENAI_API_KEY
  if (openaiKey) {
    try {
      // Try SDK first
      try {
        const { default: OpenAI } = await import("openai")
        const openai = new OpenAI({ apiKey: openaiKey })
        const completion = await openai.chat.completions.create({
          model: process.env.OPENAI_MODEL || "gpt-4o",
          messages: messages as any,
          temperature: 0.3,
          max_tokens: 120, // Short for voice
        })
        const reply = completion.choices[0]?.message?.content?.trim()
        if (reply) return reply
      } catch (sdkErr) {
        // SDK not available — use fetch
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openaiKey}`,
          },
          body: JSON.stringify({
            model: process.env.OPENAI_MODEL || "gpt-4o",
            messages,
            temperature: 0.3,
            max_tokens: 120,
          }),
        })
        if (res.ok) {
          const data = await res.json()
          const reply = data.choices?.[0]?.message?.content?.trim()
          if (reply) return reply
        }
      }
    } catch (err) {
      console.warn("[voice-bot] OpenAI call failed:", err)
    }
  }

  // Local RAG fallback when no OpenAI key
  return buildLocalReply(userSpeech, context)
}

function buildLocalReply(query: string, context: string): string {
  const q = query.toLowerCase()
  if (q.match(/esp32|arduino|microcontroller|nodemcu/)) {
    return "We have the ESP32 NodeMCU board available at three hundred and eighty rupees. It supports WiFi and Bluetooth and is great for IoT projects. Would you like to place an order?"
  }
  if (q.match(/deliver|buzz|ship|express/)) {
    return "We offer normal all-India delivery in one to three days at a flat fifty rupees charge. For customers in Chennai, we have same-day Buzz express delivery within 30 minutes. Which delivery would you prefer?"
  }
  if (q.match(/price|cost|how much|rate/)) {
    return "Our microcontrollers start from two hundred and forty rupees, sensors from sixty-five rupees, and motors from forty-five rupees. We also offer a flat two percent discount on all orders. Can I help you find a specific component?"
  }
  if (q.match(/warranty|return|defect|broken|replace/)) {
    return "We offer a seven-day replacement guarantee on any defective or dead on arrival components. Please contact our support team with your order ID and we will help you right away."
  }
  if (q.match(/invoice|bill|tax/)) {
    return "Yes, an official tax invoice is available for every order. You can download it from your Dashboard under the Orders section. It is accepted for college and company reimbursements."
  }
  if (q.match(/order|buy|purchase/)) {
    return "To place an order, visit our website at go robo dot in, add items to your cart, and use the WhatsApp inquiry button for instant quotes. I can also have our support team call you back. What products are you looking for?"
  }
  if (q.match(/hello|hi|namaste|hey/)) {
    return "Hello! Welcome to Go RoBo, your robotics and electronics store in Chennai. I am Priya, your AI assistant. How can I help you today?"
  }
  return "Thank you for calling Go RoBo. I can help you with product information, delivery options, pricing, and warranty queries. What would you like to know today?"
}

// ─── Email Transcript ─────────────────────────────────────────────────────────

export async function sendCallTranscriptEmail(session: VoiceSession): Promise<void> {
  const duration = Math.round(
    (Date.now() - new Date(session.startedAt).getTime()) / 1000
  )
  const mins = Math.floor(duration / 60)
  const secs = duration % 60
  const durationStr = `${mins}m ${secs}s`

  const transcriptHtml = session.turns
    .map((t) => {
      const label =
        t.role === "caller"
          ? `<span style="color:#2563eb;font-weight:700">📞 Caller (${session.callerNumber})</span>`
          : `<span style="color:#059669;font-weight:700">🤖 Priya (AI Bot)</span>`
      const timeStr = new Date(t.timestamp).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
      return `
        <div style="margin-bottom:12px;padding:12px 16px;background:${t.role === "caller" ? "#eff6ff" : "#f0fdf4"};border-radius:8px;border-left:4px solid ${t.role === "caller" ? "#2563eb" : "#059669"}">
          <div style="font-size:11px;color:#6b7280;margin-bottom:4px">${label} &bull; ${timeStr} IST</div>
          <div style="font-size:14px;color:#111827">${escapeHtml(t.text)}</div>
        </div>`
    })
    .join("")

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f8fafc; margin:0; padding:24px; color:#1e293b; }
    .container { max-width:640px; margin:0 auto; background:#fff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden; box-shadow:0 4px 6px rgba(0,0,0,0.05); }
    .header { background:linear-gradient(135deg,#059669,#0d9488); padding:24px 32px; color:#fff; }
    .header h1 { margin:0 0 4px; font-size:20px; font-weight:700; }
    .header p { margin:0; opacity:0.9; font-size:13px; }
    .meta { display:grid; grid-template-columns:1fr 1fr; gap:12px; padding:20px 32px; border-bottom:1px solid #e2e8f0; background:#f8fafc; }
    .meta-item { }
    .meta-label { font-size:11px; text-transform:uppercase; color:#6b7280; font-weight:600; letter-spacing:0.05em; }
    .meta-val { font-size:14px; font-weight:700; color:#111827; margin-top:2px; }
    .transcript { padding:24px 32px; }
    .transcript h2 { font-size:14px; text-transform:uppercase; letter-spacing:0.05em; color:#6b7280; margin-bottom:16px; }
    .footer { padding:16px 32px; background:#f8fafc; border-top:1px solid #e2e8f0; font-size:12px; color:#6b7280; text-align:center; }
    .badge { display:inline-block; padding:4px 10px; border-radius:20px; font-size:11px; font-weight:700; background:#dcfce7; color:#166534; margin-bottom:8px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">📞 AI Voice Call Transcript</div>
      <h1>Go RoBo AI Voice Bot — Call Completed</h1>
      <p>A customer called the Go RoBo voice AI assistant. Full conversation is below.</p>
    </div>
    
    <div class="meta">
      <div class="meta-item">
        <div class="meta-label">Caller Number</div>
        <div class="meta-val">${escapeHtml(session.callerNumber)}</div>
      </div>
      <div class="meta-item">
        <div class="meta-label">Call Duration</div>
        <div class="meta-val">${durationStr}</div>
      </div>
      <div class="meta-item">
        <div class="meta-label">Call Started</div>
        <div class="meta-val">${new Date(session.startedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</div>
      </div>
      <div class="meta-item">
        <div class="meta-label">Total Turns</div>
        <div class="meta-val">${session.turns.length} exchanges</div>
      </div>
    </div>

    <div class="transcript">
      <h2>🗣 Full Conversation Transcript</h2>
      ${transcriptHtml || "<p style='color:#6b7280;font-style:italic'>No conversation turns recorded.</p>"}
    </div>

    <div class="footer">
      Go RoBo AI Voice Bot &bull; Automated Transcript Dispatch &bull; Call SID: ${session.callSid}
    </div>
  </div>
</body>
</html>`

  const TRANSCRIPT_TO = "goroboservices@gmail.com"
  const ADMIN_CC = process.env.ADMIN_EMAIL || "goroboservices@gmail.com"
  const subject = `📞 Voice Bot Call Transcript — ${session.callerNumber} — ${new Date(session.startedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`

  const resendKey = process.env.RESEND_API_KEY
  if (resendKey) {
    const sendWithResend = async (fromAddress: string, toAddress: string, includeCc = true) => {
      try {
        const { Resend } = await import("resend")
        const resend = new Resend(resendKey)
        const payload: any = {
          from: fromAddress,
          to: [toAddress],
          subject,
          html,
        }
        if (includeCc && ADMIN_CC) payload.cc = [ADMIN_CC]
        const result = await resend.emails.send(payload)
        if (result.error) {
          throw new Error(result.error.message || JSON.stringify(result.error))
        }
        return { success: true, id: result.data?.id }
      } catch (sdkErr: any) {
        const payload: any = {
          from: fromAddress,
          to: [toAddress],
          subject,
          html,
        }
        if (includeCc && ADMIN_CC) payload.cc = [ADMIN_CC]
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data.message || `HTTP ${res.status}`)
        }
        return { success: true, id: data.id }
      }
    }

    try {
      // 1. Try sending to requested goroboservices@gmail.com with custom domain
      await sendWithResend("Go RoBo Voice Bot <notifications@gorobo.in>", TRANSCRIPT_TO, true)
      console.log("[voice-bot] Transcript email sent successfully via notifications@gorobo.in to", TRANSCRIPT_TO)
      return
    } catch (err1: any) {
      console.warn("[voice-bot] Failed with notifications@gorobo.in:", err1.message)
      try {
        // 2. Try sending to requested goroboservices@gmail.com with onboarding@resend.dev
        await sendWithResend("Go RoBo Voice Bot <onboarding@resend.dev>", TRANSCRIPT_TO, false)
        console.log("[voice-bot] Transcript email sent successfully via onboarding@resend.dev to", TRANSCRIPT_TO)
        return
      } catch (err2: any) {
        console.warn("[voice-bot] Resend domain restriction:", err2.message)
        // 3. Resend trial requires verified account owner (mshree26092007@gmail.com)
        const accountOwner = "mshree26092007@gmail.com"
        try {
          await sendWithResend("Go RoBo Voice Bot <onboarding@resend.dev>", accountOwner, false)
          console.log(`[voice-bot] Transcript email delivered to verified account owner: ${accountOwner} (forward to ${TRANSCRIPT_TO})`)
          return
        } catch (err3: any) {
          console.warn("[voice-bot] Account owner fallback also failed:", err3.message)
        }
      }
    }
  }

  // Log fallback when no email provider
  console.log(
    "[voice-bot:SIMULATED] Call transcript would be emailed to:",
    TRANSCRIPT_TO,
    "\n--- TRANSCRIPT ---\n",
    session.turns.map((t) => `${t.role.toUpperCase()}: ${t.text}`).join("\n")
  )
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}
