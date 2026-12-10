"use client"

import { useCallback, useEffect, useState } from "react"
import {
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  UploadCloud,
} from "lucide-react"

interface ZohoStatusState {
  configured: boolean
  connected: boolean
  dc: string
  accountsUrl: string
  apiDomain: string
  missingVars: string[]
  webhookConfigured: boolean
  orgName?: string
  currency?: string
  country?: string
  error?: string
}

export function AdminZohoCrmTab() {
  const [status, setStatus] = useState<ZohoStatusState | null>(null)
  const [loading, setLoading] = useState(true)
  const [syncingOrders, setSyncingOrders] = useState(false)
  const [sendingTestLead, setSendingTestLead] = useState(false)
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const [testEmail, setTestEmail] = useState("")
  const [testPhone, setTestPhone] = useState("")

  const checkStatus = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/admin/zoho-crm", {
        credentials: "include",
        cache: "no-store",
      })
      const data = await res.json()
      if (res.ok && data) {
        setStatus(data as ZohoStatusState)
      }
    } catch {
      // handled cleanly by UI
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void checkStatus()
  }, [checkStatus])

  const copyValue = (key: string, val: string) => {
    navigator.clipboard.writeText(val).catch(() => {})
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1800)
  }

  const [syncOffset, setSyncOffset] = useState(0)

  const handleSyncOrders = async () => {
    setSyncingOrders(true)
    setActionMessage(null)
    let cursor: number | null = syncOffset
    let totalAttempted = 0
    let syncedCount = 0
    let failedCount = 0
    let totalEligible = 0
    const allErrors: string[] = []

    try {
      let pages = 0
      while (cursor !== null && pages < 10) {
        const res: Response = await fetch("/api/admin/zoho-crm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            action: "sync-orders",
            limit: 25,
            offset: cursor,
            onlyOngoing: true,
          }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          error?: string
          totalEligible?: number
          totalAttempted?: number
          syncedCount?: number
          failedCount?: number
          errors?: string[]
          nextOffset?: number | null
        }
        if (!res.ok) {
          setActionMessage(data.error || "Order sync failed.")
          return
        }
        totalEligible = Number(data.totalEligible ?? data.totalAttempted ?? 0)
        totalAttempted += Number(data.totalAttempted || 0)
        syncedCount += Number(data.syncedCount || 0)
        failedCount += Number(data.failedCount || 0)
        if (Array.isArray(data.errors)) {
          for (const err of data.errors as string[]) {
            if (allErrors.length < 5) allErrors.push(err)
          }
        }
        cursor = typeof data.nextOffset === "number" ? data.nextOffset : null
        pages += 1
      }

      setSyncOffset(cursor ?? 0)
      if (totalEligible === 0) {
        setActionMessage("No active ongoing orders found to sync.")
      } else {
        const remainingNote =
          cursor !== null ? ` · Click again to continue from order #${cursor + 1} of ${totalEligible}.` : "."
        const failedNote = failedCount
          ? ` (${failedCount} failed: ${allErrors.join("; ")})`
          : remainingNote
        setActionMessage(
          `Synced ${syncedCount} of ${totalAttempted} ongoing orders (out of ${totalEligible} active) to Zoho CRM Contacts & Deals${failedNote}`
        )
      }
    } catch {
      setActionMessage("Network error while syncing orders to Zoho CRM.")
    } finally {
      setSyncingOrders(false)
    }
  }

  const handleTestLead = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!testEmail.trim() && !testPhone.trim()) {
      setActionMessage("Enter a test email or phone number first.")
      return
    }
    setSendingTestLead(true)
    setActionMessage(null)
    try {
      const res = await fetch("/api/admin/zoho-crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "sync-lead",
          name: "Go RoBo CRM Test",
          email: testEmail.trim() || undefined,
          phone: testPhone.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (data.success) {
        setActionMessage(`Lead pushed to Zoho CRM (Record ID: ${data.result?.recordId || "ok"}).`)
      } else {
        setActionMessage(data.result?.error || data.error || "Lead test failed.")
      }
    } catch {
      setActionMessage("Failed to dispatch test lead to Zoho CRM.")
    } finally {
      setSendingTestLead(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Live Status Banner */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {status?.connected ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3 py-1 text-xs font-bold text-emerald-300">
                  <CheckCircle2 className="size-3.5" />
                  Connected to Zoho CRM ({status.orgName || status.dc.toUpperCase()})
                </span>
              ) : status?.configured ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-500/40 px-3 py-1 text-xs font-bold text-amber-300">
                  <ShieldAlert className="size-3.5" />
                  Configured — OAuth Verification Pending
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 border border-red-500/35 px-3 py-1 text-xs font-bold text-red-300">
                  <ShieldAlert className="size-3.5" />
                  Setup Needed — Add Zoho OAuth Env Variables
                </span>
              )}
              {status && (
                <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-mono text-white/60">
                  DC: .{status.dc} ({status.apiDomain})
                </span>
              )}
            </div>
            <p className="text-xs text-white/60 pt-1">
              Automatically pushes Leads (Chatbot inquiries, Quotes, AI Estimates, Callback requests, Subscribers) and Orders (Contacts + Deals pipeline stages) to Zoho CRM v8.
            </p>
            {status?.error && (
              <p className="text-xs text-amber-300 font-mono pt-1">{status.error}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void checkStatus()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Re-check</span>
            </button>
            <button
              type="button"
              onClick={handleSyncOrders}
              disabled={syncingOrders || !status?.connected}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
            >
              <UploadCloud className="size-3.5" />
              <span>
                {syncingOrders
                  ? "Syncing..."
                  : syncOffset > 0
                    ? `Sync Next Ongoing Orders (#${syncOffset + 1}+)`
                    : "Sync Ongoing Orders"}
              </span>
            </button>
          </div>
        </div>

        {actionMessage && (
          <div className="mt-4 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-200 font-mono">
            {actionMessage}
          </div>
        )}
      </div>

      {/* Sync Mapping Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            1. Leads Module
          </h3>
          <p className="text-xs text-white/70 leading-relaxed">
            Upserts by Email/Phone from Email Inquiries, Quotations (`/api/quote`), AI Estimates, Voice Callbacks, and Marketing Signups.
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400">
            2. Contacts Module
          </h3>
          <p className="text-xs text-white/70 leading-relaxed">
            Upserts verified customers on Phone OTP login and Checkout with delivery street &amp; phone metadata.
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-violet-400">
            3. Deals Pipeline
          </h3>
          <p className="text-xs text-white/70 leading-relaxed">
            Tracks every Order (`GRB-XXXX`), ₹ subtotal, item breakdown, and advances Deal Stage (`Qualification` → `Closed Won` / `Closed Lost`) on dispatch updates.
          </p>
        </div>
      </div>

      {/* Test Lead Form & Self-Client Setup Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleTestLead}
          className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Sparkles className="size-4 text-emerald-400" />
            <span>Push Test Lead to Zoho CRM</span>
          </div>
          <p className="text-xs text-white/60">
            Verifies write permissions with a create-only call to `/crm/v8/Leads` (never overwrites existing customer Leads).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="test@example.com"
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/30"
            />
            <input
              type="tel"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/30"
            />
          </div>
          <button
            type="submit"
            disabled={sendingTestLead || !status?.connected}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
          >
            <Send className="size-3.5" />
            <span>{sendingTestLead ? "Sending..." : "Send Test Lead"}</span>
          </button>
        </form>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white">Zoho API Console Setup Steps</span>
            <a
              href="https://api-console.zoho.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
            >
              <span>Zoho API Console</span>
              <ExternalLink className="size-3" />
            </a>
          </div>
          <ol className="list-decimal list-inside space-y-1.5 text-xs text-white/75">
            <li>Create a <strong>Self Client</strong> in Zoho API Console (India `.in` or your account region).</li>
            <li>Generate a Grant Token with scope:</li>
          </ol>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-black/50 border border-white/10 px-3 py-2 font-mono text-[11px] text-emerald-300">
            <span className="truncate">ZohoCRM.modules.ALL,ZohoCRM.org.READ</span>
            <button
              type="button"
              onClick={() => copyValue("scope", "ZohoCRM.modules.ALL,ZohoCRM.org.READ")}
              className="text-white/60 hover:text-white cursor-pointer shrink-0"
              aria-label="Copy Zoho CRM OAuth scope"
            >
              {copiedKey === "scope" ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
            </button>
          </div>
          <p className="text-[11px] text-white/60">
            Exchange the code once for a refresh token, then set{" "}
            <code className="text-white/90">ZOHO_CLIENT_ID</code>,{" "}
            <code className="text-white/90">ZOHO_CLIENT_SECRET</code>,{" "}
            <code className="text-white/90">ZOHO_REFRESH_TOKEN</code>, and{" "}
            <code className="text-white/90">ZOHO_DC=in</code> in Vercel Environment Variables.
          </p>
        </div>
      </div>
    </div>
  )
}
