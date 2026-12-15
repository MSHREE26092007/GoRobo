"use client"

import React, { useState } from "react"
import Link from "next/link"
import {
  Camera,
  Download,
  FileText,
  Package,
  Calendar,
  Truck,
  Zap,
  CheckCircle2,
  Clock,
  ArrowRight,
  ExternalLink,
  Phone,
} from "lucide-react"
import { useAuth } from "@/components/auth-context"
import { formatINR } from "@/lib/products"
import { sanitizeInvoicePdfFilename } from "@/lib/orders-local"
import { InvoiceTemplate, InvoiceData } from "@/components/InvoiceTemplate"

interface OrderCardProps {
  order: InvoiceData
  onTrack?: (trackingCode: string) => void
}

export function OrderCard({ order, onTrack }: OrderCardProps) {
  const { isAuthenticated, openAuthModal } = useAuth()
  const [downloadError, setDownloadError] = useState("")
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)

  const items = order.items || []
  const subtotal = order.subtotal || items.reduce((sum, it) => sum + (it.price || 0) * it.quantity, 0)
  const total = subtotal

  const orderDate = new Date(order.created_at).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "delivered":
        return {
          bg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
          icon: CheckCircle2,
          label: "Delivered",
        }
      case "shipped":
      case "out_for_delivery":
        return {
          bg: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
          icon: Truck,
          label: "In Transit",
        }
      case "processing":
      case "confirmed":
        return {
          bg: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
          icon: Clock,
          label: "Processing",
        }
      default:
        return {
          bg: "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20",
          icon: Package,
          label: "Order Placed",
        }
    }
  }

  const badge = getStatusBadge(order.status)
  const BadgeIcon = badge.icon

  const invoicePdfUrl = "/api/pdf?orderId=" + encodeURIComponent(order.id)
  const invoicePdfFilename = sanitizeInvoicePdfFilename(order.id)

  const handleDownloadInvoice = async () => {
    setDownloadError("")
    if (!isAuthenticated) {
      openAuthModal()
      return
    }
    setIsDownloading(true)
    try {
      const res = await fetch(invoicePdfUrl, { credentials: "same-origin" })
      if (res.status === 401 || res.status === 403) {
        setDownloadError("Sign in with the account or verified phone number used for this order.")
        return
      }
      if (!res.ok || !res.headers.get("content-type")?.includes("application/pdf")) throw new Error("Invoice unavailable")
      const blob = await res.blob()
      const objectUrl = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = objectUrl
      a.download = invoicePdfFilename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(objectUrl)
    } catch {
      setDownloadError("Could not download this invoice. Please try again.")
    } finally {
      setTimeout(() => setIsDownloading(false), 800)
    }
  }

  return (
    <>
      <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 sm:p-6 transition-all duration-200 hover:border-border/80 hover:shadow-lg">
        {/* Top bar with Order ID, Date, and Status */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-foreground">
                  #{order.id}
                </span>
                {order.delivery_mode === "buzz" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 border border-amber-500/30">
                    <Zap className="h-3 w-3 fill-amber-500" />
                    <span>⚡ Buzz (2-4h)</span>
                  </span>
                ) : (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    Normal Delivery
                  </span>
                )}
              </div>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                <Calendar className="h-3 w-3" />
                <span>Placed on {orderDate}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${badge.bg}`}
            >
              <BadgeIcon className="h-3.5 w-3.5" />
              <span>{badge.label}</span>
            </div>
          </div>
        </div>

        {/* Auto-Generated Invoice Notice on Delivery */}
        {order.status === "delivered" && (
          <div className="my-3 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
            <span className="flex items-center gap-1.5 font-bold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Official Tax Invoice Auto-Generated</span>
            </span>
            <span className="font-mono text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded text-emerald-700 dark:text-emerald-300">
              {order.invoice_number || `INV-${order.tracking_number || order.id.slice(0, 8).toUpperCase()}`}
            </span>
          </div>
        )}

        {/* Itemized List */}
        <div className="my-4 space-y-2.5">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between rounded-xl bg-muted/40 p-3 text-xs transition-colors hover:bg-muted/70"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-background text-muted-foreground font-mono font-bold text-[11px] border border-border">
                  {item.quantity}×
                </div>
                <div>
                  <p className="font-semibold text-foreground">
                    {item.name || item.itemId || "Electronic Hardware Component"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Unit: {formatINR(item.price || 0)}
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="font-bold text-foreground">
                  {formatINR((item.price || 0) * item.quantity)}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Pricing Summary & Action Footer */}
        <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-border/60 pt-4">
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-muted-foreground">Order Total:</span>
            <span className="text-lg font-black text-foreground">
              {formatINR(total)}
            </span>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {order.tracking_number && onTrack && (
              <button
                onClick={() => onTrack(order.tracking_number!)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors"
              >
                <Truck className="h-3.5 w-3.5 text-muted-foreground" />
                <span>Track {order.tracking_number}</span>
              </button>
            )}

            <button
              onClick={() => setIsPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors"
            >
              <FileText className="h-3.5 w-3.5 text-blue-500" />
              <span>View Invoice</span>
            </button>

            {/* Explicit Required "Download Bill / Invoice" button */}
            <button
              onClick={handleDownloadInvoice}
              disabled={isDownloading}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-md active:scale-98 transition-all ${
                order.status === "delivered"
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 shadow-emerald-500/20 hover:from-emerald-500 hover:to-teal-500"
                  : "bg-gradient-to-r from-blue-600 to-indigo-600 shadow-blue-500/20 hover:from-blue-500 hover:to-indigo-500"
              }`}
            >
              <Download className={`h-3.5 w-3.5 ${isDownloading ? "animate-bounce" : ""}`} />
              <span>{!isAuthenticated ? "Sign in to download invoice" : isDownloading ? "Generating PDF..." : order.status === "delivered" ? "Download Tax Invoice (Delivered)" : "Download Bill / Invoice"}</span>
            </button>

            {order.status === "delivered" && (
              <Link
                href={`/received-photos?code=${encodeURIComponent(order.id)}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25 transition-colors"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Verify parcel delivery</span>
              </Link>
            )}
          </div>
          {downloadError && <p role="alert" className="mt-2 text-sm text-destructive">{downloadError}</p>}
        </div>
      </div>

      {/* Invoice Modal Preview */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative my-8 w-full max-w-4xl">
            <InvoiceTemplate order={order} onClose={() => setIsPreviewOpen(false)} />
          </div>
        </div>
      )}
    </>
  )
}
