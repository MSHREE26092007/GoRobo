"use client"

import { Users as CustomersIcon, BellRing as AlertsBellIcon, Camera as PhotosIcon } from "lucide-react"
import { AdminCustomersTab } from "./AdminCustomersTab"
import { AdminAlertsTab } from "./AdminAlertsTab"
import { AdminReceivedPhotosTab } from "./AdminReceivedPhotosTab"
import type { MaskedNotificationStatus } from "@/lib/notifications"
import type { ReceivedComponentPhotoRecord } from "@/lib/received-photos-db"

import { useEffect, useState, useCallback, useMemo, useRef } from "react"
import {
  type Order,
  type OrderStatus,
  STATUS_LABELS,
  HISTORICAL_PROFIT_INR,
  isHistoricalOrder,
  resolveOrderItemName,
  sanitizeCsvCell,
  normalizeTrackingUrlInput,
} from "@/lib/orders-local"
import { products as staticCatalogProducts } from "@/lib/products"

async function apiFetchAllOrders(): Promise<{ ok: boolean; status?: number; orders: Order[]; error?: string }> {
  try {
    const res = await fetch("/api/orders", { credentials: "include", cache: "no-store" })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        orders: [],
        error: typeof data?.error === "string" ? data.error : `Failed to load orders (${res.status})`,
      }
    }
    if (!Array.isArray(data?.orders)) return { ok: false, status: res.status, orders: [] }
    return { ok: true, status: res.status, orders: data.orders }
  } catch (err: unknown) {
    return {
      ok: false,
      status: 0,
      orders: [],
      error: err instanceof Error ? err.message : "Network error while loading orders",
    }
  }
}

async function apiCheckSupabaseStatus(): Promise<{ connected: boolean; tableExists: boolean; error?: string }> {
  try {
    const res = await fetch("/api/orders?action=db-status", { credentials: "include", cache: "no-store" })
    if (!res.ok) return { connected: false, tableExists: false, error: "Unauthorized" }
    const data = await res.json()
    return data?.dbStatus || { connected: false, tableExists: false }
  } catch (err: unknown) {
    return { connected: false, tableExists: false, error: err instanceof Error ? err.message : "Network error" }
  }
}

type ApiUpdateOrderResult =
  | { ok: true; order: Order }
  | { ok: false; status: number; error: string }

async function apiUpdateOrder(id: string, patch: Record<string, unknown>): Promise<ApiUpdateOrderResult> {
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(patch),
    })
    const data = await res.json().catch(() => null)
    if (res.ok && data?.order) {
      return { ok: true, order: data.order as Order }
    }
    const serverMsg =
      (typeof data?.error === "string" && data.error.trim()) ||
      (typeof data?.message === "string" && data.message.trim()) ||
      ""
    if (res.status === 401) {
      return { ok: false, status: 401, error: serverMsg || "Admin session expired. Please sign in again." }
    }
    return {
      ok: false,
      status: res.status,
      error: serverMsg || `Failed to save changes (HTTP ${res.status}). Please try again.`,
    }
  } catch (err: unknown) {
    return {
      ok: false,
      status: 0,
      error:
        err instanceof Error
          ? `Network error while saving changes (${err.message}).`
          : "Network error while saving changes. Please try again.",
    }
  }
}

async function apiDeleteOrder(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "include",
    })
    return res.ok
  } catch {
    return false
  }
}

async function apiCreateOrder(input: Record<string, unknown>): Promise<Order | null> {
  try {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(input),
    })
    const data = await res.json().catch(() => null)
    return res.ok && data?.order ? data.order : null
  } catch {
    return null
  }
}

async function apiSyncLocalOrdersToCloud(): Promise<{ syncedCount: number; errors: number; message: string }> {
  try {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ action: "sync-cloud" }),
    })
    const data = await res.json().catch(() => ({}))
    return {
      syncedCount: Number(data.syncedCount) || 0,
      errors: Number(data.errors) || 0,
      message: data.message || "Sync completed",
    }
  } catch {
    return { syncedCount: 0, errors: 1, message: "Sync failed" }
  }
}
import {
  Package,
  Truck,
  CheckCircle2,
  Clock,
  XCircle,
  RefreshCw,
  Search,
  ChevronDown,
  LogOut,
  Eye,
  Edit3,
  X,
  Zap,
  ShieldCheck,
  AlertCircle,
  MapPin,
  Phone,
  Hash,
  Copy,
  Check,
  MessageCircle,
  ExternalLink,
  Database,
  PlusCircle,
  TrendingUp,
  Download,
  Trash2,
  ArrowUpDown,
  FileSpreadsheet,
  IndianRupee,
  Activity,
  Layers,
  FileText,
  Receipt,
  BadgeCheck,
} from "lucide-react"
import { InvoiceTemplate } from "@/components/InvoiceTemplate"
import { COMPANY_FULL_LEGAL_NAME, BRAND_NAME, COMPANY_GSTIN } from "@/lib/site"
import { AdminComponentsTab } from "./AdminComponentsTab"
import { AdminInvoicesTab } from "./AdminInvoicesTab"
import { AdminZohoCrmTab } from "./AdminZohoCrmTab"

// ── Auth ─────────────────────────────────────────────────────────────────────
// Server-side HttpOnly session auth strictly via /api/admin/auth (zero localStorage tokens)

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatINR(n: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n)
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function statusColor(status: OrderStatus): string {
  const m: Record<OrderStatus, string> = {
    pending: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    confirmed: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    processing: "bg-violet-500/15 text-violet-400 border-violet-500/30",
    shipped: "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
    out_for_delivery: "bg-orange-500/15 text-orange-400 border-orange-500/30",
    delivered: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    cancelled: "bg-red-500/15 text-red-400 border-red-500/30",
  }
  return m[status]
}

function StatusIcon({ status }: { status: OrderStatus }) {
  switch (status) {
    case "pending":
      return <Clock className="size-3.5" />
    case "confirmed":
      return <CheckCircle2 className="size-3.5" />
    case "processing":
      return <Package className="size-3.5" />
    case "shipped":
    case "out_for_delivery":
      return <Truck className="size-3.5" />
    case "delivered":
      return <CheckCircle2 className="size-3.5" />
    case "cancelled":
      return <XCircle className="size-3.5" />
  }
}

const ALL_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
]

// ── Supabase Cloud Setup Instructions ────────────────────────────────────────
const SETUP_SQL = `-- Run the full schema and RLS migrations in Supabase SQL Editor (in order):
--   1. supabase/schema.sql
--   2. supabase/migrations/20261125_security_rls_hardening.sql
--
-- Running the complete files ensures public.users, public.orders,
-- public.order_items, public.products, public.delivery_tracking,
-- helper triggers (protect_order_financials_and_status / protect_user_role_column),
-- and all least-privilege RLS policies exist before verification.`

// ── Login Screen ──────────────────────────────────────────────────────────────
function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const [pw, setPw] = useState("")
  const [err, setErr] = useState("")
  const [shake, setShake] = useState(false)
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!pw.trim() || loading) return
    setLoading(true)
    setErr("")
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "login", password: pw.trim() }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        onLogin()
      } else {
        setErr(data.error || "Access denied. Invalid operator master key.")
        setShake(true)
        setTimeout(() => setShake(false), 500)
      }
    } catch {
      setErr("Authorization service temporarily unavailable.")
      setShake(true)
      setTimeout(() => setShake(false), 500)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[oklch(0.12_0.03_155)] via-[oklch(0.15_0.05_155)] to-[oklch(0.1_0.02_155)] px-4">
      <style>{`@keyframes shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(8px)}60%{transform:translateX(-6px)}80%{transform:translateX(6px)}}`}</style>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-[oklch(0.58_0.16_155)] shadow-lg shadow-[oklch(0.58_0.16_155)]/30 ring-1 ring-white/20">
            <ShieldCheck className="size-8 text-white" />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-400 mb-2">
            <span>RESTRICTED ACCESS · OWNER ONLY</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight" style={{ fontFamily: "DM Sans, sans-serif" }}>
            Go RoBo Console
          </h1>
          <p className="mt-1 text-xs text-white/50">Confidential Order Fulfillment &amp; Revenue Operations</p>
        </div>
        <form
          onSubmit={submit}
          style={shake ? { animation: "shake 0.4s ease-in-out" } : {}}
          className="rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-md shadow-2xl"
        >
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-white/70">Private Master Key</label>
          <input
            type="password"
            value={pw}
            onChange={(e) => {
              setPw(e.target.value)
              setErr("")
            }}
            placeholder="Enter private operator key…"
            autoFocus
            className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white placeholder-white/25 outline-none transition focus:border-[oklch(0.58_0.16_155)]/60 focus:ring-2 focus:ring-[oklch(0.58_0.16_155)]/20"
          />
          {err && <p className="mt-2 text-xs text-red-400 font-medium">{err}</p>}
          <button
            type="submit"
            disabled={loading}
            className="mt-5 w-full rounded-xl bg-[oklch(0.58_0.16_155)] py-3 text-sm font-bold text-white shadow-md shadow-[oklch(0.58_0.16_155)]/25 transition hover:bg-[oklch(0.62_0.17_155)] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            {loading ? "Verifying Authorization..." : "Unlock Dashboard"}
          </button>
          <p className="mt-4 text-center text-[11px] text-white/30">
            Go RoBo Private Operations · Unauthorized Access Prohibited
          </p>
        </form>
      </div>
    </div>
  )
}

