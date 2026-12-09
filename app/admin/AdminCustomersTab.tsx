"use client"

import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from "react"
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  IndianRupee,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Truck,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react"
import type { CustomerRecord } from "@/lib/customers-local"
import { formatCustomerPhoneDisplay, STATUS_LABELS, type Order } from "@/lib/orders-local"
import { formatINR } from "@/lib/products"

function getWhatsAppPhoneDigits(phone?: string | null): string | null {
  const formatted = formatCustomerPhoneDisplay(String(phone || ""))
  const digits = formatted.replace(/\D/g, "")
  return digits.length >= 10 && digits.length <= 15 ? digits : null
}

interface AdminCustomersTabProps {
  orders?: Order[]
  onOpenInvoiceModal?: (order: Order) => void
  onSelectOrder?: (order: Order) => void
}

type FilterSegment = "all" | "custom" | "repeat" | "buzz"

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

function getDeliveryModeMeta(mode?: Order["delivery_mode"]) {
  if (mode === "buzz") {
    return {
      isExpress: true,
      fullLabel: "Buzz Delivery",
      shortLabel: "Buzz",
      badgeLabel: "⚡ Buzz",
    }
  }
  if (mode === "bolt") {
    return {
      isExpress: true,
      fullLabel: "Bolt Delivery",
      shortLabel: "Bolt",
      badgeLabel: "⚡ Bolt",
    }
  }
  return {
    isExpress: false,
    fullLabel: "Normal Delivery",
    shortLabel: "Normal",
    badgeLabel: "Normal",
  }
}

function useModalFocusTrap(dialogRef: RefObject<HTMLDivElement | null>, onClose: () => void) {
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const dialogEl = dialogRef.current
    if (!dialogEl) return

    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

    const focusable = Array.from(dialogEl.querySelectorAll<HTMLElement>(focusableSelector))
    ;(focusable[0] ?? dialogEl).focus()

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key !== "Tab" || !dialogRef.current) return
      const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector))
      if (items.length === 0) {
        e.preventDefault()
        dialogRef.current.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("keydown", handleKeyDown)
      previousFocus?.focus?.()
    }
  }, [dialogRef, onClose])
}

