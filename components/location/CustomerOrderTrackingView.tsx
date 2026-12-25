"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import Link from "next/link"
import { motion, AnimatePresence } from "framer-motion"
import { OrderSoundControl, useOrderSounds } from "@/components/order-sound-control"
import {
  Camera,
  CheckCircle2,
  Package,
  Radio,
  Zap,
  Truck,
  Sparkles,
  Clock,
  MapPin,
  ShieldCheck,
  RefreshCw,
  Copy,
  Check,
  MessageCircle,
  FileText,
  Lock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Building,
} from "lucide-react"

export interface CustomerOrderTrackingProps {
  order: {
    id: string
    tracking_number?: string | null
    customer_name?: string
    phone?: string
    delivery_mode?: "normal" | "buzz" | "bolt"
    subtotal?: number
    total?: number
    status?: string
    status_label?: string
    estimated_delivery?: string | null
    estimated_delivery_updated_at?: string | null
    delivery_estimate?: string | null
    items?: Array<{
      name?: string
      quantity?: number
      price?: number
      total_price?: number
    }>
    doorstep_address?: string | null
    created_at?: string
    hyperlocal_tracking?: {
      status?: string
      statusText?: string
      eta?: string
      isLive?: boolean
      lastUpdated?: string
    } | null
  }
  onClose?: () => void
  /** Confetti on opening. Off where the order scene has just played. */
  celebrate?: boolean
  isStandalonePage?: boolean
}

export type WorkflowStageKey =
  | "order_placed"
  | "packing"
  | "looking_for_rider"
  | "out_for_delivery"
  | "delivered"

interface WorkflowStep {
  key: WorkflowStageKey
  stageNumber: number
  title: string
  subtitle: string
  detail: string
  icon: React.ElementType
}

const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    key: "order_placed",
    stageNumber: 1,
    title: "Order Placed",
    subtitle: "Verified & Confirmed",
    detail: "Order confirmed and logged in Go RoBo automated dispatch telemetry system.",
    icon: CheckCircle2,
  },
  {
    key: "packing",
    stageNumber: 2,
    title: "ESD Packing & QA",
    subtitle: "Anti-Static Sealed",
    detail: "Robotics components inspected, static-shielded, and barcode sealed in dark store.",
    icon: Package,
  },
  {
    key: "looking_for_rider",
    stageNumber: 3,
    title: "Assigning Rider",
    subtitle: "Hyperlocal Partner",
    detail: "Connecting nearest dispatch rider directly to the fulfillment hub.",
    icon: Radio,
  },
  {
    key: "out_for_delivery",
    stageNumber: 4,
    title: "Out for Delivery",
    subtitle: "Direct Corridor Route",
    detail: "Rider on direct route to your doorstep. Contactless, zero-intermediate-stop dispatch.",
    icon: Zap,
  },
  {
    key: "delivered",
    stageNumber: 5,
    title: "Delivered",
    subtitle: "Doorstep Handover",
    detail: "Package safely handed over at your doorstep. Happy building with Go RoBo!",
    icon: Sparkles,
  },
]

function getActiveStageIndex(status?: string, telemetryStatus?: string): number {
  const s = (status || "").toLowerCase()
  const t = (telemetryStatus || "").toLowerCase()

  if (s === "delivered" || t === "delivered") return 5
  if (s === "out_for_delivery" || t === "out_for_delivery" || t === "arriving" || t === "picked_up") return 4
  if (s === "shipped" || t === "assigned" || t === "heading_to_pickup" || t === "at_pickup") return 3
  if (s === "processing" || s === "confirmed") return 2
  return 1 // order_placed / pending
}

const CUSTOMER_STATUS_MESSAGES: Record<string, string> = {
  pending: "Your order is waiting for confirmation.",
  confirmed: "Your order has been confirmed.",
  processing: "Your order is being prepared.",
  shipped: "Your order has been dispatched.",
  out_for_delivery: "Your order is out for delivery.",
  delivered: "Your order has been delivered.",
  cancelled: "Your order has been cancelled.",
}