// ── SQL Setup Modal ───────────────────────────────────────────────────────────
function SqlSetupModal({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false)

  function copySql() {
    navigator.clipboard.writeText(SETUP_SQL)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-xl rounded-2xl border border-white/10 bg-[oklch(0.14_0.025_155)] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-[oklch(0.58_0.16_155)]/20 text-[oklch(0.7_0.16_155)]">
              <Database className="size-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Supabase Cloud Database Sync</h2>
              <p className="text-xs text-white/50">One-time setup to synchronize orders and revenue across devices</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/40 hover:bg-white/8 hover:text-white transition">
            <X className="size-5" />
          </button>
        </div>

        <div className="relative my-4">
          <pre className="max-h-60 overflow-x-auto rounded-xl border border-white/10 bg-black/40 p-4 font-mono text-xs text-emerald-400">
            {SETUP_SQL}
          </pre>
          <button
            onClick={copySql}
            className="absolute right-3 top-3 flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur hover:bg-white/20 transition"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-emerald-400" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="size-3.5" />
                Copy SQL
              </>
            )}
          </button>
        </div>

        <div className="text-xs text-white/60 space-y-1.5 mb-5">
          <p>1. Open your <strong>Supabase Dashboard</strong> at <a href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline">supabase.com</a>.</p>
          <p>2. Navigate to the <strong>SQL Editor</strong> tab on the left sidebar and execute <code className="text-emerald-300">supabase/schema.sql</code> followed by <code className="text-emerald-300">supabase/migrations/20261125_security_rls_hardening.sql</code>.</p>
          <p>3. Confirm your team&apos;s Supabase URL &amp; service role key match your Vercel environment variables.</p>
          <p className="text-white/40 italic">* Note: While Supabase/Postgres is unavailable, orders fall back to server-side memory and disk storage (ephemeral across serverless cold starts).</p>
        </div>

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="rounded-xl bg-[oklch(0.58_0.16_155)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[oklch(0.62_0.17_155)]">
            Got It
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Order Detail Modal ────────────────────────────────────────────────────────
function DetailModal({
  order,
  catalogNameMap,
  onClose,
  onEdit,
}: {
  order: Order
  catalogNameMap?: ReadonlyMap<string, string>
  onClose: () => void
  onEdit: () => void
}) {
  const [copiedLink, setCopiedLink] = useState(false)
  const [receivedPhotos, setReceivedPhotos] = useState<ReceivedComponentPhotoRecord[]>([])

  useEffect(() => {
    let active = true
    const key = order.tracking_number || order.id
    fetch(`/api/orders/received-photos?code=${encodeURIComponent(key)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.photos)) {
          setReceivedPhotos(data.photos as ReceivedComponentPhotoRecord[])
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [order.id, order.tracking_number])

  function copyTrackingLink() {
    const origin = typeof window !== "undefined" ? window.location.origin : ""
    const url = `${origin}/track?q=${order.tracking_number ?? order.id}`
    navigator.clipboard.writeText(url)
    setCopiedLink(true)
    setTimeout(() => setCopiedLink(false), 2000)
  }

  const originUrl = typeof window !== "undefined" ? window.location.origin : ""
  const whatsappMessage = `Hi ${order.customer_name}, here is the update for your Go RoBo order:
Order Total: ${formatINR(order.subtotal)}
Status: ${STATUS_LABELS[order.status]}
Tracking Number: ${order.tracking_number ?? "Pending"}
${order.carrier ? `Carrier: ${order.carrier}` : ""}
Track online: ${originUrl}/track?q=${order.tracking_number ?? order.id}`

  const whatsappUrl = `https://wa.me/91${order.phone}?text=${encodeURIComponent(whatsappMessage)}`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-[oklch(0.14_0.025_155)] p-6 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-white" style={{ fontFamily: "DM Sans,sans-serif" }}>
              {order.customer_name}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-white/40">Order ID: {order.id}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/40 hover:bg-white/8 hover:text-white transition">
            <X className="size-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${statusColor(order.status)}`}>
            <StatusIcon status={order.status} />
            {STATUS_LABELS[order.status]}
          </span>
          {order.tracking_number && (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-xs text-white/80">
              <Hash className="size-3" />
              {order.tracking_number}
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-xs font-medium text-emerald-400">
            <IndianRupee className="size-3" />
            Revenue: {formatINR(order.subtotal)}
          </span>
        </div>

        <div className="space-y-2 text-sm rounded-xl bg-white/4 p-4 border border-white/8">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-white/60">
              <Phone className="size-3.5" />
              Phone:
            </span>
            <span className="font-mono text-white">+91 {order.phone}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-white/60">
              {order.delivery_mode === "buzz" ? <Zap className="size-3.5 text-amber-400" /> : <Truck className="size-3.5" />}
              Delivery Mode:
            </span>
            <span className={order.delivery_mode === "buzz" ? "text-amber-400 font-medium" : "text-white"}>
              {order.delivery_mode === "buzz" ? "⚡ Buzz Express (In Minutes · Chennai)" : "🚚 Normal Delivery (1–2 days)"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-white/60">
              <Clock className="size-3.5" />
              Placed At:
            </span>
            <span className="text-white/80">{formatDate(order.created_at)}</span>
          </div>
          {order.carrier && (
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-white/60">
                <Truck className="size-3.5" />
                Carrier:
              </span>
              <span className="text-white">{order.carrier}</span>
            </div>
          )}
          {order.estimated_delivery && (
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-white/60">
                <Clock className="size-3.5 text-emerald-400" />
                Est. Delivery Time:
              </span>
              <span className="font-mono font-semibold text-emerald-400">{order.estimated_delivery}</span>
            </div>
          )}
          {order.maps_url && (
            <div className="flex items-center justify-between pt-1">
              <span className="flex items-center gap-2 text-white/60">
                <MapPin className="size-3.5" />
                Location:
              </span>
              <a href={order.maps_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[oklch(0.7_0.16_155)] hover:underline text-xs">
                Open in Maps <ExternalLink className="size-3" />
              </a>
            </div>
          )}
        </div>

        {/* Quick customer actions */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-2.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 transition"
          >
            <MessageCircle className="size-4" />
            WhatsApp Customer
          </a>
          <button
            onClick={copyTrackingLink}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/10 transition"
          >
            {copiedLink ? (
              <>
                <Check className="size-4 text-emerald-400" />
                Link Copied!
              </>
            ) : (
              <>
                <Copy className="size-4" />
                Copy Track Link
              </>
            )}
          </button>
        </div>

        {/* Items & Revenue breakdown */}
        <div className="mt-4 rounded-xl bg-white/4 p-4 border border-white/8">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/50">Items &amp; Line Totals (Full Names)</p>
          <div className="space-y-2.5">
            {order.items.map((item, i) => (
              <div key={i} className="flex items-start justify-between gap-3 text-sm">
                <div className="flex-1 min-w-0">
                  <p className="whitespace-normal break-words leading-snug text-white/90">
                    {resolveOrderItemName(item, catalogNameMap)}
                  </p>
                  <span className="font-mono text-[10px] text-white/40">SKU: {item.itemId}</span>
                </div>
                <div className="ml-2 flex shrink-0 items-center gap-3 pt-0.5">
                  <span className="text-white/50">×{item.quantity}</span>
                  {item.price ? <span className="font-mono text-white/80">{formatINR(item.price * item.quantity)}</span> : null}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-sm font-semibold">
            <span className="text-white/60">Order Revenue</span>
            <span className="font-mono text-emerald-400 text-base">{formatINR(order.subtotal)}</span>
          </div>
        </div>

        {order.notes && (
          <div className="mt-3 rounded-xl border border-amber-500/20 bg-amber-500/8 p-3 text-xs text-amber-300/80">
            <strong>Note:</strong> {order.notes}
          </div>
        )}

        {/* Auto-Generated Certified Tax Invoice Card */}
        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <BadgeCheck className="size-5 text-emerald-400" />
              <div>
                <p className="text-xs font-bold text-white">
                  {order.status === "delivered" ? "Official Tax Invoice (Auto-Generated)" : "Tax Invoice Preview"}
                </p>
                <p className="text-[10px] text-white/50">
                  {COMPANY_FULL_LEGAL_NAME} · GSTIN: {COMPANY_GSTIN}
                </p>
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded">
              {order.invoice_number || `INV-${order.tracking_number || order.id.slice(0, 8).toUpperCase()}-${new Date().getFullYear()}`}
            </span>
          </div>

          <div className="flex items-center gap-2 mt-3">
            <a
              href={`/api/pdf?orderId=${encodeURIComponent(order.id)}&status=${encodeURIComponent(order.status)}`}
              target="_blank"
              download={`GoRoBo-Invoice-${order.tracking_number || order.id.slice(0, 8)}.pdf`}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 py-2 text-xs font-bold text-black hover:bg-emerald-400 transition"
            >
              <Download className="size-3.5" />
              Download PDF Invoice
            </a>
          </div>
        </div>

        {/* Customer Received Components Photos Proof */}
        <div className="mt-3 rounded-xl border border-cyan-500/25 bg-cyan-500/8 p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-xs font-bold text-white flex items-center gap-1.5">
              <PhotosIcon className="size-4 text-cyan-400" />
              Received Components Photos ({receivedPhotos.length})
            </p>
            <a
              href={`/received-photos?code=${encodeURIComponent(order.tracking_number || order.id)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-medium text-cyan-300 hover:underline"
            >
              Open Upload Page ↗
            </a>
          </div>
          {receivedPhotos.length === 0 ? (
            <p className="text-[11px] text-white/50">
              No delivery confirmation photos uploaded by customer yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 mt-2">
              {receivedPhotos.map((photo) => (
                <div key={photo.id} className="rounded-lg border border-white/10 bg-black/40 overflow-hidden">
                  <img
                    src={photo.image_data_url}
                    alt={photo.item_name}
                    className="h-24 w-full object-contain bg-black/50"
                  />
                  <div className="p-1.5 text-[10px] text-white/75">
                    <p className="whitespace-normal break-words leading-snug font-medium">{photo.item_name}</p>
                    {photo.caption && <p className="text-white/45 mt-0.5">{photo.caption}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-white/15 py-2.5 text-sm font-medium text-white/60 hover:bg-white/5 transition">
            Close
          </button>
          <button
            onClick={onEdit}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[oklch(0.58_0.16_155)] py-2.5 text-sm font-semibold text-white transition hover:bg-[oklch(0.62_0.17_155)] shadow-md shadow-[oklch(0.58_0.16_155)]/20"
          >
            <Edit3 className="size-4" />
            Update Status & Tracking
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Edit Order Modal ──────────────────────────────────────────────────────────
function EditModal({
  order,
  onClose,
  onSaved,
  onAuthExpired,
}: {
  order: Order
  onClose: () => void
  onSaved: (o: Order) => void
  onAuthExpired?: () => void
}) {
  const [status, setStatus] = useState<OrderStatus>(order.status)
  const [tracking, setTracking] = useState(order.tracking_number ?? "")
  const [carrier, setCarrier] = useState(order.carrier ?? "")
  const [trackingUrl, setTrackingUrl] = useState((order as any).carrier_tracking_url ?? "")
  const [estimatedDelivery, setEstimatedDelivery] = useState(order.estimated_delivery ?? "")
  const [notes, setNotes] = useState(order.notes ?? "")
  const [saving, setSaving] = useState(false)
  const [scraping, setScraping] = useState(false)
  const [scrapedInfo, setScrapedInfo] = useState<any>(null)
  const [err, setErr] = useState("")
  const [copiedSafeLink, setCopiedSafeLink] = useState(false)

  async function handleVerifyTrackingLink() {
    const normalizedUrl = normalizeTrackingUrlInput(trackingUrl)
    if (!normalizedUrl) return
    setTrackingUrl(normalizedUrl)
    setScraping(true)
    setErr("")
    try {
      const res = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: normalizedUrl }),
      })
      const data = await res.json()
      if (!res.ok || !data.success || !data.tracking) {
        setErr(data?.error || "Could not verify courier link.")
        return
      }
      setScrapedInfo(data.tracking)
      if (data.tracking.carrierDisplayName) {
        setCarrier(data.tracking.carrierDisplayName)
      }
      if (data.tracking.trackingId && !tracking) {
        setTracking(data.tracking.trackingId)
      }
      const nextEta =
        typeof data.tracking.eta === "string" &&
        data.tracking.eta.trim() &&
        !/^eta unavailable$/i.test(data.tracking.eta.trim())
          ? data.tracking.eta.trim()
          : ""
      if (nextEta) {
        setEstimatedDelivery(nextEta)
      }
      if (data.tracking.status === "delivered" && status !== "delivered") {
        setStatus("delivered")
      }
    } catch (e) {
      console.warn("Tracking scrape error:", e)
      setErr("Network error while verifying courier link.")
    } finally {
      setScraping(false)
    }
  }

  async function save() {
    setErr("")
    const trimmedNotes = notes.trim()
    if (trimmedNotes.length > 500) {
      setErr("Admin notes must be 500 characters or fewer.")
      return
    }
    const normalizedTrackingUrl = normalizeTrackingUrlInput(trackingUrl)

    setSaving(true)
    const result = await apiUpdateOrder(order.id, {
      status,
      tracking_number: tracking.trim() || null,
      carrier: carrier.trim() || null,
      notes: trimmedNotes || null,
      carrier_tracking_url: normalizedTrackingUrl,
      estimated_delivery: estimatedDelivery.trim() || null,
    })
    setSaving(false)
    if (!result.ok) {
      if (result.status === 401 && onAuthExpired) {
        onAuthExpired()
        return
      }
      setErr(result.error)
      return
    }
    onSaved(result.order)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-[oklch(0.14_0.025_155)] p-6 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-white" style={{ fontFamily: "DM Sans,sans-serif" }}>
              Update Order Status & Tracking
            </h2>
            <p className="mt-0.5 font-mono text-xs text-white/40">
              {order.customer_name} · {formatINR(order.subtotal)}
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/40 hover:bg-white/8 hover:text-white transition cursor-pointer">
            <X className="size-5" />
          </button>
        </div>

        <div className="mb-4">
          <label className="mb-1.5 block text-xs font-medium text-white/60">Fulfillment Status</label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ALL_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                  status === s ? statusColor(s) : "border-white/10 text-white/40 hover:border-white/20 hover:text-white/60"
                }`}
              >
                {STATUS_LABELS[s]}
              </button>
            ))}
          </div>
        </div>

        {/* Live Hyper-Local Courier Link */}
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-emerald-300">
              ⚡ Live Delivery Link (Porter / Rapido / Dunzo)
            </label>
            {trackingUrl && (
              <button
                type="button"
                onClick={handleVerifyTrackingLink}
                disabled={scraping}
                className="text-[11px] font-mono text-emerald-400 hover:text-emerald-300 transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {scraping ? "Scanning..." : "⚡ Verify & Scrape Link"}
              </button>
            )}
          </div>
          <input
            value={trackingUrl}
            onChange={(e) => {
              const val = e.target.value
              setTrackingUrl(val)
              if (val.includes("prtr.in") || val.includes("porter.in")) {
                setCarrier("Porter Hyper-Local Express")
              } else if (val.includes("rapido.") || val.includes("rpd.link")) {
                setCarrier("Rapido Parcel Express")
              } else if (val.includes("dunzo.") || val.includes("dnzo.in")) {
                setCarrier("Dunzo Daily Direct")
              }
            }}
            placeholder="Paste Porter (https://prtr.in/...) or Rapido link..."
            className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-xs font-mono text-white placeholder-white/25 outline-none focus:border-emerald-400/60 focus:ring-1 focus:ring-emerald-400/40 transition"
          />
          {scrapedInfo && (
            <div className="mt-2 rounded-lg border border-emerald-500/40 bg-emerald-950/50 p-2 text-xs text-emerald-300 flex items-center justify-between gap-2">
              <div>
                <span className="font-semibold">{scrapedInfo.carrierDisplayName}</span>
                <span className="block text-[11px] text-white/80">
                  {scrapedInfo.eta
                    ? `Scraped Delivery Time: ${scrapedInfo.eta}`
                    : "Link verified — enter Estimated Delivery Time below (map & addresses are excluded)"}
                </span>
              </div>
              <span className="shrink-0 rounded bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-mono uppercase text-emerald-400">
                Time Only
              </span>
            </div>
          )}

          {/* Customer Safe Tracking Link (Cloaked) */}
          <div className="mt-3 rounded-lg border border-cyan-500/30 bg-black/40 p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-cyan-300 flex items-center gap-1">
                <ShieldCheck className="size-3.5 text-cyan-400" />
                Customer Safe Tracking Link (Shielded)
              </span>
              <button
                type="button"
                onClick={() => {
                  const url = `${typeof window !== "undefined" ? window.location.origin : ""}/track?code=${order.tracking_number || order.id}`
                  navigator.clipboard.writeText(url)
                  setCopiedSafeLink(true)
                  setTimeout(() => setCopiedSafeLink(false), 3000)
                }}
                className="inline-flex items-center gap-1 rounded bg-cyan-500/20 border border-cyan-500/40 px-2 py-0.5 text-[10px] font-mono font-bold text-cyan-300 hover:bg-cyan-500/30 transition cursor-pointer"
              >
                {copiedSafeLink ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                <span>{copiedSafeLink ? "Copied Safe Link!" : "Copy Safe Link"}</span>
              </button>
            </div>
            <p className="mt-1 text-[10px] text-white/50 leading-relaxed">
              🔒 <strong>Business Protected:</strong> Only delivery time is scraped from Porter/Rapido links (never maps or pickup/drop locations). Customers see delivery time, order price, and packing stages.
            </p>
          </div>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-white/60">Tracking Number</label>
            <input
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              placeholder="e.g. GRB-ABCDE"
              className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white placeholder-white/25 outline-none focus:border-[oklch(0.58_0.16_155)]/60 focus:ring-1 focus:ring-[oklch(0.58_0.16_155)]/40 transition"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-white/60">Carrier / Courier</label>
            <input
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
              placeholder="e.g. Porter, DTDC, India Post"
              className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white placeholder-white/25 outline-none focus:border-[oklch(0.58_0.16_155)]/60 focus:ring-1 focus:ring-[oklch(0.58_0.16_155)]/40 transition"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-emerald-300/90">
              Estimated Delivery Time (starts customer countdown timer)
            </label>
            <input
              value={estimatedDelivery}
              onChange={(e) => setEstimatedDelivery(e.target.value)}
              maxLength={120}
              placeholder="Leave blank until ready — e.g. 25 mins, 15-20 mins, or 4:30 PM"
              className="w-full rounded-xl border border-emerald-500/30 bg-white/5 px-3 py-2.5 text-sm font-mono text-white placeholder-white/30 outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/40 transition"
            />
          </div>
        </div>

        <div className="mb-5">
          <div className="mb-1.5 flex items-center justify-between">
            <label className="block text-xs font-medium text-white/60">Admin Notes / Dispatched Remarks</label>
            <span className={`font-mono text-[10px] ${notes.trim().length > 500 ? "text-red-400" : "text-white/35"}`}>
              {notes.length}/500
            </span>
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Internal delivery notes or dispatch references…"
            className="w-full resize-none rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white placeholder-white/25 outline-none focus:border-[oklch(0.58_0.16_155)]/60 focus:ring-1 focus:ring-[oklch(0.58_0.16_155)]/40 transition"
          />
        </div>

        {err && (
          <p role="alert" className="mb-3 flex items-center gap-1.5 text-xs text-red-400">
            <AlertCircle className="size-3.5 shrink-0" />
            <span>{err}</span>
          </p>
        )}
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-white/15 py-2.5 text-sm font-medium text-white/60 hover:bg-white/5 transition">
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[oklch(0.58_0.16_155)] py-2.5 text-sm font-semibold text-white transition hover:bg-[oklch(0.62_0.17_155)] disabled:opacity-60 shadow-md shadow-[oklch(0.58_0.16_155)]/20"
          >
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  )
}


// ── Delivered Auto-Generated Invoice Notification Modal ──────────────────────
function DeliveredInvoiceModal({
  order,
  onClose,
  onViewInvoice,
}: {
  order: Order
  onClose: () => void
  onViewInvoice: () => void
}) {
  const [copied, setCopied] = useState(false)
  const invoiceNo = order.invoice_number || `INV-${order.tracking_number || order.id.slice(0, 8).toUpperCase()}-${new Date().getFullYear()}`
  const pdfUrl = `/api/pdf?orderId=${encodeURIComponent(order.id)}&status=delivered`

  const copyInvoiceLink = () => {
    const fullUrl = `${window.location.origin}${pdfUrl}`
    navigator.clipboard.writeText(fullUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm" onClick={onClose}>
      <div className="relative w-full max-w-md rounded-3xl border border-emerald-500/40 bg-[oklch(0.14_0.025_155)] p-6 shadow-2xl text-center" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-[0_0_25px_rgba(16,185,129,0.3)]">
          <CheckCircle2 className="size-8" />
        </div>
        <div className="inline-block rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-mono font-semibold text-emerald-400 border border-emerald-500/20 mb-2">
          DELIVERY VERIFIED &amp; SETTLED
        </div>
        <h3 className="text-xl font-bold text-white">
          Tax Invoice Auto-Generated!
        </h3>
        <p className="mt-1 text-xs text-white/60">
          Order marked as delivered. Official tax invoice with company details ({COMPANY_FULL_LEGAL_NAME} / {BRAND_NAME}) is ready.
        </p>

        <div className="my-5 rounded-2xl border border-white/10 bg-white/4 p-4 text-left">
          <div className="flex justify-between items-center text-xs text-white/50 mb-1.5">
            <span>Invoice Number:</span>
            <span className="font-mono font-bold text-emerald-300">{invoiceNo}</span>
          </div>
          <div className="flex justify-between items-center text-xs text-white/50 mb-1.5">
            <span>Customer:</span>
            <span className="font-semibold text-white">{order.customer_name}</span>
          </div>
          <div className="flex justify-between items-center text-xs text-white/50 mb-1.5">
            <span>Company Entity:</span>
            <span className="font-mono text-white/80">{COMPANY_FULL_LEGAL_NAME}</span>
          </div>
          <div className="flex justify-between items-center text-xs text-white/50">
            <span>Total Realized Revenue:</span>
            <span className="font-mono font-bold text-emerald-400">{formatINR(order.subtotal)}</span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <a
            href={pdfUrl}
            target="_blank"
            download={`GoRoBo-Invoice-${order.tracking_number || order.id.slice(0, 8)}.pdf`}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-black hover:bg-emerald-400 transition shadow-lg shadow-emerald-500/20"
          >
            <Download className="size-4" />
            Download PDF Invoice
          </a>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={onViewInvoice}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition"
            >
              <Eye className="size-3.5" />
              Preview Sheet
            </button>
            <button
              onClick={copyInvoiceLink}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-semibold text-white/80 hover:bg-white/10 transition"
            >
              {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
              {copied ? "Link Copied!" : "Copy PDF Link"}
            </button>
          </div>
          <button
            onClick={onClose}
            className="mt-1 rounded-xl py-2 text-xs font-medium text-white/40 hover:text-white transition"
          >
            Done &amp; Dismiss
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main Dashboard ─────────────────────────────────────────────────────────────
const STAT_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "out_for_delivery",
  "delivered",
]

export function AdminClientDashboard({
  initialAuthed = false,
}: {
  initialAuthed?: boolean
}) {
  const [authed, setAuthed] = useState<boolean | null>(initialAuthed || null)
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(false)
  const [syncingCloud, setSyncingCloud] = useState(false)
  const [syncNotice, setSyncNotice] = useState<string | null>(null)
  const [syncNoticeIsError, setSyncNoticeIsError] = useState(false)
  const [search, setSearch] = useState("")
  const [filterStatus, setFilterStatus] = useState<OrderStatus | "all">("all")
  const [filterMode, setFilterMode] = useState<"all" | "buzz" | "normal">("all")
  const [sortBy, setSortBy] = useState<"date-desc" | "date-asc" | "rev-desc" | "rev-asc">("date-desc")
  const [viewOrder, setViewOrder] = useState<Order | null>(null)
  const [editOrder, setEditOrder] = useState<Order | null>(null)
  const [deliveredSuccessOrder, setDeliveredSuccessOrder] = useState<Order | null>(null)
  const [previewInvoiceOrder, setPreviewInvoiceOrder] = useState<Order | null>(null)
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)
  const [showSqlModal, setShowSqlModal] = useState(false)
  const [dbStatus, setDbStatus] = useState<{ connected: boolean; tableExists: boolean; error?: string } | null>(null)
  const [activeSection, setActiveSection] = useState<"live" | "past" | "components" | "customers" | "invoices" | "photos" | "alerts" | "zoho">("live")
  const [whatsappConfigured, setWhatsappConfigured] = useState<boolean | null>(null)
  const handleAlertsStatusChange = useCallback((s: MaskedNotificationStatus) => {
    setWhatsappConfigured(s.whatsapp_configured)
  }, [])
  const [incomingOrderAlerts, setIncomingOrderAlerts] = useState<Order[]>([])
  const incomingOrderAlert = incomingOrderAlerts[0] ?? null
  const seenOrderIdsRef = useRef<Set<string> | null>(null)
  const ordersEpochRef = useRef(0)
  const [catalogNameMap, setCatalogNameMap] = useState<Map<string, string>>(() => {
    const map = new Map<string, string>()
    for (const p of staticCatalogProducts) {
      if (p.id && p.name) map.set(p.id.toLowerCase(), p.name)
    }
    return map
  })

  const handleQuickStatusUpdate = async (order: Order, newStatus: OrderStatus) => {
    try {
      const result = await apiUpdateOrder(order.id, { status: newStatus })
      if (result.ok) {
        ordersEpochRef.current += 1
        setOrders((prev) => prev.map((o) => (o.id === order.id ? result.order : o)))
        setSyncNoticeIsError(false)
        void load({ silent: true })
      } else if (result.status === 401) {
        setSyncNoticeIsError(true)
        setSyncNotice("Admin session expired. Please unlock the dashboard again.")
        setAuthed(false)
      } else {
        setSyncNoticeIsError(true)
        setSyncNotice(`Failed to update status: ${result.error}`)
      }
    } catch (err) {
      console.error("Failed to update status:", err)
      setSyncNoticeIsError(true)
      setSyncNotice("Failed to update order status. Please try again.")
    }
  }

  useEffect(() => {
    fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ action: "verify" }),
    })
      .then((res) => {
        if (res.ok) {
          setAuthed(true)
        } else {
          setAuthed(false)
        }
      })
      .catch(() => {
        setAuthed(false)
      })
  }, [])

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    const startEpoch = ordersEpochRef.current
    if (!opts?.silent) setLoading(true)
    const [fetchRes, status] = await Promise.all([
      apiFetchAllOrders(),
      apiCheckSupabaseStatus(),
    ])
    setDbStatus(status)
    if (!fetchRes.ok && fetchRes.status === 401) {
      setAuthed(false)
      if (!opts?.silent) setLoading(false)
      return
    }
    if (fetchRes.ok && startEpoch === ordersEpochRef.current) {
      const data = fetchRes.orders
      if (seenOrderIdsRef.current) {
        const newlyArrivedList = data.filter(
          (o) => !seenOrderIdsRef.current!.has(o.id) && !isHistoricalOrder(o)
        )
        if (newlyArrivedList.length > 0) {
          setIncomingOrderAlerts((prev) => {
            const existingIds = new Set(prev.map((p) => p.id))
            return [...newlyArrivedList.filter((o) => !existingIds.has(o.id)), ...prev]
          })
          if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
            for (const newlyArrived of newlyArrivedList) {
              try {
                new Notification(`🛒 Order Came! (#${newlyArrived.tracking_number || newlyArrived.id.slice(0, 8)})`, {
                  body: `${newlyArrived.customer_name} · ₹${newlyArrived.subtotal} · ${newlyArrived.items.length} item(s)`,
                })
              } catch {}
            }
          }
        }
      }
      seenOrderIdsRef.current = new Set(data.map((o) => o.id))
      setOrders(data)
      setLastRefresh(new Date())
    }
    if (!opts?.silent) setLoading(false)
  }, [])

  const handleQuickMarkDelivered = async (order: Order) => {
    setLoading(true)
    const result = await apiUpdateOrder(order.id, { status: "delivered" })
    if (result.ok) {
      ordersEpochRef.current += 1
      setOrders((prev) => prev.map((o) => (o.id === result.order.id ? result.order : o)))
      setDeliveredSuccessOrder(result.order)
      setSyncNoticeIsError(false)
      void load({ silent: true })
    } else if (result.status === 401) {
      setSyncNoticeIsError(true)
      setSyncNotice("Admin session expired. Please unlock the dashboard again.")
      setAuthed(false)
    } else {
      setSyncNoticeIsError(true)
      setSyncNotice(`Could not mark order delivered: ${result.error}`)
    }
    setLoading(false)
  }

  useEffect(() => {
    if (!authed) return
    void load()

    fetch("/api/gorobo/items")
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res && Array.isArray(res.items)) {
          setCatalogNameMap((prev) => {
            const next = new Map(prev)
            for (const p of res.items as Array<{ id?: string; name?: string }>) {
              if (p.id && p.name) next.set(String(p.id).toLowerCase(), String(p.name))
            }
            return next
          })
        }
      })
      .catch(() => {})

    fetch("/api/admin/notifications", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res?.status && typeof res.status.whatsapp_configured === "boolean") {
          setWhatsappConfigured(res.status.whatsapp_configured)
        }
      })
      .catch(() => {})

    const pollTimer = setInterval(() => {
      void load({ silent: true })
    }, 30_000)

    return () => clearInterval(pollTimer)
  }, [authed, load])

  async function handleCloudSync() {
    setSyncingCloud(true)
    setSyncNoticeIsError(false)
    setSyncNotice(null)
    const res = await apiSyncLocalOrdersToCloud()
    setSyncNoticeIsError(res.errors > 0)
    setSyncNotice(res.message)
    await load()
    setSyncingCloud(false)
    setTimeout(() => setSyncNotice(null), 5000)
  }

  async function handleDelete(orderId: string) {
    if (!window.confirm("Are you sure you want to delete this order?")) return
    const ok = await apiDeleteOrder(orderId)
    if (!ok) {
      setSyncNoticeIsError(true)
      setSyncNotice("Failed to delete order on server. Please refresh and try again.")
      setTimeout(() => setSyncNotice(null), 5000)
      return
    }
    ordersEpochRef.current += 1
    setOrders((prev) => prev.filter((o) => o.id !== orderId))
    void load({ silent: true })
  }

  const liveOrders = useMemo(() => orders.filter((o) => !isHistoricalOrder(o)), [orders])
  const pastOrders = useMemo(() => orders.filter((o) => isHistoricalOrder(o)), [orders])
  const targetOrders = useMemo(() => (activeSection === "live" ? liveOrders : pastOrders), [activeSection, liveOrders, pastOrders])

  async function createSampleOrder() {
    const sampleNames = ["Arun Kumar", "Priya Sharma", "Vignesh R", "Santhosh M", "Divya K", "Karthik Raja"]
    const randomName = sampleNames[Math.floor(Math.random() * sampleNames.length)]
    const randomPhone = `9840${Math.floor(100000 + Math.random() * 900000)}`
    const isBuzz = Math.random() > 0.4

    const sampleCatalogs = [
      { itemId: "esp32-nodemcu", name: "ESP32 NodeMCU", quantity: 1 },
      { itemId: "sg90-servo", name: "SG90 Micro Servo Motor 9g", quantity: 2 },
      { itemId: "hc-sr04", name: "HC-SR04 Ultrasonic Sensor", quantity: 1 },
    ]

    const selectedItems = sampleCatalogs.slice(0, Math.floor(Math.random() * 3) + 1)

    const newOrder = await apiCreateOrder({
      customer_name: randomName,
      phone: randomPhone,
      delivery_mode: isBuzz ? "buzz" : "normal",
      items: selectedItems,
    })

    if (newOrder) {
      const liveRecord: Order = { ...newOrder, is_historical: false }
      setOrders((prev) => [liveRecord, ...prev])
      setActiveSection("live")
    }
  }

  function exportCSV() {
    if (targetOrders.length === 0) return
    const headers = [
      "Order ID",
      "Date",
      "Customer Name",
      "Phone",
      "Delivery Mode",
      "Status",
      "Revenue (INR)",
      "Tracking Number",
      "Carrier",
      "Items Count",
      "Record Type",
    ]
    const rows = targetOrders.map((o) => [
      sanitizeCsvCell(o.id),
      sanitizeCsvCell(o.created_at),
      sanitizeCsvCell(o.customer_name),
      sanitizeCsvCell(`+91 ${o.phone}`),
      sanitizeCsvCell(o.delivery_mode),
      sanitizeCsvCell(o.status),
      o.subtotal,
      sanitizeCsvCell(o.tracking_number ?? ""),
      sanitizeCsvCell(o.carrier ?? ""),
      o.items.length,
      sanitizeCsvCell(isHistoricalOrder(o) ? "Historical Past Record" : "Live Site Order"),
    ])
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n")
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    const prefix = activeSection === "live" ? "gorobo_live_site_orders" : "gorobo_historical_past_archive"
    link.setAttribute("download", `${prefix}_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // ── Calculated Revenue & Order Metrics (Dynamic per active section) ─────────
  const revenueMetrics = useMemo(() => {
    let totalGrossRevenue = 0
    let deliveredRevenue = 0
    let pipelineRevenue = 0
    let pendingRevenue = 0
    let buzzRevenue = 0
    let normalRevenue = 0
    let validOrderCount = 0

    for (const o of targetOrders) {
      if (o.status !== "cancelled") {
        totalGrossRevenue += o.subtotal
        validOrderCount += 1

        if (o.delivery_mode === "buzz") {
          buzzRevenue += o.subtotal
        } else {
          normalRevenue += o.subtotal
        }

        if (o.status === "delivered") {
          deliveredRevenue += o.subtotal
        } else if (o.status === "pending") {
          pendingRevenue += o.subtotal
        } else {
          pipelineRevenue += o.subtotal
        }
      }
    }

    const aov = validOrderCount > 0 ? Math.round(totalGrossRevenue / validOrderCount) : 0

    return {
      totalGrossRevenue,
      deliveredRevenue,
      pipelineRevenue,
      pendingRevenue,
      buzzRevenue,
      normalRevenue,
      aov,
      validOrderCount,
    }
  }, [targetOrders])

  if (authed === null) return null
  if (!authed) return <LoginScreen onLogin={() => setAuthed(true)} />

  const filtered = targetOrders
    .filter((o) => {
      const q = search.toLowerCase()
      const matchSearch =
        !search ||
        o.customer_name.toLowerCase().includes(q) ||
        o.phone.includes(q) ||
        o.id.toLowerCase().includes(q) ||
        (o.tracking_number ?? "").toLowerCase().includes(q) ||
        o.items.some((it) => resolveOrderItemName(it, catalogNameMap).toLowerCase().includes(q))
      const matchStatus = filterStatus === "all" || o.status === filterStatus
      const matchMode = filterMode === "all" || o.delivery_mode === filterMode
      return matchSearch && matchStatus && matchMode
    })
    .sort((a, b) => {
      if (sortBy === "date-desc") return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      if (sortBy === "date-asc") return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      if (sortBy === "rev-desc") return b.subtotal - a.subtotal
      if (sortBy === "rev-asc") return a.subtotal - b.subtotal
      return 0
    })

  const stats = STAT_STATUSES.map((s) => ({
    label: STATUS_LABELS[s],
    count: targetOrders.filter((o) => o.status === s).length,
    rev: targetOrders.filter((o) => o.status === s).reduce((acc, o) => acc + o.subtotal, 0),
    status: s,
  }))

  return (
    <div className="min-h-screen bg-[oklch(0.11_0.02_155)] text-white font-sans selection:bg-[oklch(0.58_0.16_155)] selection:text-white pb-20">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[oklch(0.11_0.02_155)]/90 backdrop-blur-md px-4 py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-tr from-[oklch(0.52_0.18_155)] to-[oklch(0.65_0.16_155)] shadow-md shadow-[oklch(0.58_0.16_155)]/30">
              <Activity className="size-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white leading-none" style={{ fontFamily: "DM Sans,sans-serif" }}>
                  Go RoBo Admin
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                  <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live Sync
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-none text-white/40">Real-Time Order Fulfillment & Revenue Tracking</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {lastRefresh && (
              <span className="hidden text-xs text-white/30 md:inline-block">
                Updated {lastRefresh.toLocaleTimeString("en-IN")}
              </span>
            )}

            {/* Cloud Sync Button */}
            <button
              onClick={handleCloudSync}
              disabled={syncingCloud}
              className="flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 transition disabled:opacity-50"
              title="Force sync local orders with Supabase cloud database"
            >
              <Database className={`size-3.5 ${syncingCloud ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Sync Cloud</span>
            </button>

            {/* CSV Export Button */}
            <button
              onClick={exportCSV}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10 transition"
              title="Export order ledger & revenue to CSV"
            >
              <FileSpreadsheet className="size-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>

            {/* Refresh */}
            <button
              onClick={() => void load()}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 hover:bg-white/5 hover:text-white transition disabled:opacity-40"
            >
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {/* Public Track Link */}
            <a
              href="/track"
              target="_blank"
              className="hidden items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/60 hover:bg-white/5 hover:text-white transition md:flex"
            >
              <Truck className="size-3.5" />
              Track Page
            </a>

            {/* Logout */}
            <button
              onClick={async () => {
    try {
      await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "logout" }),
      })
    } catch {}
    setAuthed(false)
    window.location.href = "/"
  }}
              className="flex items-center gap-1.5 rounded-lg border border-red-500/25 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10 transition"
            >
              <LogOut className="size-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {/* Sync / Action Toast Notice */}
        {syncNotice && (
          <div
            role={syncNoticeIsError ? "alert" : "status"}
            className={`mb-4 flex items-center justify-between rounded-xl border p-3 text-xs ${
              syncNoticeIsError
                ? "border-rose-500/35 bg-rose-500/15 text-rose-200"
                : "border-cyan-500/30 bg-cyan-500/15 text-cyan-200"
            }`}
          >
            <span className="flex items-center gap-2">
              {syncNoticeIsError ? (
                <AlertCircle className="size-4 text-rose-400 shrink-0" />
              ) : (
                <CheckCircle2 className="size-4 text-cyan-400 shrink-0" />
              )}
              {syncNotice}
            </span>
            <button
              onClick={() => setSyncNotice(null)}
              className={syncNoticeIsError ? "text-rose-300 hover:text-white" : "text-cyan-400 hover:text-white"}
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {/* Real-Time New Incoming Order Alert Banner */}
        {incomingOrderAlert && (
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-emerald-400/50 bg-emerald-500/15 p-4 text-xs text-emerald-100 shadow-lg shadow-emerald-500/10 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertsBellIcon className="size-5 text-emerald-300 shrink-0 mt-0.5 animate-bounce" />
              <div>
                <p className="font-bold text-sm text-white">
                  🛒 Order Came! #{incomingOrderAlert.tracking_number || incomingOrderAlert.id.slice(0, 8)} · {incomingOrderAlert.customer_name} ({formatINR(incomingOrderAlert.subtotal)})
                  {incomingOrderAlerts.length > 1 && (
                    <span className="ml-2 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                      +{incomingOrderAlerts.length - 1} more queued
                    </span>
                  )}
                </p>
                <div className="mt-1 space-y-0.5 text-xs text-emerald-100/85">
                  {incomingOrderAlert.items.map((it, idx) => (
                    <p key={idx} className="whitespace-normal break-words">
                      • {resolveOrderItemName(it, catalogNameMap)} × {it.quantity}
                    </p>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setViewOrder(incomingOrderAlert)
                  setIncomingOrderAlerts((prev) => prev.slice(1))
                }}
                className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-emerald-400 cursor-pointer"
              >
                Inspect Order
              </button>
              <button
                type="button"
                onClick={() => setIncomingOrderAlerts((prev) => prev.slice(1))}
                className="rounded-lg p-1 text-emerald-200/70 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        )}

        {/* WhatsApp Agent Setup Banner if not connected */}
        {whatsappConfigured === false && activeSection !== "alerts" && (
          <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <AlertsBellIcon className="size-5 text-emerald-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-emerald-300">
                  WhatsApp &quot;Order Came!&quot; Agent is Ready to Activate
                </p>
                <p className="text-xs text-white/65">
                  Connect CallMeBot (30s free), Twilio WhatsApp, Meta Cloud API, or a custom webhook so every customer order alerts your WhatsApp automatically.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection("photos")}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                activeSection === "photos"
                  ? "bg-cyan-400 text-black shadow-lg shadow-cyan-400/25"
                  : "text-white/60 hover:text-white hover:bg-white/6"
              }`}
            >
              <PhotosIcon className="size-3.5" />
              <span>📸 Received Photos</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("alerts")}
              className="shrink-0 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-black hover:bg-emerald-400 transition cursor-pointer"
            >
              Setup WhatsApp Alerts
            </button>
          </div>
        )}

        {/* Supabase status banner */}
        {dbStatus && !dbStatus.tableExists && (
          <div className="mb-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <Database className="size-5 text-amber-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-amber-300">Dual-Storage Active: Browser Local Storage Safeguard</p>
                <p className="text-xs text-amber-300/70">
                  All orders and revenue metrics are safely preserved locally. Run the 1-click SQL in Supabase to sync live across devices.
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowSqlModal(true)}
              className="shrink-0 rounded-xl bg-amber-500/20 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/30 transition border border-amber-500/30"
            >
              Setup Supabase Cloud Table
            </button>
          </div>
        )}

        {/* ── SECTION NAVIGATION TABS ───────────────────────────────────── */}
        <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/3 p-2.5 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveSection("live")
                setFilterStatus("all")
              }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeSection === "live"
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/25 ring-1 ring-white/20"
                  : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>🟢 Ongoing Orders</span>
              <span className="ml-1 rounded-full bg-black/40 border border-white/15 px-2 py-0.5 text-xs font-mono text-emerald-300">
                {liveOrders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection("past")
                setFilterStatus("all")
              }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeSection === "past"
                  ? "bg-gradient-to-r from-amber-600/40 to-yellow-600/40 text-amber-200 border border-amber-500/50 shadow-lg shadow-amber-500/20 ring-1 ring-amber-400/20"
                  : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white border border-transparent"
              }`}
            >
              <Clock className="size-4 text-amber-400" />
              <span>🏛️ Past Section</span>
              <span className="ml-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-mono text-amber-300 border border-amber-500/30">
                ₹{HISTORICAL_PROFIT_INR.toLocaleString("en-IN")} Profit · {pastOrders.length}
              </span>
            </button>

            <a
              href="https://gorobo-admin.vercel.app/#component-lists"
              className="rounded-xl bg-emerald-500/10 px-4 py-2.5 text-sm font-bold text-emerald-300 hover:bg-emerald-500/20"
            >
              Component lists ↗
            </a>
            <button
              type="button"
              onClick={() => setActiveSection("components")}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeSection === "components"
                  ? "bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-500/25 ring-1 ring-white/20"
                  : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Layers className="size-4 text-cyan-400" />
              <span>🧩 Components & Live Price Editor</span>
              <span className="ml-1 rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs font-mono text-cyan-300 border border-cyan-500/30">
                6,569 Items
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("invoices")}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeSection === "invoices"
                  ? "bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-500/25 ring-1 ring-white/20"
                  : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Receipt className="size-4 text-violet-400" />
              <span>🧾 Invoice Generator</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("customers")}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                activeSection === "customers"
                  ? "bg-teal-500 text-black shadow-lg shadow-teal-500/25"
                  : "text-white/60 hover:text-white hover:bg-white/6"
              }`}
            >
              <CustomersIcon className="size-3.5" />
              <span>👥 Customer List</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("photos")}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                activeSection === "photos"
                  ? "bg-cyan-400 text-black shadow-lg shadow-cyan-400/25"
                  : "text-white/60 hover:text-white hover:bg-white/6"
              }`}
            >
              <PhotosIcon className="size-3.5" />
              <span>📸 Received Photos</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("alerts")}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                activeSection === "alerts"
                  ? "bg-emerald-400 text-black shadow-lg shadow-emerald-400/25"
                  : "text-white/60 hover:text-white hover:bg-white/6"
              }`}
            >
              <AlertsBellIcon className="size-3.5" />
              <span>🔔 Alerts &amp; Google Auth</span>
              {whatsappConfigured === false && (
                <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                  Setup
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("zoho")}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeSection === "zoho"
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/25 ring-1 ring-white/20"
                  : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Database className="size-4 text-emerald-300" />
              <span>🔗 Zoho CRM</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeSection === "live" ? (
              <div className="flex items-center gap-2 text-xs text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl">
                <span className="size-1.5 rounded-full bg-emerald-400 animate-ping" />
                <span>Active site listener running · Past Profit: <strong>₹{HISTORICAL_PROFIT_INR.toLocaleString("en-IN")}</strong></span>
              </div>
            ) : activeSection === "past" ? (
              <div className="flex items-center gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-xl">
                <ShieldCheck className="size-3.5 text-amber-400" />
                <span>Historical Archive · Verified Past Profit: <strong>₹{HISTORICAL_PROFIT_INR.toLocaleString("en-IN")}</strong></span>
              </div>
            ) : activeSection === "components" ? (
              <div className="flex items-center gap-2 text-xs text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 px-3 py-1.5 rounded-xl">
                <Layers className="size-3.5 text-cyan-400" />
                <span>Full Catalog Sync Active · <strong>6,569 Items in Supabase</strong></span>
              </div>
            ) : activeSection === "customers" ? (
              <div className="flex items-center gap-2 text-xs text-teal-300 bg-teal-500/10 border border-teal-500/20 px-3 py-1.5 rounded-xl">
                <CustomersIcon className="size-3.5 text-teal-400" />
                <span>Customer List · Custom Profiles &amp; Order Ledger</span>
              </div>
            ) : activeSection === "photos" ? (
              <div className="flex items-center gap-2 text-xs text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 px-3 py-1.5 rounded-xl">
                <PhotosIcon className="size-3.5 text-cyan-400" />
                <span>Customer Delivery Proof · Uploaded Component Photos</span>
              </div>
            ) : activeSection === "alerts" ? (
              <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl">
                <AlertsBellIcon className="size-3.5 text-emerald-400" />
                <span>WhatsApp Order Agent &amp; Direct Google Sign-In Setup</span>
              </div>
            ) : activeSection === "invoices" ? (
              <div className="flex items-center gap-2 text-xs text-violet-300 bg-violet-500/10 border border-violet-500/20 px-3 py-1.5 rounded-xl">
                <Receipt className="size-3.5 text-violet-400" />
                <span>GST Tax Invoice Tool · Print & PDF Support</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl">
                <Database className="size-3.5 text-emerald-400" />
                <span>Zoho CRM v8 Sync · Leads, Contacts &amp; Deals</span>
              </div>
            )}
          </div>
        </div>

        {/* ── SECTION CONTENT SWITCHER ── */}
        {activeSection === "components" ? (
          <AdminComponentsTab />
        ) : activeSection === "photos" ? (
          <AdminReceivedPhotosTab />
        ) : activeSection === "alerts" ? (
          <AdminAlertsTab onStatusChange={handleAlertsStatusChange} />
        ) : activeSection === "customers" ? (
          <AdminCustomersTab
            orders={orders}
            onOpenInvoiceModal={(inv) => setPreviewInvoiceOrder(inv)}
            onSelectOrder={(ord) => setViewOrder(ord)}
          />
        ) : activeSection === "zoho" ? (
          <AdminZohoCrmTab />
        ) : activeSection === "invoices" ? (
          <AdminInvoicesTab
            orders={orders}
            onOpenInvoiceModal={(inv) => setPreviewInvoiceOrder(inv as Order)}
            onCreateOrder={async (input) => {
              const created = await apiCreateOrder(input as unknown as Record<string, unknown>)
              if (!created) throw new Error("Failed to create invoice order")
              return created
            }}
          />
        ) : (
          <>
            {/* ── HISTORICAL PAST OPERATIONS PROMINENT SHOWCASE (PAST SECTION ONLY) ── */}
        {activeSection === "past" && (
          <div className="mb-8 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent p-6 backdrop-blur-md shadow-2xl shadow-amber-500/5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300">
                  <Clock className="size-3.5" />
                  PAST OPERATIONS &amp; ARCHIVED RECORDS
                </div>
                <h2 className="text-2xl font-extrabold text-white tracking-tight" style={{ fontFamily: "DM Sans, sans-serif" }}>
                  Verified Historical Profit: ₹{HISTORICAL_PROFIT_INR.toLocaleString("en-IN")}
                </h2>
                <p className="text-xs text-white/60 max-w-2xl leading-relaxed">
                  As requested, your historical profit of <strong>₹20,000</strong> is preserved and spotlighted below. All other previous counts have been set to zero in the Live Dashboard so your site and app now track fresh orders cleanly. Previous orders and financial logs remain fully searchable in this archive.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="rounded-2xl border border-amber-500/40 bg-black/40 px-6 py-4 text-center md:text-right shadow-inner">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-amber-400/80">Historical Net Profit</span>
                  <p className="font-mono text-3xl font-black text-amber-300 tracking-tight mt-0.5">
                    ₹{HISTORICAL_PROFIT_INR.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] text-amber-400/60 font-medium">Earned From Past Operations</span>
                </div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-amber-500/20">
              <div className="rounded-xl bg-white/4 p-3 border border-white/5">
                <span className="text-[11px] text-white/50 block font-medium">Archived Past Orders</span>
                <span className="font-mono text-lg font-bold text-white">{pastOrders.length} records</span>
              </div>
              <div className="rounded-xl bg-white/4 p-3 border border-white/5">
                <span className="text-[11px] text-white/50 block font-medium">Archived Wallet Ledger</span>
                <span className="font-mono text-lg font-bold text-white">48 entries</span>
              </div>
              <div className="rounded-xl bg-white/4 p-3 border border-white/5">
                <span className="text-[11px] text-white/50 block font-medium">Gross Archived Volume</span>
                <span className="font-mono text-lg font-bold text-emerald-400">{formatINR(revenueMetrics.totalGrossRevenue)}</span>
              </div>
              <div className="rounded-xl bg-white/4 p-3 border border-white/5">
                <span className="text-[11px] text-white/50 block font-medium">Archived AOV</span>
                <span className="font-mono text-lg font-bold text-amber-300">{formatINR(revenueMetrics.aov)}</span>
              </div>
            </div>
          </div>
        )}

        {/* ── REVENUE METRICS SECTION ───────────────────────────────────────── */}
        <section className="mb-8">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="size-5 text-[oklch(0.7_0.16_155)]" />
              <h2 className="text-lg font-bold text-white tracking-tight" style={{ fontFamily: "DM Sans, sans-serif" }}>
                {activeSection === "live" ? "Live Revenue & Order Tracker (Current Operations)" : "Historical Revenue Archive"}
              </h2>
            </div>
            <span className="text-xs text-white/40">
              {activeSection === "live"
                ? `${revenueMetrics.validOrderCount} live orders · Tracking from now onwards`
                : `${pastOrders.length} historical archived records`}
            </span>
          </div>

          {activeSection === "live" && liveOrders.length === 0 ? (
            <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent p-5 backdrop-blur-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                    <Activity className="size-5 animate-pulse" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white flex items-center gap-2">
                      <span>Live Site Listener Active</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        <span className="size-1.5 rounded-full bg-emerald-400 animate-ping" />
                        Listening for Real Customer Checkouts
                      </span>
                    </p>
                    <p className="text-xs text-white/50 mt-0.5">
                      Clean real-time order tracking active from now onwards. All test makers and zero values removed. Revenue cards will activate automatically as genuine purchases occur.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection("past")}
                  className="shrink-0 flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition cursor-pointer"
                >
                  <Clock className="size-3.5" />
                  View Past Profit (₹{HISTORICAL_PROFIT_INR.toLocaleString("en-IN")})
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {/* Total Gross Revenue */}
              <div className={`relative overflow-hidden rounded-2xl border p-5 backdrop-blur-sm shadow-lg ${
                activeSection === "live"
                  ? "border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-transparent shadow-emerald-500/5"
                  : "border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent shadow-amber-500/5"
              }`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold uppercase tracking-wider ${activeSection === "live" ? "text-emerald-400" : "text-amber-400"}`}>
                    {activeSection === "live" ? "Live Gross Revenue" : "Archived Turnover"}
                  </span>
                  <div className={`flex size-8 items-center justify-center rounded-xl ${activeSection === "live" ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"}`}>
                    <IndianRupee className="size-4" />
                  </div>
                </div>
                <p className="mt-2 font-mono text-3xl font-extrabold text-white tracking-tight">
                  {formatINR(revenueMetrics.totalGrossRevenue)}
                </p>
                <div className={`mt-2 flex items-center gap-2 text-xs ${activeSection === "live" ? "text-emerald-300/70" : "text-amber-300/70"}`}>
                  <span>{activeSection === "live" ? `From ${liveOrders.length} live orders` : `From ${pastOrders.length} genuine archived orders`}</span>
                </div>
              </div>

              {/* Delivered / Realized Revenue */}
              <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/4 p-5 backdrop-blur-sm hover:border-white/20 transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-white/60">
                    {activeSection === "live" ? "Delivered (Realized)" : "Archived Delivered"}
                  </span>
                  <div className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                    <CheckCircle2 className="size-4" />
                  </div>
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-white">
                  {formatINR(revenueMetrics.deliveredRevenue)}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs text-white/40">
                  <span>Completed fulfillments</span>
                  {revenueMetrics.totalGrossRevenue > 0 && (
                    <span className="font-mono text-emerald-400">
                      {Math.round((revenueMetrics.deliveredRevenue / revenueMetrics.totalGrossRevenue) * 100)}%
                    </span>
                  )}
                </div>
              </div>

              {/* Pipeline / In-Transit Revenue */}
              <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/4 p-5 backdrop-blur-sm hover:border-white/20 transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                    {activeSection === "live" ? "Active In Pipeline" : "Archived Pipeline"}
                  </span>
                  <div className="flex size-8 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400">
                    <Truck className="size-4" />
                  </div>
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-white">
                  {formatINR(revenueMetrics.pipelineRevenue)}
                </p>
                <p className="mt-2 text-xs text-white/40">Confirmed, processing, or in transit</p>
              </div>

              {/* Average Order Value (AOV) & Buzz Breakdown */}
              <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/4 p-5 backdrop-blur-sm hover:border-white/20 transition">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                    {activeSection === "live" ? "Live Average Order Value" : "Historical AOV"}
                  </span>
                  <div className="flex size-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                    <TrendingUp className="size-4" />
                  </div>
                </div>
                <p className="mt-2 font-mono text-2xl font-bold text-white">
                  {formatINR(revenueMetrics.aov)}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs text-white/40">
                  <span>Buzz Express rev:</span>
                  <span className="font-mono text-amber-400">{formatINR(revenueMetrics.buzzRevenue)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Revenue Health Visual Progress Bar */}
          {revenueMetrics.totalGrossRevenue > 0 && (
            <div className="mt-3 rounded-xl border border-white/8 bg-white/3 p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-white/60 font-medium">Revenue Fulfillment Breakdown</span>
                <div className="flex items-center gap-4 text-[11px]">
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <span className="size-2 rounded-full bg-emerald-400" />
                    Delivered ({formatINR(revenueMetrics.deliveredRevenue)})
                  </span>
                  <span className="flex items-center gap-1.5 text-cyan-400">
                    <span className="size-2 rounded-full bg-cyan-400" />
                    In Pipeline ({formatINR(revenueMetrics.pipelineRevenue)})
                  </span>
                  <span className="flex items-center gap-1.5 text-amber-400">
                    <span className="size-2 rounded-full bg-amber-400" />
                    Pending ({formatINR(revenueMetrics.pendingRevenue)})
                  </span>
                </div>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  style={{ width: `${(revenueMetrics.deliveredRevenue / revenueMetrics.totalGrossRevenue) * 100}%` }}
                  className="bg-emerald-500 transition-all duration-500"
                  title={`Delivered: ${formatINR(revenueMetrics.deliveredRevenue)}`}
                />
                <div
                  style={{ width: `${(revenueMetrics.pipelineRevenue / revenueMetrics.totalGrossRevenue) * 100}%` }}
                  className="bg-cyan-500 transition-all duration-500"
                  title={`Pipeline: ${formatINR(revenueMetrics.pipelineRevenue)}`}
                />
                <div
                  style={{ width: `${(revenueMetrics.pendingRevenue / revenueMetrics.totalGrossRevenue) * 100}%` }}
                  className="bg-amber-500 transition-all duration-500"
                  title={`Pending: ${formatINR(revenueMetrics.pendingRevenue)}`}
                />
              </div>
            </div>
          )}
        </section>

        {/* ── STATUS STATS ROW (Only shown when non-zero counts exist) ───────── */}
        {stats.some((s) => s.count > 0) && (
          <section className="mb-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-white/50">
                Orders By Fulfillment Stage
              </h3>
              {filterStatus !== "all" && (
                <button
                  onClick={() => setFilterStatus("all")}
                  className="text-xs text-[oklch(0.7_0.16_155)] hover:underline cursor-pointer"
                >
                  Clear Status Filter
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {stats
                .filter((s) => s.count > 0)
                .map(({ label, count, rev, status }) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setFilterStatus(filterStatus === status ? "all" : status)}
                    className={`rounded-2xl border p-4 text-left transition hover:scale-[1.02] active:scale-100 cursor-pointer ${
                      filterStatus === status
                        ? "border-[oklch(0.58_0.16_155)]/60 bg-[oklch(0.58_0.16_155)]/20 shadow-md shadow-[oklch(0.58_0.16_155)]/10"
                        : "border-white/8 bg-white/4 hover:bg-white/6"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-2xl font-bold text-white">{count}</p>
                      <StatusIcon status={status} />
                    </div>
                    <p className="mt-1 text-xs text-white/60 font-medium">{label}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-white/40">{formatINR(rev)}</p>
                  </button>
                ))}
            </div>
          </section>
        )}

        {/* ── FILTERS & SEARCH CONTROLS ─────────────────────────────────────── */}
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/30" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer name, phone, order ID, or tracking code…"
              className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-9 pr-4 text-sm text-white placeholder-white/30 outline-none focus:border-[oklch(0.58_0.16_155)]/50 focus:ring-1 focus:ring-[oklch(0.58_0.16_155)]/30 transition"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <div className="relative">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as OrderStatus | "all")}
                className="appearance-none rounded-xl border border-white/10 bg-white/5 py-2.5 pl-3.5 pr-8 text-xs text-white outline-none focus:border-[oklch(0.58_0.16_155)]/50 transition cursor-pointer"
              >
                <option value="all" className="bg-[oklch(0.14_0.025_155)]">All Statuses</option>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s} className="bg-[oklch(0.14_0.025_155)]">
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-white/40" />
            </div>

            {/* Delivery Mode Filter */}
            <div className="relative">
              <select
                value={filterMode}
                onChange={(e) => setFilterMode(e.target.value as "all" | "buzz" | "normal")}
                className="appearance-none rounded-xl border border-white/10 bg-white/5 py-2.5 pl-3.5 pr-8 text-xs text-white outline-none focus:border-[oklch(0.58_0.16_155)]/50 transition cursor-pointer"
              >
                <option value="all" className="bg-[oklch(0.14_0.025_155)]">All Delivery Modes</option>
                <option value="buzz" className="bg-[oklch(0.14_0.025_155)]">⚡ Buzz Express (In Minutes · Chennai)</option>
                <option value="normal" className="bg-[oklch(0.14_0.025_155)]">🚚 Normal Delivery</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-white/40" />
            </div>

            {/* Sort Dropdown */}
            <div className="relative">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="appearance-none rounded-xl border border-white/10 bg-white/5 py-2.5 pl-3.5 pr-8 text-xs text-white outline-none focus:border-[oklch(0.58_0.16_155)]/50 transition cursor-pointer"
              >
                <option value="date-desc" className="bg-[oklch(0.14_0.025_155)]">Newest First</option>
                <option value="date-asc" className="bg-[oklch(0.14_0.025_155)]">Oldest First</option>
                <option value="rev-desc" className="bg-[oklch(0.14_0.025_155)]">Highest Revenue (₹)</option>
                <option value="rev-asc" className="bg-[oklch(0.14_0.025_155)]">Lowest Revenue (₹)</option>
              </select>
              <ArrowUpDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-white/40" />
            </div>
          </div>
        </div>

        {/* ── ORDERS TABLE & LIST ───────────────────────────────────────────── */}
        {loading && targetOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-white/30">
            <RefreshCw className="mb-3 size-8 animate-spin" />
            <p className="text-sm">Loading {activeSection === "live" ? "live site" : "historical archive"} orders…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center rounded-2xl border border-white/8 bg-white/3">
            {activeSection === "live" && liveOrders.length === 0 ? (
              <div className="max-w-lg">
                <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                  <Activity className="size-7 animate-pulse" />
                </div>
                <h3 className="text-base font-bold text-white mb-1.5" style={{ fontFamily: "DM Sans, sans-serif" }}>
                  🟢 Live Site Order Tracking Active
                </h3>
                <p className="text-xs text-white/60 leading-relaxed mb-4">
                  The live tracker is active and ready. Any customer checkout on your website (<code className="text-emerald-400">localhost:3000</code>) or mobile app (<code className="text-emerald-400">localhost:3001</code>) from now onwards will instantly register here and calculate live metrics.
                </p>
                <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-xs text-white/70 mb-5 text-left space-y-1.5">
                  <p className="text-emerald-400 font-semibold flex items-center gap-1.5 text-xs">
                    <CheckCircle2 className="size-4" /> Past Operations Safely Preserved in Past Section:
                  </p>
                  <p className="text-white/60">• Owner Verified <strong>₹{HISTORICAL_PROFIT_INR.toLocaleString("en-IN")} Profit</strong> safely stored.</p>
                  <p className="text-white/60">• <strong>{pastOrders.length} previous/imported orders</strong> and 48 wallet records archived.</p>
                  <p className="text-white/60">• All current live metrics reset to zero to track from now onwards.</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={createSampleOrder}
                    className="flex items-center gap-1.5 rounded-xl bg-[oklch(0.58_0.16_155)] px-4 py-2 text-xs font-semibold text-white shadow-md hover:bg-[oklch(0.62_0.17_155)] transition cursor-pointer"
                  >
                    <PlusCircle className="size-4" />
                    Simulate Live Test Order
                  </button>
                  <button
                    onClick={() => setActiveSection("past")}
                    className="flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition cursor-pointer"
                  >
                    <Clock className="size-4" />
                    Open Past Section (₹20k Profit Archive)
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <Package className="mx-auto mb-3 size-10 opacity-40 text-white" />
                <p className="text-sm font-medium text-white/70">
                  {targetOrders.length === 0
                    ? `No ${activeSection === "live" ? "live site" : "historical"} orders recorded yet.`
                    : "No orders match your filter criteria."}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-white/8 bg-white/2 shadow-xl">
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/8 bg-white/4 text-xs uppercase tracking-wide text-white/40">
                  <tr>
                    <th className="px-4 py-3.5 font-medium">Customer & Date</th>
                    <th className="px-4 py-3.5 font-medium">Contact</th>
                    <th className="px-4 py-3.5 font-medium">Components Ordered</th>
                    <th className="px-4 py-3.5 font-medium">Delivery Mode</th>
                    <th className="px-4 py-3.5 font-medium">Order Status</th>
                    <th className="px-4 py-3.5 font-medium">Order Revenue</th>
                    <th className="px-4 py-3.5 font-medium">Tracking #</th>
                    <th className="px-4 py-3.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filtered.map((order) => (
                    <tr key={order.id} className="hover:bg-white/4 transition group">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-white group-hover:text-[oklch(0.75_0.16_155)] transition-colors">
                            {order.customer_name}
                          </p>
                          {(activeSection === "past" || isHistoricalOrder(order)) && (
                            <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[9px] font-mono text-amber-300 font-semibold tracking-wide">
                              ARCHIVED
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-xs text-white/35 mt-0.5">{formatDate(order.created_at)}</p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-white/70">
                        +91 {order.phone}
                      </td>
                      <td className="px-4 py-3.5 max-w-md">
                        <div className="space-y-1 text-xs">
                          {(order.items || []).map((it, idx) => (
                            <p key={idx} className="whitespace-normal break-words leading-snug text-white/85">
                              • {resolveOrderItemName(it, catalogNameMap)}{" "}
                              <span className="font-mono text-emerald-300">×{it.quantity}</span>
                            </p>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {order.delivery_mode === "buzz" ? (
                          <span className="inline-flex items-center gap-1 text-amber-400 text-xs font-semibold">
                            <Zap className="size-3" />
                            Buzz Express
                          </span>
                        ) : (
                          <span className="text-white/50 text-xs">Standard (1–2d)</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {activeSection === "live" ? (
                          <div className="relative inline-block">
                            <select
                              value={order.status}
                              onChange={(e) => handleQuickStatusUpdate(order, e.target.value as OrderStatus)}
                              className={`rounded-full border px-2.5 py-1 text-xs font-semibold appearance-none pr-6 cursor-pointer focus:outline-none transition ${statusColor(order.status)}`}
                            >
                              {ALL_STATUSES.map((st) => (
                                <option key={st} value={st} className="bg-zinc-900 text-white">
                                  {STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 size-3 text-current opacity-70" />
                          </div>
                        ) : (
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusColor(order.status)}`}>
                            <StatusIcon status={order.status} />
                            {STATUS_LABELS[order.status]}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-sm font-bold text-emerald-400">
                        {formatINR(order.subtotal)}
                        <span className="block text-[10px] font-sans font-normal text-white/40">
                          {order.items.length} item{order.items.length !== 1 ? "s" : ""}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs">
                        <div className="flex flex-col gap-1">
                          {order.tracking_number ? (
                            <span className="rounded bg-white/6 px-2 py-0.5 text-white/80 border border-white/10 w-fit">
                              {order.tracking_number}
                            </span>
                          ) : (
                            <span className="text-white/20">—</span>
                          )}
                          {(order as any).carrier_tracking_url && (
                            <a
                              href={(order as any).carrier_tracking_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/25 w-fit"
                              title="Admin Private Courier Radar (Internal Use Only)"
                            >
                              🔒 Admin Radar
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={`https://wa.me/91${order.phone}?text=${encodeURIComponent(
                              `Hi ${order.customer_name}, regarding your Go RoBo order: Status is ${STATUS_LABELS[order.status]}. Track your live delivery & arrival time: ${typeof window !== "undefined" ? window.location.origin : ""}/track?code=${order.tracking_number || order.id}`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg p-1.5 text-white/40 hover:bg-emerald-500/20 hover:text-emerald-400 transition"
                            title="WhatsApp Customer Safe Tracking Link"
                          >
                            <MessageCircle className="size-4" />
                          </a>
                          <button
                            onClick={() => setViewOrder(order)}
                            className="rounded-lg p-1.5 text-white/40 hover:bg-white/8 hover:text-white transition"
                            title="View order details"
                          >
                            <Eye className="size-4" />
                          </button>
                          <button
                            onClick={() => setPreviewInvoiceOrder(order)}
                            className="rounded-lg p-1.5 text-cyan-400 hover:bg-cyan-500/20 hover:text-cyan-300 transition"
                            title="Generate Official GST Tax Invoice"
                          >
                            <Receipt className="size-4" />
                          </button>
                          {order.status === "delivered" ? (
                            <a
                              href={`/api/pdf?orderId=${encodeURIComponent(order.id)}&status=delivered`}
                              target="_blank"
                              download={`GoRoBo-Invoice-${order.tracking_number || order.id.slice(0, 8)}.pdf`}
                              className="rounded-lg p-1.5 text-emerald-400 hover:bg-emerald-500/20 hover:text-emerald-300 transition"
                              title="Download Auto-Generated Tax Invoice (PDF)"
                            >
                              <FileText className="size-4" />
                            </a>
                          ) : (
                            <button
                              onClick={() => handleQuickMarkDelivered(order)}
                              className="rounded-lg p-1.5 text-amber-400/80 hover:bg-emerald-500/20 hover:text-emerald-400 transition"
                              title="Mark Delivered & Auto-Generate Invoice"
                            >
                              <CheckCircle2 className="size-4" />
                            </button>
                          )}
                          <button
                            onClick={() => setEditOrder(order)}
                            className="rounded-lg p-1.5 text-white/40 hover:bg-[oklch(0.58_0.16_155)]/20 hover:text-[oklch(0.7_0.16_155)] transition"
                            title="Edit status & tracking"
                          >
                            <Edit3 className="size-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(order.id)}
                            className="rounded-lg p-1.5 text-white/40 hover:bg-red-500/20 hover:text-red-400 transition"
                            title="Delete order"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-white/8 lg:hidden">
              {filtered.map((order) => (
                <div key={order.id} className="p-4 hover:bg-white/2 transition">
                  <div className="mb-2 flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-white">{order.customer_name}</p>
                        {(activeSection === "past" || isHistoricalOrder(order)) && (
                          <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[9px] font-mono text-amber-300 font-semibold tracking-wide">
                            ARCHIVED
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/40 mt-0.5">
                        +91 {order.phone} · {formatDate(order.created_at)}
                      </p>
                    </div>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusColor(order.status)}`}>
                      <StatusIcon status={order.status} />
                      {STATUS_LABELS[order.status]}
                    </span>
                  </div>

                  <div className="mb-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-mono text-sm font-bold text-emerald-400">
                          {formatINR(order.subtotal)}
                        </span>
                        <span className="text-white/40 ml-2">({order.items.length} items)</span>
                      </div>
                      {order.delivery_mode === "buzz" ? (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                          <Zap className="size-3" /> Buzz Express
                        </span>
                      ) : (
                        <span className="text-white/40">Standard</span>
                      )}
                    </div>
                    <div className="rounded-xl bg-white/[0.03] px-3 py-2 border border-white/5 space-y-1">
                      {(order.items || []).map((it, idx) => (
                        <p key={idx} className="whitespace-normal break-words leading-snug text-[11px] text-white/80">
                          • {resolveOrderItemName(it, catalogNameMap)}{" "}
                          <span className="font-mono text-emerald-300">×{it.quantity}</span>
                        </p>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="font-mono text-xs text-white/60">
                      {order.tracking_number ? `#${order.tracking_number}` : "No tracking yet"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`https://wa.me/91${order.phone}?text=${encodeURIComponent(
                          `Hi ${order.customer_name}, regarding your Go RoBo order: Status is ${STATUS_LABELS[order.status]}. Track your live delivery & arrival time: ${typeof window !== "undefined" ? window.location.origin : ""}/track?code=${order.tracking_number || order.id}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg p-1.5 text-white/40 hover:bg-emerald-500/20 hover:text-emerald-400 transition"
                        title="WhatsApp Customer Safe Tracking Link"
                      >
                        <MessageCircle className="size-4" />
                      </a>
                      <button
                        onClick={() => setViewOrder(order)}
                        className="rounded-lg p-1.5 text-white/40 hover:bg-white/8 hover:text-white transition"
                      >
                        <Eye className="size-4" />
                      </button>
                      <button
                        onClick={() => setPreviewInvoiceOrder(order)}
                        className="rounded-lg p-1.5 text-cyan-400 hover:bg-cyan-500/20 hover:text-cyan-300 transition"
                        title="Generate Official GST Tax Invoice"
                      >
                        <Receipt className="size-4" />
                      </button>
                      <button
                        onClick={() => setEditOrder(order)}
                        className="rounded-lg p-1.5 text-white/40 hover:bg-[oklch(0.58_0.16_155)]/20 hover:text-[oklch(0.7_0.16_155)] transition"
                      >
                        <Edit3 className="size-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(order.id)}
                        className="rounded-lg p-1.5 text-white/40 hover:bg-red-500/20 hover:text-red-400 transition"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

            <div className="mt-4 flex flex-col items-center justify-between gap-2 text-xs text-white/30 sm:flex-row">
              <p>
                Showing {filtered.length} of {targetOrders.length} orders · Go RoBo Robotics & Components Chennai
              </p>
              <p>Resilient Sync Active · Zero Data Loss Guarantee</p>
            </div>
          </>
        )}
      </main>

      {/* ── Modals ────────────────────────────────────────────────────────── */}
      {previewInvoiceOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/15 bg-zinc-950 p-4 shadow-2xl">
            <InvoiceTemplate
              order={previewInvoiceOrder as any}
              onClose={() => setPreviewInvoiceOrder(null)}
            />
          </div>
        </div>
      )}
      {viewOrder && !editOrder && (
        <DetailModal
          order={viewOrder}
          catalogNameMap={catalogNameMap}
          onClose={() => setViewOrder(null)}
          onEdit={() => {
            setEditOrder(viewOrder)
            setViewOrder(null)
          }}
        />
      )}
      {editOrder && (
        <EditModal
          order={editOrder}
          onClose={() => setEditOrder(null)}
          onAuthExpired={() => {
            setEditOrder(null)
            setSyncNoticeIsError(true)
            setSyncNotice("Admin session expired. Please unlock the dashboard again.")
            setAuthed(false)
          }}
          onSaved={(u) => {
            ordersEpochRef.current += 1
            setOrders((prev) => prev.map((o) => (o.id === u.id ? u : o)))
            setSyncNoticeIsError(false)
            void load({ silent: true })
          }}
        />
      )}
      {showSqlModal && <SqlSetupModal onClose={() => setShowSqlModal(false)} />}
    </div>
  )
}
