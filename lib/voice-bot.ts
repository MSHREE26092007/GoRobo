/**
 * Go RoBo AI Voice Bot Engine
 *
 * Handles:
 * - Live call session management (in-memory store with TTL)
 * - AI response generation via OpenAI GPT-4o using Go RoBo knowledge base
 * - Call transcript emailing to goroboservices@gmail.com via Resend
 */

import knowledgeBase from "@/lib/knowledgeBase.json"
import { readJsonStore, resolveLocalStorePaths, writeJsonStore } from "@/lib/local-store"
import { isPostgresConfigured, queryNeon } from "@/lib/postgres-db"
import { deliveryTimeText, type DeliveryMode } from "@/lib/store-facts"
import { escapeHtml } from "@/lib/validation"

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

// ─── Session Store (In-Memory + Postgres/Local Durable Sync) ──────────────────

const sessions = new Map<string, VoiceSession>()

const SESSION_TTL_MS = 30 * 60 * 1000 // 30 minutes
let voiceTableReadyPromise: Promise<void> | null = null

function getVoiceSessionStorePaths() {
  return resolveLocalStorePaths("voice_sessions.json", "gorobo-voice-sessions.json")
}

function readLocalVoiceSessions(): Record<string, VoiceSession> {
  const { data } = readJsonStore<Record<string, VoiceSession>>(
    getVoiceSessionStorePaths(),
    {},
    (v): v is Record<string, VoiceSession> => Boolean(v && typeof v === "object" && !Array.isArray(v))
  )
  return data
}

function writeLocalVoiceSessions(map: Record<string, VoiceSession>): void {
  const now = Date.now()
  const pruned: Record<string, VoiceSession> = {}
  for (const [sid, sess] of Object.entries(map)) {
    if (sess && now - Number(sess.lastActive || 0) <= SESSION_TTL_MS) {
      pruned[sid] = sess
    }
  }
  writeJsonStore(getVoiceSessionStorePaths(), pruned, { required: false })
}

async function ensureVoiceSessionsTable(): Promise<void> {
  if (!isPostgresConfigured()) return
  if (!voiceTableReadyPromise) {
    voiceTableReadyPromise = (async () => {
      await queryNeon(`
        CREATE TABLE IF NOT EXISTS public.voice_sessions (
          call_sid TEXT PRIMARY KEY,
          caller_number TEXT NOT NULL,
          started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          turns JSONB NOT NULL DEFAULT '[]'::jsonb,
          last_active BIGINT NOT NULL
        )
      `)
    })().catch((err) => {
      voiceTableReadyPromise = null
      throw err
    })
  }
  await voiceTableReadyPromise
}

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

/** Loads a voice session across memory, Neon Postgres, and local fallback store. */
export async function loadVoiceSession(callSid: string): Promise<VoiceSession | undefined> {
  const mem = sessions.get(callSid)
  if (mem) return mem

  if (isPostgresConfigured()) {
    try {
      await ensureVoiceSessionsTable()
      const rows = await queryNeon<{
        call_sid: string
        caller_number: string
        started_at: string | Date
        turns: VoiceTurn[] | string
        last_active: string | number
      }>(
        `SELECT call_sid, caller_number, started_at, turns, last_active
         FROM public.voice_sessions
         WHERE call_sid = $1
         LIMIT 1`,
        [callSid]
      )
      if (rows[0]) {
        const parsedTurns = Array.isArray(rows[0].turns)
          ? rows[0].turns
          : JSON.parse(String(rows[0].turns || "[]"))
        const loaded: VoiceSession = {
          callSid: rows[0].call_sid,
          callerNumber: rows[0].caller_number || "Unknown",
          startedAt:
            rows[0].started_at instanceof Date
              ? rows[0].started_at.toISOString()
              : String(rows[0].started_at),
          turns: Array.isArray(parsedTurns) ? parsedTurns : [],
          lastActive: Number(rows[0].last_active) || Date.now(),
        }
        sessions.set(callSid, loaded)
        return loaded
      }
    } catch (err) {
      console.warn("[voice-bot] Postgres session load failed:", err)
    }
  }

  const localMap = readLocalVoiceSessions()
  const fromLocal = localMap[callSid]
  if (fromLocal) {
    sessions.set(callSid, fromLocal)
    return fromLocal
  }
  return undefined
}

/** Persists active voice session across serverless worker instances. */
export async function persistVoiceSession(session: VoiceSession): Promise<void> {
  sessions.set(session.callSid, session)
  const localMap = readLocalVoiceSessions()
  localMap[session.callSid] = session
  writeLocalVoiceSessions(localMap)

  if (isPostgresConfigured()) {
    try {
      await ensureVoiceSessionsTable()
      await queryNeon(
        `INSERT INTO public.voice_sessions (call_sid, caller_number, started_at, turns, last_active)
         VALUES ($1, $2, $3::timestamptz, $4::jsonb, $5)
         ON CONFLICT (call_sid) DO UPDATE SET
           turns = EXCLUDED.turns,
           last_active = EXCLUDED.last_active`,
        [
          session.callSid,
          session.callerNumber,
          session.startedAt,
          JSON.stringify(session.turns),
          session.lastActive,
        ]
      )
    } catch (err) {
      console.warn("[voice-bot] Postgres session save failed:", err)
    }
  }
}

