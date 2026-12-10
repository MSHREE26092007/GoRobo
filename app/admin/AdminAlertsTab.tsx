"use client"

import { useCallback, useEffect, useId, useRef, useState } from "react"
import {
  Bell,
  BellRing,
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Webhook,
  XCircle,
} from "lucide-react"
import type {
  MaskedNotificationStatus,
  NotificationDeliveryResult,
  NotificationLogEntry,
} from "@/lib/notifications"
import { AdminGoogleAuthCard } from "./AdminGoogleAuthCard"

function formatLogTime(iso: string): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
}

/** Admin Alerts & WhatsApp Order Agent setup + live delivery log viewer. */
export function AdminAlertsTab({
  onStatusChange,
}: {
  onStatusChange?: (status: MaskedNotificationStatus) => void
} = {}) {
  const [status, setStatus] = useState<MaskedNotificationStatus | null>(null)
  const [logs, setLogs] = useState<NotificationLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResults, setTestResults] = useState<NotificationDeliveryResult[] | null>(null)
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null)

  const [adminPhone, setAdminPhone] = useState("")
  const [callmebotKey, setCallmebotKey] = useState("")
  const [clearCallmebotRequested, setClearCallmebotRequested] = useState(false)
  const [twilioWhatsappFrom, setTwilioWhatsappFrom] = useState("")
  const [twilioContentSid, setTwilioContentSid] = useState("")
  const [metaPhoneId, setMetaPhoneId] = useState("")
  const [metaToken, setMetaToken] = useState("")
  const [metaTemplateName, setMetaTemplateName] = useState("")
  const [metaTemplateLang, setMetaTemplateLang] = useState("en")
  const [webhookUrl, setWebhookUrl] = useState("")
  const [twilioSmsEnabled, setTwilioSmsEnabled] = useState(false)
  const [emailEnabled, setEmailEnabled] = useState(true)

  const phoneInputId = useId()
  const callmebotInputId = useId()
  const twilioFromId = useId()
  const twilioContentSidId = useId()
  const metaPhoneIdInput = useId()
  const metaTokenInput = useId()
  const metaTemplateInput = useId()
  const webhookInputId = useId()

  const onStatusChangeRef = useRef(onStatusChange)
  useEffect(() => {
    onStatusChangeRef.current = onStatusChange
  }, [onStatusChange])

  const applyLoadedStatus = useCallback(
    (s: MaskedNotificationStatus, nextLogs: NotificationLogEntry[]) => {
      setStatus(s)
      setLogs(nextLogs)
      setTwilioWhatsappFrom(s.twilio_whatsapp_from || "")
      setTwilioContentSid(s.twilio_content_sid || "")
      setMetaPhoneId(s.meta_phone_number_id || "")
      setMetaTemplateName(s.meta_template_name || "")
      setMetaTemplateLang(s.meta_template_language || "en")
      setWebhookUrl(s.webhook_url || "")
      setTwilioSmsEnabled(s.twilio_sms_enabled)
      setEmailEnabled(s.email_enabled)
      onStatusChangeRef.current?.(s)
    },
    []
  )

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications", {
        credentials: "include",
        cache: "no-store",
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.status) {
        setLoadError(null)
        applyLoadedStatus(
          data.status as MaskedNotificationStatus,
          Array.isArray(data.logs) ? (data.logs as NotificationLogEntry[]) : []
        )
      } else {
        setLoadError("Could not load saved alert settings. Reload before saving so existing keys are not cleared.")
      }
    } catch (err) {
      console.error("[AdminAlertsTab] Failed to load:", err)
      setLoadError("Failed to load saved alert settings.")
    } finally {
      setLoading(false)
    }
  }, [applyLoadedStatus])

  useEffect(() => {
    let active = true
    fetch("/api/admin/notifications", { credentials: "include", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((data) => {
        if (!active || !data?.status) return
        setLoadError(null)
        applyLoadedStatus(
          data.status as MaskedNotificationStatus,
          Array.isArray(data.logs) ? (data.logs as NotificationLogEntry[]) : []
        )
      })
      .catch(() => {
        if (active) {
          setLoadError("Could not load saved alert settings. Reload before saving to avoid overwriting stored keys.")
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applyLoadedStatus])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (loading || loadError) {
      setFeedback({
        tone: "err",
        text: loadError || "Please wait until existing alert settings finish loading before saving.",
      })
      return
    }
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "save",
          ...(adminPhone.trim() ? { admin_whatsapp_phone: adminPhone.trim() } : {}),
          ...(clearCallmebotRequested
            ? { clear_callmebot_key: true }
            : callmebotKey.trim()
            ? { callmebot_api_key: callmebotKey.trim() }
            : {}),
          twilio_whatsapp_from: twilioWhatsappFrom.trim() || null,
          twilio_content_sid: twilioContentSid.trim() || null,
          meta_phone_number_id: metaPhoneId.trim() || null,
          ...(metaToken.trim() ? { meta_access_token: metaToken.trim() } : {}),
          meta_template_name: metaTemplateName.trim() || null,
          meta_template_language: metaTemplateLang.trim() || "en",
          webhook_url: webhookUrl.trim() || null,
          clear_webhook_url: !webhookUrl.trim() && Boolean(status?.webhook_url),
          twilio_sms_enabled: twilioSmsEnabled,
          email_enabled: emailEnabled,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        setFeedback({ tone: "err", text: data.error || "Failed to save notification settings." })
        return
      }
      const nextStatus = data.status as MaskedNotificationStatus
      setStatus(nextStatus)
      onStatusChangeRef.current?.(nextStatus)
      setLogs(Array.isArray(data.logs) ? (data.logs as NotificationLogEntry[]) : [])
      setCallmebotKey("")
      setClearCallmebotRequested(false)
      setMetaToken("")
      setAdminPhone("")
      setFeedback({ tone: "ok", text: "WhatsApp Order Agent settings saved to Neon Postgres." })
    } catch {
      setFeedback({ tone: "err", text: "Network error while saving settings." })
    } finally {
      setSaving(false)
    }
  }

  async function handleSendTest() {
    setTesting(true)
    setFeedback(null)
    setTestResults(null)
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "test" }),
      })
      const data = await res.json()
      if (data.status) setStatus(data.status as MaskedNotificationStatus)
      if (Array.isArray(data.logs)) setLogs(data.logs as NotificationLogEntry[])
      if (Array.isArray(data.results)) {
        const results = data.results as NotificationDeliveryResult[]
        setTestResults(results)
        const anySent = results.some((r) => r.status === "sent")
        setFeedback({
          tone: anySent ? "ok" : "err",
          text: anySent
            ? "Test \"Order Came!\" alert sent. Check your WhatsApp / delivery log below."
            : "No active WhatsApp channel delivered yet — see channel details below.",
        })
      }
    } catch {
      setFeedback({ tone: "err", text: "Failed to trigger test notification." })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BellRing className="size-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white" style={{ fontFamily: "DM Sans, sans-serif" }}>
              Automated WhatsApp Order Agent
            </h2>
            {status && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  status.whatsapp_configured
                    ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                    : "border border-amber-500/30 bg-amber-500/15 text-amber-300"
                }`}
              >
                {status.whatsapp_configured ? "WhatsApp Agent Connected" : "Setup Required"}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-white/60 leading-relaxed">
            Automatically sends a WhatsApp message like <code className="text-emerald-300">&quot;🛒 Order Came! Go RoBo&quot;</code> with full component names, quantities, total ₹, and tracking link whenever someone orders on your site.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              void loadConfig()
            }}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-xs font-medium text-white/80 hover:bg-white/10 transition cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleSendTest()}
            disabled={testing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-black hover:bg-emerald-400 disabled:opacity-50 transition cursor-pointer"
          >
            <Send className="size-3.5" />
            {testing ? "Sending Test..." : "Send Test Order Alert"}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
            feedback.tone === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-200"
          }`}
        >
          {feedback.tone === "ok" ? <CheckCircle2 className="size-4 shrink-0" /> : <XCircle className="size-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {testResults && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {testResults.map((r, i) => (
            <div key={i} className="rounded-xl border border-white/10 bg-white/4 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold text-white">{r.channel}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    r.status === "sent"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : r.status === "unconfigured"
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  {r.status}
                </span>
              </div>
              <p className="mt-1.5 whitespace-normal break-words text-white/60">{r.detail}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Settings Form */}
        <form
          onSubmit={handleSave}
          className="space-y-5 rounded-2xl border border-white/10 bg-white/3 p-5 lg:col-span-7"
        >
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <MessageCircle className="size-4 text-emerald-400" />
              Connect Any WhatsApp Agent Provider
            </h3>
            <span className="text-[11px] text-white/45">
              Target Phone: {status?.has_admin_whatsapp_phone ? status.admin_whatsapp_phone_masked : "Not set"}
            </span>
          </div>

          {/* Admin Target Phone */}
          <div>
            <label htmlFor={phoneInputId} className="mb-1 flex items-center gap-1.5 text-xs font-medium text-white/75">
              <Phone className="size-3.5 text-emerald-400" />
              Admin WhatsApp Number (receives &quot;Order Came!&quot; alerts)
            </label>
            <input
              id={phoneInputId}
              value={adminPhone}
              onChange={(e) => setAdminPhone(e.target.value)}
              placeholder={
                status?.has_admin_whatsapp_phone
                  ? `Saved (${status.admin_whatsapp_phone_masked}) — enter new number only to change`
                  : "+91 9150474495"
              }
              className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder-white/35 outline-none focus:border-emerald-400"
            />
          </div>

          {/* Option 1: CallMeBot */}
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="size-3.5" />
                Option 1 (Fastest — 30 sec): CallMeBot Free WhatsApp Bot
              </span>
              {status?.has_callmebot_key && (
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    {clearCallmebotRequested ? "Will Disconnect on Save" : "Key Saved"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setClearCallmebotRequested((prev) => !prev)
                      setCallmebotKey("")
                    }}
                    className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                      clearCallmebotRequested
                        ? "border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                        : "border-rose-400/35 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
                    }`}
                  >
                    {clearCallmebotRequested ? "Keep Connected" : "Disconnect CallMeBot"}
                  </button>
                </div>
              )}
            </div>
            <p className="text-[11px] text-white/65 leading-relaxed">
              Click the button below to open WhatsApp with the message pre-filled, hit Send, then paste the numeric <strong className="text-white">apikey</strong> CallMeBot replies with below:
            </p>
            <div>
              <a
                href="https://wa.me/34644719838?text=I%20allow%20callmebot%20to%20send%20me%20messages"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-black hover:bg-emerald-400 transition"
              >
                <MessageCircle className="size-3.5" />
                1-Click: Open WhatsApp &amp; Get Free Key
                <ExternalLink className="size-3" />
              </a>
            </div>
            <div>
              <label htmlFor={callmebotInputId} className="sr-only">CallMeBot API Key</label>
              <input
                id={callmebotInputId}
                type="password"
                value={callmebotKey}
                onChange={(e) => {
                  setCallmebotKey(e.target.value)
                  if (e.target.value.trim()) setClearCallmebotRequested(false)
                }}
                placeholder={
                  clearCallmebotRequested
                    ? "CallMeBot will be disconnected when you save"
                    : status?.has_callmebot_key
                    ? "Key saved (leave blank to keep existing)"
                    : "Enter CallMeBot API key"
                }
                className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder-white/35 outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          {/* Option 2: Twilio WhatsApp */}
          <div className="rounded-xl border border-white/10 bg-black/25 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-cyan-400" />
                Option 2: Twilio WhatsApp (Sandbox or Business Sender)
              </span>
              <span className="text-[10px] font-mono text-white/50">
                {status?.has_twilio_creds ? "Twilio SID Active" : "No Twilio SID"}
              </span>
            </div>
            <p className="text-[11px] text-white/55 leading-relaxed">
              In Twilio Console -&gt; Messaging -&gt; Try WhatsApp, send your sandbox join code to <strong className="text-white">+1 415 523 8886</strong>, then enter <code className="text-cyan-300">whatsapp:+14155238886</code> below.
            </p>
            <label htmlFor={twilioFromId} className="sr-only">Twilio WhatsApp From Number</label>
            <input
              id={twilioFromId}
              value={twilioWhatsappFrom}
              onChange={(e) => setTwilioWhatsappFrom(e.target.value)}
              placeholder="whatsapp:+14155238886"
              className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder-white/35 outline-none focus:border-cyan-400"
            />
            <div>
              <label htmlFor={twilioContentSidId} className="mb-1 block text-[11px] text-white/55">
                Optional Twilio Content Template SID (for business-initiated alerts outside 24h window)
              </label>
              <input
                id={twilioContentSidId}
                value={twilioContentSid}
                onChange={(e) => setTwilioContentSid(e.target.value)}
                placeholder="HXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
                className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder-white/35 outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {/* Option 3: Meta WhatsApp Cloud API */}
          <div className="rounded-xl border border-white/10 bg-black/25 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Option 3: Meta WhatsApp Cloud API</span>
              {status?.has_meta_token && (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  Token Saved
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label htmlFor={metaPhoneIdInput} className="mb-1 block text-[11px] text-white/55">
                  Phone Number ID
                </label>
                <input
                  id={metaPhoneIdInput}
                  value={metaPhoneId}
                  onChange={(e) => setMetaPhoneId(e.target.value)}
                  placeholder="e.g. 123456789012345"
                  className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder-white/35 outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label htmlFor={metaTokenInput} className="mb-1 block text-[11px] text-white/55">
                  Access Token
                </label>
                <input
                  id={metaTokenInput}
                  type="password"
                  value={metaToken}
                  onChange={(e) => setMetaToken(e.target.value)}
                  placeholder={status?.has_meta_token ? "Token saved (blank to keep)" : "EAAG..."}
                  className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder-white/35 outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label htmlFor={metaTemplateInput} className="mb-1 block text-[11px] text-white/55">
                  Optional Template Name (required outside 24h session)
                </label>
                <input
                  id={metaTemplateInput}
                  value={metaTemplateName}
                  onChange={(e) => setMetaTemplateName(e.target.value)}
                  placeholder="e.g. order_alert_template"
                  className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder-white/35 outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-white/55">
                  Template Language Code
                </label>
                <input
                  value={metaTemplateLang}
                  onChange={(e) => setMetaTemplateLang(e.target.value)}
                  placeholder="en"
                  className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder-white/35 outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          </div>

          {/* Option 4: Webhook Agent URL */}
          <div className="rounded-xl border border-white/10 bg-black/25 p-4 space-y-2">
            <label htmlFor={webhookInputId} className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Webhook className="size-3.5 text-violet-400" />
              Option 4: External WhatsApp / Automation Agent Webhook (n8n, Make, Zapier, Custom Bot)
            </label>
            <input
              id={webhookInputId}
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://your-agent-webhook.example.com/order-came"
              className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-white placeholder-white/35 outline-none focus:border-violet-400"
            />
          </div>

          {/* Fallback toggles */}
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-white/75">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={emailEnabled}
                onChange={(e) => setEmailEnabled(e.target.checked)}
                className="accent-emerald-500"
              />
              <Mail className="size-3.5 text-emerald-400" />
              <span>Send Admin Email on New Order</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={twilioSmsEnabled}
                onChange={(e) => setTwilioSmsEnabled(e.target.checked)}
                className="accent-cyan-500"
              />
              <Bell className="size-3.5 text-cyan-400" />
              <span>Try Twilio SMS Fallback</span>
            </label>
          </div>

          {loadError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => {
                  setLoading(true)
                  void loadConfig()
                }}
                className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30 cursor-pointer"
              >
                Retry Load
              </button>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || loading || Boolean(loadError)}
              className="inline-flex items-center gap-2 rounded-xl bg-[oklch(0.58_0.16_155)] px-5 py-2.5 text-xs font-bold text-white hover:bg-[oklch(0.62_0.17_155)] disabled:opacity-50 transition cursor-pointer"
            >
              <CheckCircle2 className="size-4" />
              {loading ? "Loading Settings..." : saving ? "Saving Settings..." : "Save Agent Settings"}
            </button>
          </div>
        </form>

        {/* Recent Delivery Audit Log */}
        <div className="rounded-2xl border border-white/10 bg-white/3 p-5 lg:col-span-5 flex flex-col">
          <div className="mb-3 flex items-center justify-between border-b border-white/8 pb-3">
            <h3 className="text-sm font-bold text-white">Notification Delivery Log</h3>
            <span className="text-[11px] text-white/45">{logs.length} recent</span>
          </div>

          {logs.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center text-xs text-white/45">
              <Bell className="mb-2 size-7 opacity-40" />
              <p>No notification events logged yet.</p>
              <p className="mt-1 text-[11px]">Click &quot;Send Test Order Alert&quot; above after connecting a channel.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {logs.map((entry) => (
                <div key={entry.id} className="rounded-xl border border-white/8 bg-black/30 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-white">{entry.channel}</span>
                      {entry.tracking_number && (
                        <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] text-white/75">
                          #{entry.tracking_number}
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        entry.status === "sent"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : entry.status === "unconfigured"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {entry.status}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-normal break-words text-[11px] text-white/65">
                    {entry.detail}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-white/35">
                    {formatLogTime(entry.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 rounded-xl border border-white/8 bg-white/4 p-3 text-[11px] text-white/55">
            While this Admin tab is open, it also checks every 30 seconds for incoming orders and rings a live notification banner automatically.
            <a
              href="https://www.callmebot.com/blog/free-api-whatsapp-messages/"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-emerald-300 hover:underline block"
            >
              CallMeBot Docs <ExternalLink className="size-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Customer Google Sign-In OAuth 2.0 Configuration */}
      <AdminGoogleAuthCard />
    </div>
  )
}