export function CustomerOrderTrackingView(props: CustomerOrderTrackingProps) {
  // Reset polling and notification history when a different order is opened.
  return <CustomerOrderTrackingContent key={props.order.id} {...props} />
}

function CustomerOrderTrackingContent({
  order: initialOrder,
  onClose,
  isStandalonePage = false,
  celebrate = true,
}: CustomerOrderTrackingProps) {
  const [order, setOrder] = useState(initialOrder)
  const [showQACert, setShowQACert] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const previousStatus = useRef<{ id: string; status: string } | null>(null)
  const pendingRefresh = useRef<Promise<void> | null>(null)
  const refreshController = useRef<AbortController | null>(null)
  const { play: playOrderSound, prime: primeOrderSounds } = useOrderSounds("customer")
  const statusAnnouncement = CUSTOMER_STATUS_MESSAGES[order.status?.trim().toLowerCase() || ""] || ""

  useEffect(() => {
    const status = order.status?.trim().toLowerCase()
    if (!status) return
    const previous = previousStatus.current
    previousStatus.current = { id: order.id, status }

    // Opening an order or receiving an unchanged poll must stay silent.
    if (!previous || previous.id !== order.id || previous.status === status) return
    const message = CUSTOMER_STATUS_MESSAGES[status]
    if (!message) return

    const sound = status === "delivered" ? "delivered" : status === "cancelled" ? "cancelled" : "status-update"
    void playOrderSound(sound, `customer-status:${order.id}:${status}`)
  }, [order.id, order.status, playOrderSound])

  // Trigger celebration confetti on mount, but never over a cancelled order
  const [cheerful] = useState(order.status !== "cancelled")
  useEffect(() => {
    if (!celebrate || !cheerful) return
    import("canvas-confetti")
      .then((mod) => {
        // The default uses a blob worker, which our Content-Security-Policy blocks: nothing would show.
        const confetti = (mod.default || mod).create(undefined, { resize: true, useWorker: false })
        void confetti({
          disableForReducedMotion: true,
          particleCount: 90,
          spread: 80,
          origin: { y: 0.6 },
          colors: ["#10b981", "#06b6d4", "#f59e0b", "#3b82f6", "#a855f7"],
        })
      })
      .catch(() => {})
  }, [celebrate, cheerful])

  // Polling and manual refresh share one request so stale responses cannot
  // overwrite a newer status or produce a misleading notification.
  const refreshTracking = useCallback((): Promise<void> => {
    if (pendingRefresh.current) return pendingRefresh.current
    const code = order.tracking_number || order.id
    if (!code) return Promise.resolve()

    const controller = new AbortController()
    refreshController.current = controller
    const request = Promise.resolve().then(async () => {
      const timeout = setTimeout(() => controller.abort(), 15000)
      try {
        if (controller.signal.aborted) return
        const res = await fetch(`/api/track?code=${encodeURIComponent(code)}`, {
          cache: "no-store",
          signal: controller.signal,
        })
        if (res.ok) {
          const data = await res.json()
          if (!controller.signal.aborted && data.success && data.tracking) {
            setOrder((prev) => ({
              ...prev,
              status: data.tracking.status,
              status_label: data.tracking.status_label,
              estimated_delivery: data.tracking.estimated_delivery ?? prev.estimated_delivery,
              estimated_delivery_updated_at:
                data.tracking.estimated_delivery_updated_at ?? prev.estimated_delivery_updated_at,
              delivery_estimate: data.tracking.delivery_estimate ?? prev.delivery_estimate,
              subtotal: typeof data.tracking.subtotal === "number" ? data.tracking.subtotal : prev.subtotal,
              hyperlocal_tracking: data.tracking.hyperlocal_tracking,
            }))
          }
        }
      } catch {
        // Keep the last confirmed status on a network failure or cancellation.
      } finally {
        clearTimeout(timeout)
        if (refreshController.current === controller) {
          refreshController.current = null
          pendingRefresh.current = null
        }
      }
    })
    pendingRefresh.current = request
    return request
  }, [order.tracking_number, order.id])

  // Auto-poll order status every 8 seconds for live step transitions.
  useEffect(() => {
    const interval = setInterval(() => void refreshTracking(), 8000)
    return () => {
      clearInterval(interval)
      refreshController.current?.abort()
      refreshController.current = null
      pendingRefresh.current = null
    }
  }, [refreshTracking])

  // Current stage determination (1 to 5)
  const activeStage = useMemo(() => {
    return getActiveStageIndex(order.status, order.hyperlocal_tracking?.status)
  }, [order.status, order.hyperlocal_tracking?.status])

  // Progress percentage (0 to 100%)
  const progressPercent = useMemo(() => {
    if (activeStage === 5) return 100
    if (activeStage === 4) return 75
    if (activeStage === 3) return 50
    if (activeStage === 2) return 25
    return 10
  }, [activeStage])

  // Strictly use admin-fed or live scraped courier ETA; never invent a demo countdown timer
  const rawEstimatedEta = useMemo(() => {
    const candidate =
      order.estimated_delivery ||
      order.hyperlocal_tracking?.eta ||
      (order.delivery_estimate &&
      !/^(?:eta unavailable|cancelled|delivered)$/i.test(order.delivery_estimate.trim()) &&
      !/same-day express|ultra-fast priority|standard courier|hyper-local express live/i.test(
        order.delivery_estimate
      )
        ? order.delivery_estimate.replace(/^Estimated delivery:\s*/i, "")
        : "")
    return candidate ? candidate.trim() : ""
  }, [order.estimated_delivery, order.hyperlocal_tracking?.eta, order.delivery_estimate])

  const displayEta = useMemo(() => {
    if (!rawEstimatedEta) return ""
    const minsMatch = rawEstimatedEta.match(/([0-9]+(?:\s*[-–]\s*[0-9]+)?\s*(?:mins?|minutes?|hrs?|hours?))/i)
    if (minsMatch) return minsMatch[1]
    const timeMatch = rawEstimatedEta.match(/([0-9]{1,2}:[0-9]{2}\s*(?:am|pm)?)/i)
    if (timeMatch) return `By ${timeMatch[1]}`
    return rawEstimatedEta.replace(/^(?:arriving in|eta\s*[:\s-]*)/i, "").trim()
  }, [rawEstimatedEta])

  const orderTotalPrice = useMemo(() => {
    if (typeof order.total === "number" && order.total > 0) return order.total
    if (typeof order.subtotal === "number" && order.subtotal > 0) return order.subtotal
    const itemsSum = (order.items || []).reduce(
      (sum, it) => sum + (Number(it.total_price) || (Number(it.price) || 0) * (Number(it.quantity) || 1)),
      0
    )
    return itemsSum
  }, [order.total, order.subtotal, order.items])

  const formattedOrderPrice = useMemo(
    () =>
      new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }).format(orderTotalPrice),
    [orderTotalPrice]
  )

  // Parse countdown base seconds purely ONLY when an actual duration ETA has been fed by Admin/Porter
  const baseCountdownSeconds = useMemo<number | null>(() => {
    if (!rawEstimatedEta || activeStage === 5) return null
    const durationMatch = rawEstimatedEta.match(/(\d+(?:\.\d+)?)\s*(hrs?|hours?|mins?|minutes?)/i)
    if (!durationMatch) return null
    const numeric = parseFloat(durationMatch[1])
    if (!Number.isFinite(numeric) || numeric <= 0) return null
    const isHours = /^h/i.test(durationMatch[2])
    return Math.round(numeric * (isHours ? 3600 : 60))
  }, [rawEstimatedEta, activeStage])

  const [mountTimeMs] = useState<number>(() => Date.now())
  const [tickNow, setTickNow] = useState<number>(() => Date.now())

  useEffect(() => {
    if (baseCountdownSeconds === null || activeStage === 5) return
    const timer = setInterval(() => {
      setTickNow(Date.now())
    }, 1000)
    return () => clearInterval(timer)
  }, [baseCountdownSeconds, activeStage])

  const remainingSeconds = useMemo<number | null>(() => {
    if (baseCountdownSeconds === null || activeStage === 5) return null
    const parsedUpdatedMs = order.estimated_delivery_updated_at
      ? Date.parse(order.estimated_delivery_updated_at)
      : Number.NaN
    const anchorMs = Number.isNaN(parsedUpdatedMs) ? mountTimeMs : parsedUpdatedMs
    const elapsedSec = Math.max(0, Math.floor((tickNow - anchorMs) / 1000))
    return Math.max(0, baseCountdownSeconds - elapsedSec)
  }, [baseCountdownSeconds, activeStage, order.estimated_delivery_updated_at, mountTimeMs, tickNow])

  const formatCountdown = useCallback((sec: number) => {
    const h = Math.floor(sec / 3600)
    const m = Math.floor((sec % 3600) / 60)
    const s = sec % 60
    if (h > 0) return `${h}h ${m < 10 ? "0" : ""}${m}m`
    return `${m}m ${s < 10 ? "0" : ""}${s}s`
  }, [])


  const handleManualRefresh = async () => {
    void primeOrderSounds()
    setIsRefreshing(true)
    try {
      await refreshTracking()
    } finally {
      setIsRefreshing(false)
    }
  }

  const trackingCode = order.tracking_number || `GRB-${order.id.slice(0, 8).toUpperCase()}`

  return (
    <div className="relative w-full max-w-4xl mx-auto overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-zinc-950 via-zinc-900/95 to-zinc-950 p-4 sm:p-8 backdrop-blur-2xl shadow-2xl shadow-emerald-500/10 text-white transition-all">
      {/* Background Ambience */}
      <div className="pointer-events-none absolute inset-0 opacity-10 bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:24px_24px]" />
      <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-emerald-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 -bottom-24 size-80 rounded-full bg-teal-500/10 blur-3xl" />

      {/* ── TOP BAR: ORDER PLACED HEADER ── */}
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div className="flex items-center gap-3.5">
          <motion.div
            initial={{ scale: 0, rotate: -30 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", damping: 14, stiffness: 200 }}
            className="relative flex size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 via-teal-400 to-emerald-500 text-black shadow-lg shadow-emerald-500/30 font-black"
          >
            <CheckCircle2 className="size-8 stroke-[2.5]" />
            <span className="absolute -top-1 -right-1 flex size-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full size-3.5 bg-emerald-500 border-2 border-black" />
            </span>
          </motion.div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-0.5 text-[11px] font-mono font-bold tracking-wider text-emerald-300 uppercase">
                <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
                Order Placed Successfully
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-mono text-cyan-300">
                <Lock className="size-2.5" />
                Encrypted Direct Dispatch
              </span>
            </div>
            <h2 className="mt-1 text-xl sm:text-2xl font-black text-white tracking-tight">
              Order #{trackingCode}
            </h2>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <OrderSoundControl audience="customer" compact className="border-white/15 bg-white/5 text-slate-200" />

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-all cursor-pointer disabled:opacity-50"
            title="Sync Live Telemetry"
          >
            <RefreshCw className={`size-3.5 ${isRefreshing ? "animate-spin text-emerald-400" : ""}`} />
            <span className="hidden sm:inline">{isRefreshing ? "Syncing..." : "Sync"}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-all cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
      </div>

      <div role="status" aria-live="polite" aria-atomic="true">
        {statusAnnouncement && (
          <p className="relative mt-4 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-100">
            {statusAnnouncement}
          </p>
        )}
      </div>

      {/* ── HERO TIME CARD: TIME ALONE SHOWCASE (PROMINENT ETA) ── */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="relative mt-6 overflow-hidden rounded-3xl border border-emerald-500/40 bg-gradient-to-r from-emerald-500/20 via-teal-500/15 to-emerald-500/10 p-5 sm:p-7 backdrop-blur-md shadow-lg shadow-emerald-500/10"
      >
        {/* Shimmer Ambient Light */}
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full animate-[shimmer_2.5s_infinite]" />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
          {/* Left: Prominent Live ETA Clock */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-emerald-400 font-bold">
              <Clock className="size-4 animate-spin text-emerald-400" style={{ animationDuration: "10s" }} />
              <span>Estimated Delivery Time</span>
              <span className="rounded-md bg-emerald-500/25 border border-emerald-400/50 px-2 py-0.5 text-[10px] text-emerald-300 font-bold">
                {displayEta ? "LIVE TELEMETRY" : "AWAITING DISPATCH"}
              </span>
            </div>

            <div className="flex items-baseline gap-3">
              <h1 className="text-2xl sm:text-4xl font-black text-white font-mono tracking-tight drop-shadow-sm">
                {activeStage === 5
                  ? "Delivered 🎉"
                  : displayEta
                  ? `⚡ ${displayEta}`
                  : "Awaiting Estimated Time"}
              </h1>
            </div>

            <p className="text-xs sm:text-sm text-slate-300">
              {activeStage === 5
                ? "Your order has been safely delivered to your doorstep."
                : !displayEta
                ? "Dispatch has received your order. Live arrival time will appear once updated by Go RoBo."
                : activeStage === 4
                ? "Rider is currently on the direct corridor route to your doorstep."
                : activeStage === 3
                ? "Assigning nearest hyperlocal courier rider to the dark store."
                : activeStage === 2
                ? "Components are undergoing ESD anti-static packaging and safety inspection."
                : "Order confirmed with scheduled delivery time."}
            </p>
          </div>

          {/* Right: Live Countdown Clock (only after ETA is fed) + Order Price + Transit Mode */}
          <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
            {activeStage < 5 && remainingSeconds !== null && (
              <div className="flex flex-col sm:items-end rounded-2xl border border-emerald-500/40 bg-black/60 px-4 py-2.5 backdrop-blur-md">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Countdown to Arrival
                </span>
                <span className="font-mono text-xl sm:text-2xl font-black text-emerald-400 tabular-nums">
                  {formatCountdown(remainingSeconds)}
                </span>
              </div>
            )}

            {orderTotalPrice > 0 && (
              <div className="flex flex-col sm:items-end rounded-2xl border border-white/15 bg-black/50 px-4 py-2 backdrop-blur-md">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Order Total Price
                </span>
                <span className="font-mono text-lg sm:text-xl font-black text-white tabular-nums">
                  {formattedOrderPrice}
                </span>
              </div>
            )}

            <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-mono text-slate-300">
              <Zap className="size-3.5 fill-amber-400 text-amber-400" />
              <span>
                {order.delivery_mode === "buzz"
                  ? "Hyperlocal Buzz Delivery (Chennai)"
                  : "Go RoBo Standard Dispatch"}
              </span>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ── 5-STAGE ORDER PROCESSING WORKFLOW WITH MOTION ── */}
      <div className="relative mt-8 rounded-3xl border border-white/10 bg-black/60 p-5 sm:p-7 backdrop-blur-md">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Radio className="size-4 text-emerald-400 animate-pulse" />
            <h3 className="text-sm sm:text-base font-bold text-white font-mono uppercase tracking-wider">
              Order Processing &amp; Dispatch Workflow
            </h3>
          </div>
          <span className="rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
            Stage {activeStage} of 5
          </span>
        </div>

        {/* ── DESKTOP HORIZONTAL STEPPER ── */}
        <div className="hidden md:block relative pb-4">
          {/* Background Track Line */}
          <div className="absolute top-6 left-8 right-8 h-1.5 bg-white/10 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 rounded-full"
              initial={{ width: "0%" }}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.8, ease: "easeInOut" }}
            />
          </div>

          {/* Stepper Nodes */}
          <div className="relative flex justify-between">
            {WORKFLOW_STEPS.map((step) => {
              const isPast = step.stageNumber < activeStage
              const isCurrent = step.stageNumber === activeStage
              const Icon = step.icon

              return (
                <div key={step.key} className="flex flex-col items-center text-center max-w-[120px]">
                  {/* Node Circle */}
                  <div
                    className={`relative flex size-12 items-center justify-center rounded-2xl border-2 transition-all duration-500 ${
                      isCurrent
                        ? "border-emerald-400 bg-emerald-500 text-black shadow-lg shadow-emerald-500/50 scale-110"
                        : isPast
                        ? "border-emerald-500/80 bg-emerald-500/20 text-emerald-300"
                        : "border-white/15 bg-white/5 text-white/30"
                    }`}
                  >
                    {/* Active Radar Pulse */}
                    {isCurrent && (
                      <span className="absolute -inset-1.5 rounded-2xl border-2 border-emerald-400/60 animate-ping pointer-events-none" />
                    )}

                    {isPast ? (
                      <Check className="size-5 stroke-[3]" />
                    ) : (
                      <Icon className="size-5" />
                    )}
                  </div>

                  {/* Title & Subtitle */}
                  <div className="mt-3">
                    <p
                      className={`text-xs font-bold tracking-tight transition-colors ${
                        isCurrent
                          ? "text-emerald-300"
                          : isPast
                          ? "text-white"
                          : "text-white/40"
                      }`}
                    >
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400 leading-tight">
                      {step.subtitle}
                    </p>
                  </div>

                  {/* Status Badge */}
                  <span
                    className={`mt-2 rounded-full px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider ${
                      isCurrent
                        ? "bg-emerald-400 text-black animate-pulse"
                        : isPast
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-white/5 text-white/20"
                    }`}
                  >
                    {isCurrent ? "ACTIVE" : isPast ? "DONE" : "PENDING"}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* ── MOBILE VERTICAL STEPPER ── */}
        <div className="block md:hidden space-y-4">
          {WORKFLOW_STEPS.map((step, idx) => {
            const isPast = step.stageNumber < activeStage
            const isCurrent = step.stageNumber === activeStage
            const isLast = idx === WORKFLOW_STEPS.length - 1
            const Icon = step.icon

            return (
              <div key={step.key} className="flex gap-3.5">
                {/* Node & Connecting Line */}
                <div className="flex flex-col items-center">
                  <div
                    className={`relative flex size-10 items-center justify-center rounded-xl border transition-all ${
                      isCurrent
                        ? "border-emerald-400 bg-emerald-500 text-black shadow-md shadow-emerald-500/50 scale-105"
                        : isPast
                        ? "border-emerald-500/80 bg-emerald-500/20 text-emerald-300"
                        : "border-white/15 bg-white/5 text-white/30"
                    }`}
                  >
                    {isCurrent && (
                      <span className="absolute -inset-1 rounded-xl border border-emerald-400/60 animate-ping" />
                    )}
                    {isPast ? <Check className="size-4 stroke-[3]" /> : <Icon className="size-4" />}
                  </div>

                  {!isLast && (
                    <div
                      className={`my-1 w-0.5 flex-1 min-h-[2.5rem] rounded-full transition-all duration-500 ${
                        step.stageNumber < activeStage ? "bg-emerald-500" : "bg-white/10"
                      }`}
                    />
                  )}
                </div>

                {/* Step Content */}
                <div className="flex-1 pb-4">
                  <div className="flex items-center gap-2">
                    <h4
                      className={`text-sm font-bold ${
                        isCurrent
                          ? "text-emerald-300"
                          : isPast
                          ? "text-white"
                          : "text-white/40"
                      }`}
                    >
                      {step.title}
                    </h4>
                    {isCurrent && (
                      <span className="rounded-full bg-emerald-400 px-2 py-0.2 text-[9px] font-mono font-black text-black animate-pulse">
                        IN PROGRESS
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">{step.detail}</p>
                </div>
              </div>
            )
          })}
        </div>

        {/* Current Stage Highlight Box */}
        <motion.div
          key={activeStage}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-slate-300 flex items-start gap-3"
        >
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 mt-0.5">
            <Zap className="size-4" />
          </div>
          <div>
            <span className="font-bold text-white font-mono">
              Current Stage: {WORKFLOW_STEPS[activeStage - 1].title}
            </span>
            <p className="text-slate-300 mt-0.5">
              {WORKFLOW_STEPS[activeStage - 1].detail}
            </p>
          </div>
        </motion.div>
      </div>

      {/* ── POINT A TO POINT B PRIVACY DISPATCH CORRIDOR ── */}
      <div className="relative mt-6 rounded-3xl border border-white/10 bg-black/40 p-5 sm:p-6 backdrop-blur-md">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
            Hyperlocal Delivery Corridor
          </span>
          <span className="text-[11px] font-mono text-emerald-400 font-semibold">
            Direct Doorstep Handover · No Stops
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Origin Hub */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 border border-blue-500/30 text-blue-400">
              <Building className="size-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase tracking-wider text-blue-400 font-bold">
                Origin (Point A)
              </span>
              <h4 className="text-sm font-bold text-white truncate">Go RoBo Central Hub</h4>
              <p className="text-[11px] text-slate-400">Chennai ESD Packaging &amp; Dispatch</p>
            </div>
          </div>

          {/* Destination */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400">
              <MapPin className="size-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                Destination (Point B)
              </span>
              <h4 className="text-sm font-bold text-white truncate">
                {order.customer_name ? `${order.customer_name}'s Doorstep` : "Customer Destination"}
              </h4>
              <p className="text-[11px] text-slate-400 truncate" title={order.doorstep_address || "Chennai"}>
                {order.doorstep_address || "Chennai Doorstep Delivery"}
              </p>
            </div>
          </div>
        </div>

        {/* Collapsible ESD Packaging QA Seal */}
        <div className="mt-4 pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={() => setShowQACert(!showQACert)}
            className="flex items-center justify-between w-full text-xs font-mono text-cyan-400 hover:text-cyan-300 transition cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4" />
              <span>Go RoBo Certified Anti-Static Packaging Certificate</span>
            </div>
            {showQACert ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>

          <AnimatePresence>
            {showQACert && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-3 overflow-hidden rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-4 text-xs text-slate-300 space-y-2 font-mono"
              >
                <div className="flex justify-between items-center pb-2 border-b border-cyan-500/20">
                  <span className="text-cyan-300 font-bold">QA BATCH SEAL:</span>
                  <span className="text-cyan-400 font-bold">#ESD-{order.id.slice(-6).toUpperCase()}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] pt-1">
                  <div className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="size-3.5" />
                    <span>ESD Shield Bagged</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="size-3.5" />
                    <span>Component Voltage Tested</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="size-3.5" />
                    <span>Tamper Evident Seal</span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ── FOOTER ACTIONS & SUPPORT ── */}
      <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/10">
        <div className="flex items-center gap-2">
          {/* Download Invoice Button */}
          <button
            type="button"
            onClick={() => window.open(`/api/pdf?orderId=${encodeURIComponent(order.id)}`, "_blank")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <FileText className="size-4 text-emerald-400" />
            <span>Download Tax Invoice (PDF)</span>
          </button>

          {/* WhatsApp Support Button */}
          <button
            type="button"
            onClick={() =>
              window.open(
                `https://wa.me/919150474495?text=${encodeURIComponent(
                  `Hello Go RoBo! I would like live tracking help with my Order #${trackingCode}`
                )}`,
                "_blank"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 transition-colors cursor-pointer"
          >
            <MessageCircle className="size-4" />
            <span>WhatsApp Support</span>
          </button>

          {activeStage === 5 && (
            <Link
              href={`/received-photos?code=${encodeURIComponent(order.tracking_number || order.id)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 transition-colors"
            >
              <Camera className="size-4" />
              <span>Upload Received Photos</span>
            </Link>
          )}
        </div>

        <span className="font-mono text-xs text-slate-400">
          Go RoBo Logistics Express Telemetry
        </span>
      </div>
    </div>
  )
}