/** Removes a finalized voice session after transcript delivery has succeeded. */
export async function removeVoiceSession(callSid: string): Promise<void> {
  sessions.delete(callSid)
  const localMap = readLocalVoiceSessions()
  if (Object.prototype.hasOwnProperty.call(localMap, callSid)) {
    delete localMap[callSid]
    writeLocalVoiceSessions(localMap)
  }
  if (isPostgresConfigured()) {
    try {
      await ensureVoiceSessionsTable()
      await queryNeon(`DELETE FROM public.voice_sessions WHERE call_sid = $1`, [callSid])
    } catch (err) {
      console.warn("[voice-bot] Postgres session delete failed:", err)
    }
  }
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
      .map((o) => `${o.name}: Time: ${deliveryTimeText(o.id as DeliveryMode)}, Coverage: ${o.coverage}, Cost: ${o.cost}.`)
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
        `Help with faults: ${knowledgeBase.returnAndWarranty.testingProcess} ` +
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
          `${item.name}: ${item.specs}. Best for ${item.bestFor}.`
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
      `We sell ESP32 and Arduino boards, sensors, motors, drone parts and power modules. ` +
      `Prices and stock are on each product page; no price is known here. ` +
      `We offer Normal Delivery all over India by courier, and express Buzz Delivery inside Chennai. ` +
      `Buzz time: ${deliveryTimeText("buzz")}. Normal time: ${deliveryTimeText("normal")}. ` +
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
3. Speak all numbers naturally. Say "fifty rupees" not "₹50".
4. Only answer from the Knowledge Base Context provided. Never state a product's price, stock or delivery time that is not in it. If unsure, say you will have a human engineer call them back.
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
    return "We sell ESP32 and Arduino boards. The ESP32 has WiFi and Bluetooth, so it is great for IoT projects. Today's price and stock are on the product page. Would you like our team to call you back with a quote?"
  }
  if (q.match(/deliver|buzz|ship|express/)) {
    return `We offer normal delivery all over India at a flat fifty rupees charge, and express Buzz Delivery inside Chennai. Normal Delivery: ${deliveryTimeText("normal")}. Buzz Delivery: ${deliveryTimeText("buzz")}. Which delivery would you prefer?`
  }
  if (q.match(/price|cost|how much|rate/)) {
    return "Today's price for every part is on its product page. We also offer a flat two percent discount on the final quotation. Can I help you find a specific component?"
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

export async function sendCallTranscriptEmail(session: VoiceSession): Promise<boolean> {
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
          ? `<span style="color:#2563eb;font-weight:700">📞 Caller (${escapeHtml(session.callerNumber)})</span>`
          : `<span style="color:#059669;font-weight:700">🤖 Priya (AI Bot)</span>`
      const timeStr = new Date(t.timestamp).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
      return `
        <div style="margin-bottom:12px;padding:12px 16px;background:${t.role === "caller" ? "#eff6ff" : "#f0fdf4"};border-radius:8px;border-left:4px solid ${t.role === "caller" ? "#2563eb" : "#059669"}">
          <div style="font-size:11px;color:#6b7280;margin-bottom:4px">${label} &bull; ${escapeHtml(timeStr)} IST</div>
          <div style="font-size:14px;color:#111827">${escapeHtml(t.text)}</div>
        </div>`
    })
    .join("")

  const startedIst = new Date(session.startedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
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
        <div class="meta-val">${escapeHtml(durationStr)}</div>
      </div>
      <div class="meta-item">
        <div class="meta-label">Call Started</div>
        <div class="meta-val">${escapeHtml(startedIst)} IST</div>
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
      Go RoBo AI Voice Bot &bull; Automated Transcript Dispatch &bull; Call SID: ${escapeHtml(session.callSid)}
    </div>
  </div>
</body>
</html>`

  const adminRecipient = (process.env.ADMIN_EMAIL || "goroboservices@gmail.com").trim()
  const customFrom = process.env.RESEND_FROM_EMAIL?.trim() || process.env.FROM_EMAIL?.trim() || "Go RoBo Voice Bot <notifications@gorobo.in>"
  const cleanSubjectCaller = String(session.callerNumber || "Unknown").replace(/[\r\n]/g, " ").slice(0, 60)
  const subject = `📞 Voice Bot Call Transcript — ${cleanSubjectCaller} — ${startedIst}`

  const resendKey = process.env.RESEND_API_KEY
  if (!resendKey) {
    console.warn("[voice-bot] Transcript dispatch skipped: RESEND_API_KEY not configured for CallSid", session.callSid)
    return false
  }

  const sendWithResend = async (fromAddress: string, toAddress: string) => {
    const payload = {
      from: fromAddress,
      to: [toAddress],
      subject,
      html,
    }
    try {
      const { Resend } = await import("resend")
      const resend = new Resend(resendKey)
      const result = await resend.emails.send(payload)
      if (result.error) {
        throw new Error(result.error.message || JSON.stringify(result.error))
      }
      return { success: true, id: result.data?.id }
    } catch {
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
    await sendWithResend(customFrom, adminRecipient)
    return true
  } catch (err1: unknown) {
    console.warn("[voice-bot] Primary sender failed:", err1 instanceof Error ? err1.message : err1)
    try {
      await sendWithResend("Go RoBo Voice Bot <onboarding@resend.dev>", adminRecipient)
      return true
    } catch (err2: unknown) {
      console.warn("[voice-bot] Transcript email delivery failed:", err2 instanceof Error ? err2.message : err2)
      return false
    }
  }
}
