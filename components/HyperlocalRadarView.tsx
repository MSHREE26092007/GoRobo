"use client"

import React, { useState, useEffect } from "react"
import {
  Clock,
  MapPin,
  Building2,
  Package,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Radio,
  RefreshCw,
  Lock,
  ChevronDown,
  ChevronUp,
  Zap,
} from "lucide-react"

export interface HyperlocalRadarViewProps {
  orderId: string
  trackingNumber?: string | null
  deliveryMode?: string | null
  status: string
  statusLabel?: string
  rawEta?: string | null
  destinationAddress?: string | null
  customerName?: string
  orderTotal?: number | null
  createdAt?: string
  onRefresh?: () => void
  isRefreshing?: boolean
}

export function HyperlocalRadarView({
  orderId,
  trackingNumber,
  deliveryMode = "buzz",
  status,
  statusLabel,
  rawEta,
  destinationAddress,
  customerName,
  orderTotal,
  createdAt,
  onRefresh,
  isRefreshing = false,
}: HyperlocalRadarViewProps) {
  const [showPackingDetails, setShowPackingDetails] = useState(false)
  const [progressPercent, setProgressPercent] = useState(65)

  // Normalize ETA ONLY when admin or courier link supplies an actual time; never invent a demo window
  const displayEta = React.useMemo(() => {
    if (!rawEta) return ""
    const clean = rawEta.trim()
    if (/same-day express|standard courier|ultra-fast priority|hyper-local express live/i.test(clean)) {
      return ""
    }
    const minsMatch = clean.match(/([0-9]+(?:\s*[-–]\s*[0-9]+)?\s*(?:mins?|minutes?|hrs?|hours?))/i)
    if (minsMatch) return minsMatch[1]
    const timeMatch = clean.match(/([0-9]{1,2}:[0-9]{2}\s*(?:am|pm)?)/i)
    if (timeMatch) return `By ${timeMatch[1]}`
    return clean.replace(/^(?:arriving in|eta\s*[:\s-]*)/i, "").trim()
  }, [rawEta])

  const formattedOrderPrice = React.useMemo(() => {
    if (typeof orderTotal !== "number" || orderTotal <= 0) return null
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(orderTotal)
  }, [orderTotal])

  const isCancelled = status === "cancelled"
  const isDelivered = status === "delivered"
  const isInTransit = status === "shipped" || status === "out_for_delivery"
  const isPacked = status === "processing" || isInTransit || isDelivered
  const isConfirmed = status === "confirmed" || isPacked

  // Dynamic progress based on verified status
  useEffect(() => {
    if (status === "cancelled") {
      setProgressPercent(0)
    } else if (status === "delivered") {
      setProgressPercent(100)
    } else if (status === "out_for_delivery" || status === "shipped") {
      setProgressPercent(75)
    } else if (status === "processing") {
      setProgressPercent(40)
    } else if (status === "confirmed") {
      setProgressPercent(20)
    } else {
      setProgressPercent(10)
    }
  }, [status])

  const destinationCity = React.useMemo(() => {
    if (!destinationAddress) return "Your Delivery Address"
    const parts = destinationAddress.split(",")
    return parts.length > 1 ? parts.slice(-2).join(",").trim() : destinationAddress.trim()
  }, [destinationAddress])

  return (
    <div className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-zinc-950 via-zinc-900/90 to-zinc-950 p-6 sm:p-8 backdrop-blur-2xl shadow-[0_0_50px_rgba(16,185,129,0.12)]">
      {/* Background Radar Grid Pattern */}
      <div className="pointer-events-none absolute inset-0 opacity-15 bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:20px_20px]" />
      <div className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -left-20 -bottom-20 size-72 rounded-full bg-cyan-500/10 blur-3xl" />

      {/* ── TOP HEADER: PRIVACY & LIVE TELEMETRY BADGE ── */}
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/10 pb-5">
        <div className="flex items-center gap-3">
          <div className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-black shadow-lg shadow-emerald-500/30">
            <Zap className="size-6 fill-current" />
            <span className="absolute -top-1 -right-1 flex size-3">
              {!isCancelled && !isDelivered && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span className={`relative inline-flex rounded-full size-3 border border-black ${isCancelled ? "bg-rose-500" : "bg-emerald-500"}`} />
            </span>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-300">
                <Radio className="size-3 animate-pulse text-emerald-400" />
                Go RoBo Express Radar
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-mono text-cyan-300">
                <Lock className="size-2.5" />
                Direct Fulfillment Telemetry
              </span>
            </div>
            <h3 className="mt-1 text-base sm:text-lg font-bold text-white tracking-tight">
              Hyperlocal Fulfillment Status
            </h3>
          </div>
        </div>

        {/* Live Sync Button */}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-all hover:bg-white/10 hover:text-white disabled:opacity-50 cursor-pointer active:scale-95"
            title="Refresh live arrival time"
          >
            <RefreshCw className={`size-3.5 ${isRefreshing ? "animate-spin text-emerald-400" : ""}`} />
            <span>{isRefreshing ? "Syncing Time…" : "Sync Live Time"}</span>
          </button>
        )}
      </div>

      {/* ── TIME ALONE SHOWCASE (PROMINENT ARRIVAL COUNTDOWN) ── */}
      <div className="relative mt-6 rounded-2xl border border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-transparent p-5 sm:p-6 backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold uppercase tracking-wider text-emerald-400">
              <Clock className="size-3.5" />
              {isCancelled ? "Order Status" : "Estimated Delivery Time"}
            </span>
            <div className="flex items-baseline gap-2">
              <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight font-mono">
                {isCancelled ? "Cancelled" : isDelivered ? "Delivered" : displayEta || "Awaiting ETA"}
              </h2>
              {!isDelivered && !isCancelled && (
                <span className="rounded-md bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                  {displayEta ? (isInTransit ? "Live Delivery Time" : "Scheduled Time") : "Pending Admin Update"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              {isCancelled
                ? "This order was cancelled and will not be dispatched."
                : isDelivered
                  ? "Your order has been safely handed over at your doorstep."
                  : !displayEta
                    ? "Delivery time will appear as soon as dispatch feeds an estimated arrival time."
                    : isInTransit
                      ? "Express courier partner is en route to your delivery location."
                      : isPacked
                        ? "Your components are packed and awaiting courier handover."
                        : isConfirmed
                          ? "Order confirmed. Components are queued for ESD inspection and packing."
                          : "Order received. Scheduled for dispatch."}
            </p>
          </div>

          <div className="flex flex-col sm:items-end justify-center rounded-xl border border-white/10 bg-black/40 px-4 py-3">
            {formattedOrderPrice && (
              <div className="mb-1.5 flex items-baseline gap-2 border-b border-white/10 pb-1.5 w-full sm:justify-end">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Price</span>
                <span className="text-base font-black font-mono text-emerald-300">{formattedOrderPrice}</span>
              </div>
            )}
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              Current Transit Mode
            </span>
            <span className="mt-0.5 text-sm font-bold text-white capitalize flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${isCancelled ? "bg-rose-400" : isInTransit ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
              {deliveryMode === "buzz" ? "Buzz Express (Same-Day)" : deliveryMode === "bolt" ? "Bolt Hyperlocal Priority" : "Express Courier"}
            </span>
            <span className="text-[10px] font-mono text-emerald-400/80 mt-0.5">
              Order #{orderId.slice(0, 10).toUpperCase()}
            </span>
          </div>
        </div>
      </div>

      {/* ── POINT-TO-POINT JOURNEY VIEW (POINT A ──🛵──> POINT B) ── */}
      <div className="relative mt-6 rounded-2xl border border-white/10 bg-black/50 p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
            Point-to-Point Express Corridor
          </span>
          <span className="text-[11px] font-mono text-emerald-400">
            {isInTransit || isDelivered ? "Direct Route · No Intermediate Stops" : "Scheduled Direct Route"}
          </span>
        </div>

        {/* The Two Points & Trajectory */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          {/* Point A: Go RoBo Central Hub */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 border border-blue-500/40 text-blue-400">
                <Building2 className="size-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-blue-400">
                  Origin (Point A)
                </span>
                <h4 className="text-sm font-bold text-white truncate">
                  Go RoBo Fulfillment Hub
                </h4>
                <p className="text-[11px] text-slate-400">
                  Chennai Central QA & Dispatch Hub
                </p>
              </div>
            </div>
            <div className={`mt-3 flex items-center gap-1 text-[11px] font-medium ${isCancelled ? "text-rose-400" : isPacked ? "text-emerald-400" : "text-slate-400"}`}>
              {isPacked ? <CheckCircle2 className="size-3" /> : <Clock className="size-3" />}
              <span>
                {isCancelled
                  ? "Dispatch Cancelled"
                  : isInTransit || isDelivered
                    ? "Components Sealed & Dispatched"
                    : isPacked
                      ? "ESD Packing in Progress"
                      : isConfirmed
                        ? "Queued for Packing"
                        : "Awaiting Confirmation"}
              </span>
            </div>
          </div>

          {/* Center: Live Transit Track with Moving Indicator */}
          <div className="relative flex flex-col items-center justify-center py-2 px-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-mono text-slate-300">
              <span>{isCancelled ? "Cancelled" : isDelivered ? "Delivered" : displayEta || "Awaiting ETA"}</span>
              <span className="text-slate-500">•</span>
              <span className={`font-semibold ${isCancelled ? "text-rose-400" : isInTransit || isDelivered ? "text-emerald-400" : "text-amber-300"}`}>
                {isCancelled
                  ? "Order Cancelled"
                  : isDelivered
                    ? "Handover Complete"
                    : isInTransit
                      ? "In Direct Transit"
                      : isPacked
                        ? "Packing at Hub"
                        : "Pre-Dispatch"}
              </span>
            </div>

            {/* Track Line */}
            <div className="relative w-full h-3 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-500 via-teal-400 to-emerald-400 transition-all duration-700 rounded-full"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Moving Scooter Marker */}
            <div
              className="mt-2 flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300 shadow-lg shadow-emerald-500/20 transition-all"
            >
              <span className="text-sm">{isCancelled ? "✕" : isInTransit || isDelivered ? "🛵" : "📦"}</span>
              <span>
                {isCancelled
                  ? "Shipment Cancelled"
                  : isDelivered
                    ? "Delivered at Doorstep"
                    : isInTransit
                      ? "Courier Partner Active"
                      : isPacked
                        ? "Ready for Courier Pickup"
                        : "Awaiting Hub Dispatch"}
              </span>
            </div>
          </div>

          {/* Point B: Customer Destination */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400">
                <MapPin className="size-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                  Destination (Point B)
                </span>
                <h4 className="text-sm font-bold text-white truncate">
                  {destinationAddress ? "Customer Doorstep" : "Delivery Address"}
                </h4>
                <p className="text-[11px] text-slate-400 truncate" title={destinationAddress || destinationCity}>
                  {destinationAddress || "Your Specified Delivery Location"}
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-1 text-[11px] font-medium text-slate-300">
              <span className={`size-1.5 rounded-full ${isCancelled ? "bg-rose-400" : isInTransit ? "bg-emerald-400 animate-ping" : "bg-slate-400"}`} />
              <span>
                {isCancelled
                  ? "Delivery Stopped"
                  : isDelivered
                    ? "Order Delivered"
                    : isInTransit
                      ? "Contactless Handover Ready"
                      : "Scheduled Doorstep Destination"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── PACKING & DELIVERY TRANSITION TIMELINE ── */}
      <div className="relative mt-6 rounded-2xl border border-white/10 bg-black/40 p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Package className="size-4 text-cyan-400" />
            <h4 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
              Packing & Delivery Transition Stages
            </h4>
          </div>
          {isPacked && !isCancelled && (
            <button
              type="button"
              onClick={() => setShowPackingDetails(!showPackingDetails)}
              className="flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300 transition cursor-pointer"
            >
              <span>{showPackingDetails ? "Hide QA Seal" : "View QA Inspection Seal"}</span>
              {showPackingDetails ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </button>
          )}
        </div>

        {/* Visual 4-Step Transition Stepper */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {/* Step 1: Packing */}
          <div className={`rounded-xl border p-3 ${
            isCancelled
              ? "border-white/10 bg-white/5 opacity-60"
              : isPacked
                ? "border-emerald-500/30 bg-emerald-500/10"
                : isConfirmed
                  ? "border-cyan-500/40 bg-cyan-500/10"
                  : "border-white/10 bg-white/5 opacity-75"
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-mono font-bold ${isPacked ? "text-emerald-400" : "text-slate-400"}`}>STAGE 1</span>
              {isPacked && !isCancelled ? (
                <CheckCircle2 className="size-4 text-emerald-400" />
              ) : (
                <Clock className="size-4 text-slate-400" />
              )}
            </div>
            <p className="mt-1 text-xs font-bold text-white">Anti-Static Packing</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {isCancelled ? "Cancelled" : isPacked ? "ESD Sealed & Checked" : isConfirmed ? "Queued for ESD Pack" : "Pending Confirmation"}
            </p>
          </div>

          {/* Step 2: Hub Handover */}
          <div className={`rounded-xl border p-3 ${
            isCancelled
              ? "border-white/10 bg-white/5 opacity-60"
              : isInTransit || isDelivered
                ? "border-emerald-500/30 bg-emerald-500/10"
                : isPacked
                  ? "border-cyan-500/40 bg-cyan-500/10"
                  : "border-white/10 bg-white/5 opacity-70"
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-mono font-bold ${isInTransit || isDelivered ? "text-emerald-400" : "text-slate-400"}`}>STAGE 2</span>
              {isInTransit || isDelivered ? (
                <CheckCircle2 className="size-4 text-emerald-400" />
              ) : (
                <Clock className="size-4 text-slate-400" />
              )}
            </div>
            <p className="mt-1 text-xs font-bold text-white">Dispatch Clearance</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {isCancelled ? "Cancelled" : isInTransit || isDelivered ? "Barcode Assigned" : "Awaiting Dispatch"}
            </p>
          </div>

          {/* Step 3: Courier Transit */}
          <div className={`rounded-xl border p-3 ${
            isCancelled
              ? "border-white/10 bg-white/5 opacity-60"
              : isDelivered
                ? "border-emerald-500/30 bg-emerald-500/10"
                : isInTransit
                  ? "border-cyan-500/40 bg-cyan-500/15 ring-1 ring-cyan-500/30"
                  : "border-white/10 bg-white/5 opacity-70"
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-mono font-bold ${isInTransit ? "text-cyan-400" : isDelivered ? "text-emerald-400" : "text-slate-400"}`}>STAGE 3</span>
              {isDelivered ? (
                <CheckCircle2 className="size-4 text-emerald-400" />
              ) : isInTransit ? (
                <Radio className="size-4 text-cyan-400 animate-pulse" />
              ) : (
                <Clock className="size-4 text-slate-400" />
              )}
            </div>
            <p className="mt-1 text-xs font-bold text-white">Hyperlocal Transit</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {isCancelled ? "Cancelled" : isDelivered ? "Completed" : isInTransit ? "Rider on Direct Route" : "Not Yet Dispatched"}
            </p>
          </div>

          {/* Step 4: Destination Delivery */}
          <div className={`rounded-xl border p-3 ${
            isDelivered
              ? "border-emerald-500/40 bg-emerald-500/15 ring-1 ring-emerald-500/40"
              : "border-white/10 bg-white/5 opacity-70"
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-mono font-bold ${isDelivered ? "text-emerald-400" : "text-slate-400"}`}>STAGE 4</span>
              {isDelivered ? (
                <CheckCircle2 className="size-4 text-emerald-400" />
              ) : (
                <Clock className="size-4 text-slate-500" />
              )}
            </div>
            <p className="mt-1 text-xs font-bold text-white">Doorstep Handover</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {isCancelled ? "Cancelled" : isDelivered ? "Delivered & Verified" : isInTransit ? "Approaching Soon" : "Pending Transit"}
            </p>
          </div>
        </div>

        {/* Collapsible Inspection & Packing Seal */}
        {showPackingDetails && isPacked && !isCancelled && (
          <div className="mt-4 rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-4 transition-all">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-cyan-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider font-mono">
                  Go RoBo Certified Anti-Static Packaging Certificate
                </span>
              </div>
              <span className="font-mono text-[10px] text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 px-2 py-0.5 rounded">
                SEAL #GRB-{orderId.slice(-6).toUpperCase()}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-300">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-400" />
                <span>ESD Anti-Static Shielding Sealed</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-400" />
                <span>Components Inspection Passed</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-400" />
                <span>Tamper-Evident Security Seal Applied</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