function CustomerFormModal({
  initialCustomer,
  onClose,
  onSaved,
}: {
  initialCustomer?: CustomerRecord | null
  onClose: () => void
  onSaved: (saved: CustomerRecord) => void
}) {
  const hasPersistedProfile = Boolean(initialCustomer && initialCustomer.source !== "live")
  const isEditing = Boolean(initialCustomer)
  const [name, setName] = useState(initialCustomer?.name || "")
  const [customName, setCustomName] = useState(initialCustomer?.custom_name || "")
  const [phone, setPhone] = useState(initialCustomer?.phone || "")
  const [email, setEmail] = useState(initialCustomer?.email || "")
  const [mapsUrl, setMapsUrl] = useState(initialCustomer?.maps_url || "")
  const [address, setAddress] = useState(initialCustomer?.doorstep_address || "")
  const [notes, setNotes] = useState(initialCustomer?.notes || "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const savingRef = useRef(false)
  const safeClose = useCallback(() => {
    if (!savingRef.current) onClose()
  }, [onClose])

  const dialogRef = useRef<HTMLDivElement>(null)
  useModalFocusTrap(dialogRef, safeClose)

  const titleId = useId()
  const nameId = useId()
  const customId = useId()
  const phoneId = useId()
  const emailId = useId()
  const mapsId = useId()
  const addressId = useId()
  const notesId = useId()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const submitTarget = initialCustomer
    const trimmedName = name.trim()
    const trimmedPhone = phone.trim()
    if (!trimmedName || !trimmedPhone) {
      setError("Customer name and mobile number are required.")
      return
    }
    setSaving(true)
    savingRef.current = true
    try {
      const trimmedCustom = customName.trim()
      const trimmedEmail = email.trim()
      const trimmedMaps = mapsUrl.trim()
      const trimmedAddress = address.trim()
      const trimmedNotes = notes.trim()

      let payload: Record<string, unknown>
      if (hasPersistedProfile && submitTarget) {
        const diff: Record<string, unknown> = { id: submitTarget.id }
        if (trimmedName !== (submitTarget.name || "").trim()) diff.name = trimmedName
        if (trimmedCustom !== (submitTarget.custom_name || "").trim()) {
          diff.custom_name = trimmedCustom || null
        }
        if (trimmedPhone !== (submitTarget.phone || "").trim()) diff.phone = trimmedPhone
        if (trimmedEmail !== (submitTarget.email || "").trim()) {
          diff.email = trimmedEmail || null
        }
        if (trimmedMaps !== (submitTarget.maps_url || "").trim()) {
          diff.maps_url = trimmedMaps || null
        }
        if (trimmedAddress !== (submitTarget.doorstep_address || "").trim()) {
          diff.doorstep_address = trimmedAddress || null
        }
        if (trimmedNotes !== (submitTarget.notes || "").trim()) {
          diff.notes = trimmedNotes || null
        }
        payload = diff
      } else {
        payload = {
          name: trimmedName,
          ...(trimmedCustom ? { custom_name: trimmedCustom } : {}),
          phone: trimmedPhone,
          ...(trimmedEmail ? { email: trimmedEmail } : {}),
          ...(trimmedMaps ? { maps_url: trimmedMaps } : {}),
          ...(trimmedAddress ? { doorstep_address: trimmedAddress } : {}),
          ...(trimmedNotes ? { notes: trimmedNotes } : {}),
        }
      }

      const res = await fetch("/api/admin/customers", {
        method: hasPersistedProfile ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success || !data?.customer) {
        setError(data?.error || "Failed to save customer record.")
        return
      }
      onSaved(data.customer as CustomerRecord)
    } catch {
      setError("Network error while saving customer.")
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={safeClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-lg rounded-2xl border border-white/10 bg-[oklch(0.14_0.025_155)] p-6 shadow-2xl max-h-[90vh] overflow-y-auto outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 id={titleId} className="text-lg font-bold text-white" style={{ fontFamily: "DM Sans, sans-serif" }}>
              {isEditing ? "Edit Customer Profile" : "Add Custom Customer"}
            </h3>
            <p className="text-xs text-white/50">
              Automatically links matching orders by normalized phone number (or name fallback) in Neon Postgres.
            </p>
          </div>
          <button
            type="button"
            onClick={safeClose}
            disabled={saving}
            aria-label="Close customer form"
            className="rounded-lg p-1.5 text-white/40 hover:bg-white/8 hover:text-white disabled:opacity-40 transition"
          >
            <X className="size-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={nameId} className="mb-1 block text-xs font-medium text-white/60">
                Customer Name *
              </label>
              <input
                id={nameId}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Harshan (Harshan B)"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[oklch(0.58_0.16_155)]"
                required
              />
            </div>
            <div>
              <label htmlFor={customId} className="mb-1 block text-xs font-medium text-white/60">
                Custom Display Tag / Alias
              </label>
              <input
                id={customId}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Harshan"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[oklch(0.58_0.16_155)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={phoneId} className="mb-1 block text-xs font-medium text-white/60">
                Mobile Phone *
              </label>
              <input
                id={phoneId}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="8248231897"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 font-mono text-sm text-white outline-none focus:border-[oklch(0.58_0.16_155)]"
                required
              />
            </div>
            <div>
              <label htmlFor={emailId} className="mb-1 block text-xs font-medium text-white/60">
                Email (Optional)
              </label>
              <input
                id={emailId}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@example.com"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[oklch(0.58_0.16_155)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor={mapsId} className="mb-1 block text-xs font-medium text-white/60">
              Google Maps Link (Optional)
            </label>
            <input
              id={mapsId}
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              placeholder="https://maps.app.goo.gl/..."
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white outline-none focus:border-[oklch(0.58_0.16_155)]"
            />
          </div>

          <div>
            <label htmlFor={addressId} className="mb-1 block text-xs font-medium text-white/60">
              Delivery Address / Landmark
            </label>
            <input
              id={addressId}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Doorstep address, hostel, or lab name"
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[oklch(0.58_0.16_155)]"
            />
          </div>

          <div>
            <label htmlFor={notesId} className="mb-1 block text-xs font-medium text-white/60">
              Notes / Order Summary Mention
            </label>
            <textarea
              id={notesId}
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summary notes about this customer or custom orders..."
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white outline-none focus:border-[oklch(0.58_0.16_155)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={safeClose}
              disabled={saving}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white/70 hover:bg-white/10 disabled:opacity-40 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[oklch(0.58_0.16_155)] px-4 py-2 text-xs font-semibold text-white hover:bg-[oklch(0.62_0.17_155)] disabled:opacity-50 transition cursor-pointer"
            >
              <CheckCircle2 className="size-3.5" />
              {saving ? "Saving..." : isEditing ? "Update Customer" : "Save Customer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function CustomerOrdersModal({
  customer,
  onClose,
  onEditCustomer,
  onOpenInvoiceModal,
  onSelectOrder,
}: {
  customer: CustomerRecord
  onClose: () => void
  onEditCustomer: () => void
  onOpenInvoiceModal?: (order: Order) => void
  onSelectOrder?: (order: Order) => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useModalFocusTrap(dialogRef, onClose)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[oklch(0.14_0.025_155)] p-6 shadow-2xl max-h-[90vh] overflow-y-auto outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 id={titleId} className="text-xl font-bold text-white" style={{ fontFamily: "DM Sans, sans-serif" }}>
                {customer.name}
              </h3>
              {customer.custom_name && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  Custom: {customer.custom_name}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-white/60">
              <span className="inline-flex items-center gap-1 font-mono">
                <Phone className="size-3 text-emerald-400" />
                {formatCustomerPhoneDisplay(customer.phone)}
              </span>
              {customer.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="size-3 text-cyan-400" />
                  {customer.email}
                </span>
              )}
              {customer.maps_url && (
                <a
                  href={customer.maps_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[oklch(0.72_0.16_155)] hover:underline"
                >
                  <MapPin className="size-3" />
                  Open Map Location
                  <ExternalLink className="size-3" />
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onEditCustomer}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10 transition cursor-pointer"
            >
              <Edit3 className="size-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close customer order drawer"
              className="rounded-lg p-1.5 text-white/40 hover:bg-white/8 hover:text-white transition"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {/* Metrics Summary */}
        <div className="mb-4 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-white/8 bg-white/4 p-3">
            <span className="text-[11px] text-white/50 block">Total Orders</span>
            <span className="font-mono text-lg font-bold text-white">{customer.order_count}</span>
          </div>
          <div className="rounded-xl border border-white/8 bg-white/4 p-3">
            <span className="text-[11px] text-white/50 block">Total Spend</span>
            <span className="font-mono text-lg font-bold text-emerald-400">
              {formatINR(customer.total_spent)}
            </span>
          </div>
          <div className="rounded-xl border border-white/8 bg-white/4 p-3">
            <span className="text-[11px] text-white/50 block">Last Order</span>
            <span className="font-mono text-sm font-semibold text-white">
              {formatShortDate(customer.last_order_at)}
            </span>
          </div>
        </div>

        {customer.notes && (
          <div className="mb-4 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200/90 leading-relaxed">
            <strong className="text-amber-300">Customer Note:</strong> {customer.notes}
          </div>
        )}

        {/* Order History */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-white/50">
            Mentioned &amp; Recorded Orders ({customer.orders.length})
          </h4>
          {customer.orders.length === 0 ? (
            <div className="rounded-xl border border-white/8 bg-white/3 p-6 text-center text-xs text-white/40">
              No orders linked yet for this customer.
            </div>
          ) : (
            customer.orders.map((order, idx) => (
              <div
                key={order.id}
                className="rounded-xl border border-white/10 bg-white/4 p-4 transition hover:border-white/20"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                      Order #{customer.orders.length - idx}
                    </span>
                    <span className="text-xs font-medium text-white/80">
                      {formatShortDate(order.created_at)}
                    </span>
                    {(() => {
                      const modeMeta = getDeliveryModeMeta(order.delivery_mode)
                      return modeMeta.isExpress ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                          <Zap className="size-3" />
                          {modeMeta.fullLabel}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/6 px-2 py-0.5 text-[11px] text-white/70">
                          <Truck className="size-3" />
                          {modeMeta.fullLabel}
                        </span>
                      )
                    })()}
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                      {STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-bold text-emerald-400">
                      {formatINR(order.subtotal)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5">
                  {(order.items || []).map((item, i) => {
                    const qty = Number(item.quantity || 1)
                    const unit = Number(item.price || 0)
                    return (
                      <div key={i} className="flex items-center justify-between gap-3 text-xs">
                        <span className="text-white/80">
                          {item.name || `Catalog SKU #${item.itemId}`}{" "}
                          <span className="font-mono text-white/45">× {qty}</span>
                        </span>
                        <span className="shrink-0 font-mono text-white/75">
                          {unit > 0 ? formatINR(unit * qty) : "—"}
                        </span>
                      </div>
                    )
                  })}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-2.5 text-[11px] text-white/45">
                  <span className="font-mono">
                    Tracking: {order.tracking_number || order.id.slice(0, 8)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {onSelectOrder && (
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/10 transition cursor-pointer"
                      >
                        <Eye className="size-3" />
                        Inspect
                      </button>
                    )}
                    {onOpenInvoiceModal && (
                      <button
                        type="button"
                        onClick={() => onOpenInvoiceModal(order)}
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] text-cyan-300 hover:bg-cyan-500/20 transition cursor-pointer"
                      >
                        <Receipt className="size-3" />
                        Invoice
                      </button>
                    )}
                    <a
                      href={`/api/pdf?orderId=${encodeURIComponent(order.id)}&status=${encodeURIComponent(order.status)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/20 transition"
                    >
                      <FileText className="size-3" />
                      PDF
                    </a>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

/** Admin Customer List Tab displaying synced & custom customers with linked orders. */
export function AdminCustomersTab({
  onOpenInvoiceModal,
  onSelectOrder,
}: AdminCustomersTabProps) {
  const [customers, setCustomers] = useState<CustomerRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [noticeTone, setNoticeTone] = useState<"success" | "warning" | "error">("success")
  const [search, setSearch] = useState("")
  const [segment, setSegment] = useState<FilterSegment>("all")
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null)
  const [formCustomer, setFormCustomer] = useState<CustomerRecord | null | undefined>(undefined)

  const searchId = useId()

  const loadCustomers = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await fetch("/api/admin/customers", {
        credentials: "include",
        cache: "no-store",
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data && Array.isArray(data.customers)) {
        setCustomers(data.customers as CustomerRecord[])
      } else {
        setLoadError((data && typeof data.error === "string" && data.error) || "Failed to load customer directory.")
      }
    } catch (err) {
      console.error("[AdminCustomersTab] Load failed:", err)
      setLoadError("Network error while loading customer directory.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCustomers()
  }, [loadCustomers])

  async function handleSyncArchive() {
    setSyncing(true)
    setNotice(null)
    try {
      const res = await fetch("/api/admin/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "sync-historical" }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data && Array.isArray(data.customers)) {
        setCustomers(data.customers as CustomerRecord[])
        setLoadError(null)
        if (data.sourceUnavailable) {
          setNoticeTone("warning")
          setNotice("Order history source is temporarily unavailable; existing directory kept unchanged.")
        } else {
          setNoticeTone(data.refreshWarning ? "warning" : "success")
          setNotice(
            `Synced ${data.syncedCount ?? 0} archive customer record(s) with Neon Postgres.${
              data.refreshWarning ? ` (${data.refreshWarning})` : ""
            }`
          )
        }
      } else if (res.ok && data?.success) {
        setNoticeTone(data.sourceUnavailable || data.refreshWarning ? "warning" : "success")
        setNotice(
          data.refreshWarning ||
            `Synced ${data.syncedCount ?? 0} archive customer record(s). Refresh to reload merged rows.`
        )
      } else {
        setNoticeTone("error")
        setNotice(data?.error || "Could not sync historical customer archive.")
      }
    } catch {
      setNoticeTone("error")
      setNotice("Could not sync historical customer archive.")
    } finally {
      setSyncing(false)
    }
  }

  async function handleDeleteCustomer(customer: CustomerRecord) {
    if (!window.confirm(`Remove "${customer.name}" from custom customer directory? Underlying orders are kept.`)) {
      return
    }
    try {
      const res = await fetch(`/api/admin/customers?id=${encodeURIComponent(customer.id)}`, {
        method: "DELETE",
        credentials: "include",
      })
      const data = await res.json().catch(() => null)
      if (res.ok) {
        setNoticeTone("success")
        setNotice(`Removed "${customer.name}" from the custom customer directory.`)
        await loadCustomers()
      } else {
        setNoticeTone("error")
        setNotice(data?.error || `Failed to remove "${customer.name}".`)
      }
    } catch (err) {
      console.error("Failed to remove customer:", err)
      setNoticeTone("error")
      setNotice(`Network error while removing "${customer.name}".`)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return customers.filter((c) => {
      if (segment === "custom" && !c.custom_name && c.source !== "custom") return false
      if (segment === "repeat" && c.order_count < 2) return false
      if (segment === "buzz" && c.buzz_order_count === 0) return false
      if (!q) return true

      const inProfile =
        c.name.toLowerCase().includes(q) ||
        (c.custom_name || "").toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q) ||
        (c.notes || "").toLowerCase().includes(q)
      if (inProfile) return true

      return c.orders.some(
        (o) =>
          (o.tracking_number || "").toLowerCase().includes(q) ||
          o.items.some((it) => (it.name || it.itemId || "").toLowerCase().includes(q))
      )
    })
  }, [customers, search, segment])

  const stats = useMemo(() => {
    const totalRevenue = customers.reduce((sum, c) => sum + Number(c.total_spent || 0), 0)
    const repeatCount = customers.filter((c) => c.order_count >= 2).length
    const customCount = customers.filter((c) => Boolean(c.custom_name) || c.source === "custom").length
    const totalOrdersCount = customers.reduce((sum, c) => sum + c.order_count, 0)
    return { totalRevenue, repeatCount, customCount, totalOrdersCount }
  }, [customers])

  return (
    <div className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Users className="size-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white" style={{ fontFamily: "DM Sans, sans-serif" }}>
              Customer Directory &amp; Order Ledger
            </h2>
          </div>
          <p className="mt-1 text-xs text-white/55">
            Custom profiles, Neon live orders, and synced historical customer records in one searchable view.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSyncArchive()}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-xs font-medium text-white/80 hover:bg-white/10 disabled:opacity-50 transition cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span>{syncing ? "Syncing..." : "Sync Archive"}</span>
          </button>
          <button
            type="button"
            onClick={() => setFormCustomer(null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[oklch(0.58_0.16_155)] px-3.5 py-2 text-xs font-semibold text-white shadow-md hover:bg-[oklch(0.62_0.17_155)] transition cursor-pointer"
          >
            <UserPlus className="size-3.5" />
            <span>Add Custom Customer</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
            noticeTone === "error"
              ? "border-red-500/35 bg-red-500/10 text-red-200"
              : noticeTone === "warning"
                ? "border-amber-500/35 bg-amber-500/10 text-amber-200"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="text-white/70 hover:text-white"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-white/4 p-4">
          <div className="flex items-center justify-between text-xs text-white/50">
            <span>Total Customers</span>
            <Users className="size-4 text-emerald-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-white">{customers.length}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/4 p-4">
          <div className="flex items-center justify-between text-xs text-white/50">
            <span>Custom / Featured</span>
            <Sparkles className="size-4 text-amber-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-300">{stats.customCount}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/4 p-4">
          <div className="flex items-center justify-between text-xs text-white/50">
            <span>Repeat Customers</span>
            <Package className="size-4 text-cyan-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-cyan-300">{stats.repeatCount}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/4 p-4">
          <div className="flex items-center justify-between text-xs text-white/50">
            <span>Customer Order Value</span>
            <IndianRupee className="size-4 text-emerald-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-400">
            {formatINR(stats.totalRevenue)}
          </p>
          <p className="text-[11px] text-white/40">{stats.totalOrdersCount} linked orders</p>
        </div>
      </div>

      {/* Search & Filter Pills */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <label htmlFor={searchId} className="sr-only">
            Search customers
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/30" />
          <input
            id={searchId}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name (e.g. Harshan), phone, product ordered, or tracking code..."
            className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 pl-9 pr-4 text-sm text-white placeholder-white/30 outline-none focus:border-[oklch(0.58_0.16_155)]/50 transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `All (${customers.length})` },
              { id: "custom", label: `Custom (${stats.customCount})` },
              { id: "repeat", label: `Repeat (${stats.repeatCount})` },
              { id: "buzz", label: "⚡ Buzz Users" },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setSegment(pill.id)}
              className={`rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                segment === pill.id
                  ? "bg-[oklch(0.58_0.16_155)] text-white shadow-sm"
                  : "border border-white/10 bg-white/5 text-white/60 hover:bg-white/10"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Table */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/8 bg-white/2 py-16 text-white/40">
          <RefreshCw className="mb-3 size-7 animate-spin" />
          <p className="text-sm">Loading customers from Neon Postgres...</p>
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-red-500/25 bg-red-500/8 py-14 text-center text-red-200">
          <Users className="mx-auto mb-2 size-8 opacity-60" />
          <p className="text-sm font-medium">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadCustomers()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-red-400/35 bg-red-500/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500/25 transition cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
            Retry
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/8 bg-white/3 py-14 text-center text-white/50">
          <Users className="mx-auto mb-2 size-8 opacity-40" />
          <p className="text-sm">No customers match your filter.</p>
          <button
            type="button"
            onClick={() => setFormCustomer(null)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[oklch(0.58_0.16_155)] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="size-3.5" />
            Add Custom Customer
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/2">
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/8 bg-white/4 text-xs uppercase tracking-wider text-white/40">
                <tr>
                  <th className="px-4 py-3.5 font-medium">Customer</th>
                  <th className="px-4 py-3.5 font-medium">Contact</th>
                  <th className="px-4 py-3.5 font-medium">Orders Summary</th>
                  <th className="px-4 py-3.5 font-medium">Total Spend</th>
                  <th className="px-4 py-3.5 font-medium">Last Order</th>
                  <th className="px-4 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((customer) => (
                  <tr key={customer.id} className="hover:bg-white/4 transition">
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white">{customer.name}</span>
                        {customer.custom_name && (
                          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            {customer.custom_name}
                          </span>
                        )}
                      </div>
                      {customer.notes && (
                        <p className="mt-1 max-w-md whitespace-normal break-words text-xs leading-relaxed text-white/55">
                          {customer.notes}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-xs text-white/75">
                      <div>{formatCustomerPhoneDisplay(customer.phone)}</div>
                      {customer.email && (
                        <div className="mt-0.5 font-sans text-[11px] text-white/45">{customer.email}</div>
                      )}
                      {customer.maps_url && (
                        <a
                          href={customer.maps_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 font-sans text-[11px] text-[oklch(0.72_0.16_155)] hover:underline"
                        >
                          <MapPin className="size-3" />
                          Map
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <span className="rounded-full border border-white/15 bg-white/8 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                          {customer.order_count} order{customer.order_count !== 1 ? "s" : ""}
                        </span>
                        {customer.buzz_order_count > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            <Zap className="size-2.5" />
                            Buzz × {customer.buzz_order_count}
                          </span>
                        )}
                      </div>
                      <div className="space-y-2 text-xs text-white/75">
                        {customer.orders.slice(0, 2).map((o) => (
                          <div key={o.id} className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 border border-white/5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-white/50">{formatShortDate(o.created_at)}</span>
                              <span>·</span>
                              <span className="font-mono font-semibold text-emerald-300">
                                {formatINR(o.subtotal)}
                              </span>
                              <span className="text-[11px] text-white/50">
                                ({getDeliveryModeMeta(o.delivery_mode).shortLabel})
                              </span>
                            </div>
                            {o.items && o.items.length > 0 && (
                              <div className="mt-1 space-y-0.5 text-[11px] text-white/60">
                                {o.items.map((it, i) => (
                                  <p key={i} className="whitespace-normal break-words leading-snug">
                                    • {it.name || it.itemId} × {it.quantity}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                        {customer.orders.length > 2 && (
                          <span className="text-[11px] text-white/40">
                            +{customer.orders.length - 2} earlier order(s)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-sm font-bold text-emerald-400">
                      {formatINR(customer.total_spent)}
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-xs text-white/60">
                      {formatShortDate(customer.last_order_at)}
                    </td>
                    <td className="px-4 py-3.5 align-top text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {(() => {
                          const waPhone = getWhatsAppPhoneDigits(customer.phone)
                          if (!waPhone) return null
                          return (
                            <a
                              href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                                `Hi ${customer.custom_name || customer.name}, thanks for shopping with Go RoBo Chennai!`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Message on WhatsApp"
                              aria-label={`Message ${customer.name} on WhatsApp`}
                              className="rounded-lg p-1.5 text-white/40 hover:bg-emerald-500/20 hover:text-emerald-400 transition"
                            >
                              <MessageCircle className="size-4" />
                            </a>
                          )
                        })()}
                        <button
                          type="button"
                          onClick={() => setSelectedCustomer(customer)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white/80 hover:bg-white/12 transition cursor-pointer"
                        >
                          <Eye className="size-3.5" />
                          Orders
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormCustomer(customer)}
                          title="Edit customer profile"
                          aria-label={`Edit ${customer.name}`}
                          className="rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-white transition cursor-pointer"
                        >
                          <Edit3 className="size-4" />
                        </button>
                        {customer.source !== "live" && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteCustomer(customer)}
                            title="Delete customer profile"
                            aria-label={`Delete ${customer.name}`}
                            className="rounded-lg p-1.5 text-white/40 hover:bg-red-500/20 hover:text-red-400 transition cursor-pointer"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="divide-y divide-white/8 lg:hidden">
            {filtered.map((customer) => (
              <div key={customer.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-white">{customer.name}</span>
                      {customer.custom_name && (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          {customer.custom_name}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-white/55">
                      {formatCustomerPhoneDisplay(customer.phone)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-sm font-bold text-emerald-400">
                      {formatINR(customer.total_spent)}
                    </span>
                    <span className="block text-[11px] text-white/45">
                      {customer.order_count} order{customer.order_count !== 1 ? "s" : ""}
                    </span>
                  </div>
                </div>

                {customer.orders.slice(0, 2).map((o) => (
                  <div
                    key={o.id}
                    className="rounded-lg bg-white/4 px-3 py-2 text-xs text-white/75 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span>
                        {formatShortDate(o.created_at)} ·{" "}
                        {getDeliveryModeMeta(o.delivery_mode).badgeLabel}
                      </span>
                      <span className="font-mono font-semibold text-emerald-300">
                        {formatINR(o.subtotal)}
                      </span>
                    </div>
                    {o.items && o.items.length > 0 && (
                      <div className="space-y-0.5 text-[11px] text-white/60">
                        {o.items.map((it, i) => (
                          <p key={i} className="whitespace-normal break-words leading-snug">
                            • {it.name || it.itemId} × {it.quantity}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(customer)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    <Eye className="size-3.5" />
                    View Orders
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormCustomer(customer)}
                    title="Edit customer profile"
                    aria-label={`Edit ${customer.name}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-white/75 cursor-pointer"
                  >
                    <Edit3 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedCustomer && (
        <CustomerOrdersModal
          customer={selectedCustomer}
          onClose={() => setSelectedCustomer(null)}
          onEditCustomer={() => {
            const target = selectedCustomer
            setSelectedCustomer(null)
            setFormCustomer(target)
          }}
          onOpenInvoiceModal={
            onOpenInvoiceModal
              ? (order) => {
                  setSelectedCustomer(null)
                  onOpenInvoiceModal(order)
                }
              : undefined
          }
          onSelectOrder={
            onSelectOrder
              ? (order) => {
                  setSelectedCustomer(null)
                  onSelectOrder(order)
                }
              : undefined
          }
        />
      )}

      {formCustomer !== undefined && (
        <CustomerFormModal
          initialCustomer={formCustomer}
          onClose={() => setFormCustomer(undefined)}
          onSaved={() => {
            setFormCustomer(undefined)
            void loadCustomers()
          }}
        />
      )}
    </div>
  )
}
