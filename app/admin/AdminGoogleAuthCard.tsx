"use client"

import { useEffect, useId, useState } from "react"
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react"
import type { MaskedGoogleAuthStatus } from "@/lib/google-auth"

/** Admin configuration panel for Direct Google OAuth 2.0 (Neon Postgres backed). */
export function AdminGoogleAuthCard() {
  const [status, setStatus] = useState<MaskedGoogleAuthStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [clientId, setClientId] = useState("")
  const [clientSecret, setClientSecret] = useState("")
  const [copiedUri, setCopiedUri] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null)

  const clientIdInput = useId()
  const clientSecretInput = useId()

  useEffect(() => {
    let active = true
    fetch("/api/admin/google-auth", { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.status) return
        const s = data.status as MaskedGoogleAuthStatus
        setStatus(s)
        if (s.client_id) setClientId(s.client_id)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch("/api/admin/google-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "save",
          google_client_id: clientId.trim() || null,
          ...(clientSecret.trim() ? { google_client_secret: clientSecret.trim() } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        setFeedback({ tone: "err", text: data.error || "Failed to save Google OAuth settings." })
        return
      }
      setStatus(data.status as MaskedGoogleAuthStatus)
      setClientSecret("")
      setFeedback({
        tone: "ok",
        text: data.status?.configured
          ? "Direct Google Sign-In is now active on the storefront!"
          : "Saved Client ID. Add your Client Secret to activate Google Sign-In.",
      })
    } catch {
      setFeedback({ tone: "err", text: "Network error while saving Google OAuth credentials." })
    } finally {
      setSaving(false)
    }
  }

  async function handleClear() {
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch("/api/admin/google-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "clear" }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setStatus(data.status as MaskedGoogleAuthStatus)
        setClientId("")
        setClientSecret("")
        setFeedback({ tone: "ok", text: "Cleared saved DB credentials." })
      }
    } catch {
      setFeedback({ tone: "err", text: "Failed to clear saved credentials." })
    } finally {
      setSaving(false)
    }
  }

  function handleCopyRedirectUri() {
    const uri = status?.redirect_uri || "https://go-robo.vercel.app/api/auth/google/callback"
    navigator.clipboard?.writeText(uri).catch(() => {})
    setCopiedUri(true)
    setTimeout(() => setCopiedUri(false), 2000)
  }

  return (
    <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.04] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/15 text-cyan-300">
            <KeyRound className="size-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white" style={{ fontFamily: "DM Sans, sans-serif" }}>
              Customer Google Sign-In (Direct OAuth 2.0 + Neon DB)
            </h3>
            <p className="mt-0.5 text-xs text-white/60">
              Lets customers sign in with Google to view their full Order History and saved addresses — works directly with Neon Postgres without needing Supabase.
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
            loading
              ? "border-white/15 bg-white/5 text-white/60"
              : status?.configured
              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
              : status?.supabase_fallback_available
              ? "border-cyan-500/35 bg-cyan-500/15 text-cyan-300"
              : "border-amber-500/35 bg-amber-500/15 text-amber-300"
          }`}
        >
          <ShieldCheck className="size-3.5" />
          {loading
            ? "Checking..."
            : status?.configured
            ? `Active (${status.source})`
            : status?.supabase_fallback_available
            ? "Active via Supabase"
            : "Needs Google Client ID & Secret"}
        </span>
      </div>

      {/* Step-by-step Redirect URI Box */}
      <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-cyan-300">
            Step 1 — Authorized Redirect URI (add in Google Cloud Console → Credentials → OAuth Client ID):
          </span>
          <a
            href="https://console.cloud.google.com/apis/credentials"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 transition"
          >
            Open Google Cloud Credentials <ExternalLink className="size-3" />
          </a>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-mono text-[11px] text-emerald-300">
          <span className="break-all">
            {status?.redirect_uri || "https://go-robo.vercel.app/api/auth/google/callback"}
          </span>
          <button
            type="button"
            onClick={handleCopyRedirectUri}
            className="shrink-0 inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[10px] font-sans font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            {copiedUri ? <CheckCircle2 className="size-3 text-emerald-300" /> : <Copy className="size-3" />}
            {copiedUri ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
            feedback.tone === "ok"
              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
              : "border-rose-500/35 bg-rose-500/15 text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 text-xs">
        <div>
          <label htmlFor={clientIdInput} className="mb-1 block font-medium text-white/75">
            Google Client ID
          </label>
          <input
            id={clientIdInput}
            type="text"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            placeholder="xxxx.apps.googleusercontent.com"
            className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 font-mono text-white placeholder:text-white/30 outline-none focus:border-cyan-400"
          />
        </div>

        <div>
          <label htmlFor={clientSecretInput} className="mb-1 block font-medium text-white/75">
            Google Client Secret{" "}
            {status?.has_client_secret && (
              <span className="text-emerald-300 font-normal">(saved — leave blank to keep)</span>
            )}
          </label>
          <input
            id={clientSecretInput}
            type="password"
            value={clientSecret}
            onChange={(e) => setClientSecret(e.target.value)}
            placeholder={status?.has_client_secret ? "•••••••••••• (already saved)" : "GOCSPX-..."}
            className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 font-mono text-white placeholder:text-white/30 outline-none focus:border-cyan-400"
          />
        </div>

        <div className="sm:col-span-2 flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-black hover:bg-cyan-300 disabled:opacity-50 transition cursor-pointer"
          >
            {saving ? <RefreshCw className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
            <span>{saving ? "Saving..." : "Save Google OAuth Settings"}</span>
          </button>

          {(status?.source === "database" || status?.source === "mixed") && (
            <button
              type="button"
              onClick={handleClear}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white/70 hover:bg-rose-500/20 hover:text-rose-200 transition cursor-pointer"
            >
              <Trash2 className="size-3.5" />
              <span>Clear DB Keys</span>
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
