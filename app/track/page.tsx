"use client"

import { useState, useEffect, Suspense, useCallback, useRef } from "react"
import { useSearchParams } from "next/navigation"
import {
  Package,
  Truck,
  CheckCircle2,
  Clock,
  XCircle,
  Search,
  ArrowRight,
  MapPin,
  Phone,
  Zap,
  Hash,
  AlertCircle,
  ChevronRight,
  ShieldCheck,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  MessageCircle,
  Navigation,
  Box,
  Sparkles,
  Radio,
  Layers,
  FileText,
  Download,
  Camera,
} from "lucide-react"
import Link from "next/link"
import { HyperlocalRadarView } from "@/components/HyperlocalRadarView"
import { CustomerOrderTrackingView } from "@/components/location/CustomerOrderTrackingView"

// ── Types ──
type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"

interface TrackingItem {
  itemId: string
  name: string
  quantity: number
  unit_price: number
  total_price: number
}

interface TrackingData {
  id: string
  tracking_number: string | null
  customer_name: string
  phone: string
  status: OrderStatus
  status_label: string
  status_index: number
  total_steps: number
  is_completed: boolean
  is_cancelled: boolean
  delivery_mode: "normal" | "buzz" | "bolt"
  estimated_delivery?: string | null
  estimated_delivery_updated_at?: string | null
  delivery_estimate: string | null
  carrier: string | null
  carrier_tracking_url: string | null
  notes: string | null
  maps_url: string | null
  items: TrackingItem[]
  subtotal: number
  created_at: string
  whatsapp_support_url: string
  address?: string | null
  hyperlocal_tracking?: any
}

// ── Step Definitions for Timeline ──
interface StepDefinition {
  key: OrderStatus
  label: string
  sublabel: string
  detail: string
  icon: any
}

const TIMELINE_STEPS: StepDefinition[] = [
  {
    key: "pending",
    label: "Order Placed",
    sublabel: "Awaiting confirmation",
    detail: "Order received in Go RoBo automated dispatch system. Telemetry initialized.",
    icon: Clock,
  },
  {
    key: "confirmed",
    label: "Confirmed",
    sublabel: "Order verified",
    detail: "Order and component availability verified by Go RoBo fulfillment team.",
    icon: CheckCircle2,
  },
  {
    key: "processing",
    label: "Quality & Packing",
    sublabel: "ESD-safe packaging",
    detail: "Components tested, anti-static packaged, and bundled for safe transit.",
    icon: Package,
  },
  {
    key: "shipped",
    label: "Dispatched",
    sublabel: "In transit to destination",
    detail: "Consignment handed over to courier partner. Transit route in progress.",
    icon: Truck,
  },
  {
    key: "out_for_delivery",
    label: "Out for Delivery",
    sublabel: "Arriving today",
    detail: "Courier agent is on the route to your delivery address. Keep phone accessible.",
    icon: Navigation,
  },
  {
    key: "delivered",
    label: "Delivered",
    sublabel: "Successfully received",
    detail: "Package delivered to recipient. Thank you for building with Go RoBo!",
    icon: CheckCircle2,
  },
]

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return iso
  }
}

function formatINR(n: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n)
}

function getStatusTheme(status: OrderStatus) {
  switch (status) {
    case "pending":
      return {
        badgeBg: "bg-amber-500/15 border-amber-500/30 text-amber-400",
        glow: "shadow-[0_0_30px_rgba(245,158,11,0.25)]",
        nodeBg: "bg-amber-500",
        accent: "#f59e0b",
      }
    case "confirmed":
      return {
        badgeBg: "bg-blue-500/15 border-blue-500/30 text-blue-400",
        glow: "shadow-[0_0_30px_rgba(59,130,246,0.25)]",
        nodeBg: "bg-blue-500",
        accent: "#3b82f6",
      }
    case "processing":
      return {
        badgeBg: "bg-violet-500/15 border-violet-500/30 text-violet-400",
        glow: "shadow-[0_0_30px_rgba(139,92,246,0.25)]",
        nodeBg: "bg-violet-500",
        accent: "#8b5cf6",
      }
    case "shipped":
      return {
        badgeBg: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400",
        glow: "shadow-[0_0_30px_rgba(6,182,212,0.25)]",
        nodeBg: "bg-cyan-500",
        accent: "#06b6d4",
      }
    case "out_for_delivery":
      return {
        badgeBg: "bg-orange-500/15 border-orange-500/30 text-orange-400",
        glow: "shadow-[0_0_30px_rgba(249,115,22,0.25)]",
        nodeBg: "bg-orange-500",
        accent: "#f97316",
      }
    case "delivered":
      return {
        badgeBg: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
        glow: "shadow-[0_0_30px_rgba(16,185,129,0.25)]",
        nodeBg: "bg-emerald-500",
        accent: "#10b981",
      }
    case "cancelled":
      return {
        badgeBg: "bg-red-500/15 border-red-500/30 text-red-400",
        glow: "shadow-[0_0_30px_rgba(239,68,68,0.25)]",
        nodeBg: "bg-red-500",
        accent: "#ef4444",
      }
    default:
      return {
        badgeBg: "bg-white/10 border-white/20 text-white",
        glow: "shadow-[0_0_30px_rgba(255,255,255,0.1)]",
        nodeBg: "bg-white/20",
        accent: "#ffffff",
      }
  }
}

// ── Radar Telemetry Scanner Transition ──
function RadarScanner({ step }: { step: number }) {
  const steps = [
    "Connecting to Go RoBo Satellite Telemetry...",
    "Scanning Supabase Cloud Orders Registry...",
    "Locating Dispatch Node & Courier Status...",
    "Synchronizing Transit Map & Route...",
  ]

  return (
    <div className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-black/80 via-emerald-950/20 to-black/80 p-8 sm:p-12 text-center backdrop-blur-xl shadow-[0_0_50px_rgba(16,185,129,0.15)] transition-all duration-500">
      {/* Background Grid Pattern */}
      <div className="pointer-events-none absolute inset-0 opacity-15 bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:16px_16px]" />

      {/* Radar Circle Scope */}
      <div className="relative mx-auto mb-6 flex size-28 items-center justify-center">
        {/* Outer Ring */}
        <div className="absolute inset-0 rounded-full border border-emerald-500/30 animate-[radarRing_3s_ease-out_infinite]" />
        {/* Middle Ring */}
        <div className="absolute inset-2 rounded-full border border-emerald-500/20" />
        {/* Inner Ring */}
        <div className="absolute inset-6 rounded-full border border-emerald-500/40" />

        {/* Rotating Sweep Beam */}
        <div className="absolute inset-0 rounded-full overflow-hidden">
          <div className="absolute top-1/2 left-1/2 h-14 w-14 -translate-x-full -translate-y-full origin-bottom-right bg-gradient-to-br from-emerald-400/40 via-teal-300/10 to-transparent animate-[radarSweep_2s_linear_infinite]" />
        </div>

        {/* Center Node */}
        <div className="relative flex size-12 items-center justify-center rounded-full bg-emerald-500/20 border border-emerald-400/60 shadow-[0_0_20px_rgba(16,185,129,0.6)]">
          <Radio className="size-6 text-emerald-300 animate-pulse" />
        </div>
      </div>

      {/* Dynamic Status Text */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-mono font-medium text-emerald-300">
          <span className="relative flex size-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
          TELEMETRY SCAN IN PROGRESS
        </div>
        <h3 className="text-xl font-bold text-white tracking-wide font-mono">
          {steps[step % steps.length]}
        </h3>
        <p className="text-xs text-white/45">
          Retrieving live verified data from Supabase backend & courier gateway
        </p>
      </div>

      {/* Progress Line */}
      <div className="mx-auto mt-6 h-1 w-48 overflow-hidden rounded-full bg-white/10">
        <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-300 animate-[scannerBar_1.4s_ease-in-out_infinite]" />
      </div>
    </div>
  )
}

// ── Interactive Timeline Stepper ──
function InteractiveTimeline({
  order,
  selectedStep,
  onSelectStep,
}: {
  order: TrackingData
  selectedStep: number
  onSelectStep: (idx: number) => void
}) {
  const currentIdx = Math.max(0, Math.min(order.status_index, TIMELINE_STEPS.length - 1))
  const progressPercent = order.is_cancelled
    ? 0
    : Math.round((currentIdx / (TIMELINE_STEPS.length - 1)) * 100)

  return (
    <div className="space-y-6">
      {/* ── DESKTOP HORIZONTAL STEPPER ── */}
      <div className="hidden md:block">
        <div className="relative pt-10 pb-6">
          {/* Background Track Line */}
          <div className="absolute top-[3.75rem] left-8 right-8 h-2 rounded-full bg-white/10 overflow-hidden shadow-inner">
            {/* Animated Active Progress Fill Bar */}
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 transition-all duration-1000 ease-[cubic-bezier(0.16,1,0.3,1)] relative overflow-hidden shadow-[0_0_15px_rgba(16,185,129,0.7)]"
              style={{ width: `${progressPercent}%` }}
            >
              {/* Shimmer Light Beam */}
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmerSweep_2.2s_infinite]" />
            </div>
          </div>

          {/* Traveling Courier Beacon / Vehicle */}
          {!order.is_cancelled && (
            <div
              className="absolute top-1 -translate-x-1/2 transition-all duration-1000 ease-[cubic-bezier(0.16,1,0.3,1)] z-20 pointer-events-none"
              style={{ left: `calc(2rem + (100% - 4rem) * (${progressPercent} / 100))` }}
            >
              <div className="flex flex-col items-center">
                {/* Status bubble */}
                <span className="whitespace-nowrap rounded-md border border-emerald-400/50 bg-black/90 px-2 py-0.5 text-[10px] font-mono font-semibold text-emerald-300 shadow-lg shadow-emerald-500/30 animate-[floatBob_2.5s_ease-in-out_infinite]">
                  {order.status === "delivered" ? "Delivered 🎉" : "In Transit 📍"}
                </span>
                {/* Vehicle icon */}
                <div className="mt-1 flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-black shadow-[0_0_20px_rgba(16,185,129,0.8)] animate-[floatBob_2.5s_ease-in-out_infinite]">
                  {order.delivery_mode === "buzz" ? (
                    <Zap className="size-5 fill-current" />
                  ) : (
                    <Truck className="size-5 fill-current" />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Stepper Nodes */}
          <div className="relative flex justify-between">
            {TIMELINE_STEPS.map((step, idx) => {
              const isPast = idx < currentIdx
              const isCurrent = idx === currentIdx
              const isSelected = selectedStep === idx
              const Icon = step.icon

              return (
                <button
                  key={step.key}
                  type="button"
                  onClick={() => onSelectStep(idx)}
                  className="group flex flex-col items-center focus:outline-none transition-all duration-300"
                >
                  {/* Node Circle */}
                  <div
                    className={`relative flex size-12 items-center justify-center rounded-2xl border-2 transition-all duration-500 ${
                      isCurrent
                        ? "border-emerald-400 bg-emerald-500 text-black shadow-[0_0_25px_rgba(16,185,129,0.8)] scale-110"
                        : isPast
                        ? "border-emerald-500/80 bg-emerald-500/20 text-emerald-300 group-hover:scale-105"
                        : "border-white/10 bg-white/5 text-white/30 group-hover:border-white/30"
                    } ${isSelected ? "ring-2 ring-emerald-400 ring-offset-2 ring-offset-black" : ""}`}
                  >
                    {/* Active Halo Pulse */}
                    {isCurrent && (
                      <span className="absolute -inset-1.5 rounded-2xl border-2 border-emerald-400/50 animate-ping pointer-events-none" />
                    )}

                    {isPast ? (
                      <Check className="size-5 stroke-[2.5]" />
                    ) : (
                      <Icon className="size-5" />
                    )}
                  </div>

                  {/* Step Label */}
                  <div className="mt-3 text-center max-w-[5.5rem]">
                    <p
                      className={`text-xs font-semibold tracking-tight transition-colors ${
                        isCurrent
                          ? "text-emerald-300 font-bold"
                          : isPast
                          ? "text-white/80"
                          : "text-white/30"
                      }`}
                    >
                      {step.label}
                    </p>
                    <p className="mt-0.5 text-[10px] text-white/40 leading-tight">
                      {step.sublabel}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── MOBILE VERTICAL STEPPER ── */}
      <div className="block md:hidden space-y-0 relative pl-2">
        {TIMELINE_STEPS.map((step, idx) => {
          const isPast = idx < currentIdx
          const isCurrent = idx === currentIdx
          const isLast = idx === TIMELINE_STEPS.length - 1
          const Icon = step.icon

          return (
            <div
              key={step.key}
              onClick={() => onSelectStep(idx)}
              className="flex gap-4 cursor-pointer"
            >
              {/* Spine Node & Connecting Line */}
              <div className="flex flex-col items-center">
                <div
                  className={`relative flex size-10 items-center justify-center rounded-xl border transition-all duration-300 ${
                    isCurrent
                      ? "border-emerald-400 bg-emerald-500 text-black shadow-[0_0_20px_rgba(16,185,129,0.7)] scale-105"
                      : isPast
                      ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-300"
                      : "border-white/10 bg-white/5 text-white/30"
                  }`}
                >
                  {isCurrent && (
                    <span className="absolute -inset-1 rounded-xl border border-emerald-400/60 animate-ping" />
                  )}
                  {isPast ? <Check className="size-4 stroke-[2.5]" /> : <Icon className="size-4" />}
                </div>

                {!isLast && (
                  <div
                    className={`my-1 w-0.5 flex-1 min-h-[2.5rem] rounded-full transition-all duration-500 ${
                      idx < currentIdx ? "bg-emerald-500" : "bg-white/10"
                    }`}
                  />
                )}
              </div>

              {/* Step Info */}
              <div className={`pb-6 flex-1 ${isLast ? "pb-0" : ""}`}>
                <div className="flex items-center gap-2">
                  <p
                    className={`text-sm font-semibold ${
                      isCurrent
                        ? "text-emerald-300 font-bold"
                        : isPast
                        ? "text-white"
                        : "text-white/30"
                    }`}
                  >
                    {step.label}
                  </p>
                  {isCurrent && (
                    <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.2 text-[10px] font-mono text-emerald-300">
                      CURRENT
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-white/50">{step.detail}</p>
              </div>
            </div>
          )
        })}
      </div>

      {/* ── SELECTED STEP TELEMETRY INSPECTOR CARD ── */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-5 backdrop-blur-md transition-all duration-300">
        <div className="flex items-start gap-3 sm:gap-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            <Radio className="size-5 animate-pulse" />
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-wider font-mono text-emerald-400 font-semibold">
                  Milestone Inspector
                </span>
                <span className="text-xs text-white/30">·</span>
                <span className="text-xs text-white/60 font-semibold">
                  {TIMELINE_STEPS[selectedStep].label}
                </span>
              </div>
              <span className="text-[11px] font-mono text-white/40">
                Phase {selectedStep + 1} of {TIMELINE_STEPS.length}
              </span>
            </div>
            <p className="mt-1 text-sm text-white/80 leading-relaxed">
              {TIMELINE_STEPS[selectedStep].detail}
            </p>
            {selectedStep === currentIdx && order.notes && (
              <div className="mt-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2.5 text-xs text-emerald-300 font-mono">
                📝 Dispatch Log: {order.notes}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Main Tracking Page Controller ──
function TrackContent() {
  const searchParams = useSearchParams()
  const initialQuery =
    searchParams.get("code") ??
    searchParams.get("tracking") ??
    searchParams.get("tracking_number") ??
    searchParams.get("q") ??
    searchParams.get("id") ??
    ""

  const [searchInput, setSearchInput] = useState(initialQuery)
  const [order, setOrder] = useState<TrackingData | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [scanStep, setScanStep] = useState(0)
  const [selectedStep, setSelectedStep] = useState(0)
  const [copied, setCopied] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [itemsExpanded, setItemsExpanded] = useState(true)
  const [errorMessage, setErrorMessage] = useState("")

  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const [isScrapingLive, setIsScrapingLive] = useState(false)

  const carrierTrackingUrl = order?.carrier_tracking_url

  // Fetch tracking data with radar scan animation transition
  const executeSearch = useCallback(async (query: string, isSilent = false) => {
    const clean = query.trim()
    if (!clean) {
      setErrorMessage("Please enter an order ID, tracking number, or mobile number.")
      return
    }

    setErrorMessage("")
    setNotFound(false)

    if (!isSilent) {
      setIsSearching(true)
      setScanStep(0)
      // Cycle through radar scan steps
      scanIntervalRef.current = setInterval(() => {
        setScanStep((s) => s + 1)
      }, 250)
    }

    const startTime = Date.now()

    try {
      const res = await fetch(`/api/track?code=${encodeURIComponent(clean)}`)
      const data = await res.json()

      // Ensure min 600ms scan animation for high-tech transition feel
      const elapsed = Date.now() - startTime
      const waitTime = isSilent ? 0 : Math.max(0, 650 - elapsed)

      setTimeout(() => {
        if (scanIntervalRef.current) clearInterval(scanIntervalRef.current)
        setIsSearching(false)
        setIsRefreshing(false)

        if (data.success && data.tracking) {
          setOrder(data.tracking)
          setSelectedStep(
            Math.max(0, Math.min(data.tracking.status_index, TIMELINE_STEPS.length - 1))
          )
          setNotFound(false)
        } else {
          setOrder(null)
          setNotFound(true)
        }
      }, waitTime)
    } catch (err: any) {
      if (scanIntervalRef.current) clearInterval(scanIntervalRef.current)
      setIsSearching(false)
      setIsRefreshing(false)
      setErrorMessage(err.message || "Failed to query tracking network.")
    }
  }, [])

  const orderLookupCode = order?.tracking_number || order?.id

  const handleRefreshHyperlocal = useCallback(async () => {
    if (!carrierTrackingUrl) {
      if (orderLookupCode) {
        setIsScrapingLive(true)
        await executeSearch(orderLookupCode, true)
        setIsScrapingLive(false)
      }
      return
    }
    setIsScrapingLive(true)
    try {
      const res = await fetch(`/api/track?url=${encodeURIComponent(carrierTrackingUrl)}`)
      const data = await res.json()
      if (data.success && data.tracking) {
        setOrder((prev) =>
          prev
            ? {
                ...prev,
                carrier: data.tracking.carrierDisplayName || prev.carrier,
                status_label: data.tracking.statusText || prev.status_label,
                estimated_delivery: data.tracking.eta || prev.estimated_delivery,
                delivery_estimate: data.tracking.eta || prev.delivery_estimate,
                hyperlocal_tracking: data.tracking,
              }
            : null
        )
      }
    } catch (err) {
      console.warn("Live scrape refresh failed:", err)
    } finally {
      setIsScrapingLive(false)
    }
  }, [carrierTrackingUrl, orderLookupCode, executeSearch])

  // Auto-search on mount if URL parameter provided
  useEffect(() => {
    if (initialQuery) {
      executeSearch(initialQuery)
    }
    return () => {
      if (scanIntervalRef.current) clearInterval(scanIntervalRef.current)
    }
  }, [initialQuery, executeSearch])

  // Handle Form Submit
  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault()
    executeSearch(searchInput)
  }

  // Live Refresh Handler
  function handleLiveRefresh() {
    if (!order) return
    setIsRefreshing(true)
    executeSearch(order.tracking_number || order.id, true)
  }

  // Copy tracking number to clipboard
  function handleCopyTracking() {
    const textToCopy = order?.tracking_number || order?.id || ""
    if (!textToCopy) return
    navigator.clipboard.writeText(textToCopy)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const theme = order ? getStatusTheme(order.status) : null

  return (
    <div className="min-h-screen bg-[oklch(0.11_0.025_155)] text-white selection:bg-emerald-500 selection:text-black">
      {/* ── Custom Scoped Keyframe Animations ── */}
      <style jsx global>{`
        @keyframes radarSweep {
          0% {
            transform: rotate(0deg);
          }
          100% {
            transform: rotate(360deg);
          }
        }
        @keyframes radarRing {
          0% {
            transform: scale(0.6);
            opacity: 0.8;
          }
          100% {
            transform: scale(1.6);
            opacity: 0;
          }
        }
        @keyframes shimmerSweep {
          0% {
            transform: translateX(-100%);
          }
          100% {
            transform: translateX(200%);
          }
        }
        @keyframes floatBob {
          0%,
          100% {
            transform: translateY(0);
          }
          50% {
            transform: translateY(-5px);
          }
        }
        @keyframes scannerBar {
          0% {
            transform: translateX(-100%);
          }
          50% {
            transform: translateX(100%);
          }
          100% {
            transform: translateX(-100%);
          }
        }
        @keyframes cardFadeIn {
          from {
            opacity: 0;
            transform: translateY(14px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-card-fade-in {
          animation: cardFadeIn 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>

      {/* ── Top Navigation Bar ── */}
      <nav className="border-b border-white/8 bg-black/40 px-4 py-3 backdrop-blur-xl sticky top-0 z-40">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-sm font-bold tracking-tight text-white hover:text-emerald-400 transition"
          >
            <div className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 shadow-[0_0_15px_rgba(16,185,129,0.5)]">
              <Package className="size-4 text-black" />
            </div>
            <span className="font-mono text-base font-extrabold tracking-wider">
              GO<span className="text-emerald-400">ROBO</span>
            </span>
            <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-mono text-emerald-400">
              TRACK
            </span>
          </Link>

          <div className="flex items-center gap-3 sm:gap-4 text-xs">
            <Link
              href="/"
              className="flex items-center gap-1 text-white/50 hover:text-white transition"
            >
              Store <ChevronRight className="size-3" />
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero Search Area ── */}
      <main className="mx-auto max-w-4xl px-4 py-8 pb-28 sm:py-12 sm:pb-28">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-b from-emerald-500/20 to-teal-500/10 border border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.2)]">
            <Truck className="size-7 text-emerald-300" />
          </div>
          <h1
            className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white"
            style={{ fontFamily: "DM Sans, sans-serif" }}
          >
            Live Order Tracking
          </h1>
          <p className="mt-2 text-sm sm:text-base text-white/70 max-w-lg mx-auto">
            Robotics components <strong>delivered in minutes</strong> across Chennai via live GPS telemetry, or pan-India express.
          </p>

          {/* Search Form */}
          <form onSubmit={handleFormSubmit} className="mt-6 max-w-xl mx-auto">
            <div className="relative flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Hash className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-white/30" />
                <input
                  id="tracking-input"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter tracking code (e.g. GRB-DEMO), phone, or paste Porter/Rapido link..."
                  className="w-full rounded-2xl border border-white/15 bg-white/5 py-4 pl-12 pr-10 text-base font-mono text-white placeholder-white/30 outline-none transition-all duration-300 focus:border-emerald-400 focus:bg-white/10 focus:ring-2 focus:ring-emerald-400/25"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/40 hover:text-white"
                  >
                    <XCircle className="size-4" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={isSearching}
                id="track-btn"
                className="flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-7 py-4 font-bold text-black shadow-lg shadow-emerald-500/25 transition-all duration-300 hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                {isSearching ? (
                  <>
                    <RefreshCw className="size-5 animate-spin" />
                    <span>Scanning…</span>
                  </>
                ) : (
                  <>
                    <Search className="size-5" />
                    <span>Track Order</span>
                  </>
                )}
              </button>
            </div>

            {/* Quick Demo Chips */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-white/40">Quick test:</span>
              <button
                type="button"
                onClick={() => {
                  setSearchInput("GRB-DEMO")
                  executeSearch("GRB-DEMO")
                }}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-emerald-300 hover:bg-emerald-500/20 transition active:scale-95"
              >
                <Sparkles className="size-3" />
                Live Demo: GRB-DEMO
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchInput("9150474495")
                  executeSearch("9150474495")
                }}
                className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-white/60 hover:bg-white/10 transition active:scale-95"
              >
                <Phone className="size-3" />
                Phone: 9150474495
              </button>
              <button
                type="button"
                onClick={() => {
                  const sample = "https://prtr.in/sample-live-porter"
                  setSearchInput(sample)
                  executeSearch(sample)
                }}
                className="inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-950/40 px-3 py-1 font-mono text-blue-300 hover:bg-blue-900/50 transition active:scale-95"
              >
                <Zap className="size-3 text-blue-400" />
                Porter Link
              </button>
              <button
                type="button"
                onClick={() => {
                  const sample = "https://rapido.link/sample-live-captain"
                  setSearchInput(sample)
                  executeSearch(sample)
                }}
                className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-950/40 px-3 py-1 font-mono text-amber-300 hover:bg-amber-900/50 transition active:scale-95"
              >
                <Zap className="size-3 text-amber-400" />
                Rapido Link
              </button>
            </div>

            {errorMessage && (
              <p className="mt-3 flex items-center justify-center gap-1.5 text-sm text-red-400">
                <AlertCircle className="size-4" />
                {errorMessage}
              </p>
            )}
          </form>
        </div>

        {/* ── STATE 1: RADAR SCANNING TRANSITION ── */}
        {isSearching && (
          <div className="animate-card-fade-in my-8">
            <RadarScanner step={scanStep} />
          </div>
        )}

        {/* ── STATE 2: NOT FOUND VIEW ── */}
        {!isSearching && notFound && (
          <div className="animate-card-fade-in my-8 overflow-hidden rounded-3xl border border-red-500/20 bg-red-500/5 p-8 text-center backdrop-blur-xl">
            <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
              <AlertCircle className="size-7" />
            </div>
            <h2 className="text-xl font-bold text-white">Order Not Found</h2>
            <p className="mt-2 text-sm text-white/60 max-w-md mx-auto">
              We couldn&apos;t locate an order matching &ldquo;
              <span className="font-mono text-white font-semibold">{searchInput}</span>&rdquo;.
              Please verify your tracking code or phone number.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSearchInput("GRB-DEMO")
                  executeSearch("GRB-DEMO")
                }}
                className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-2.5 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"
              >
                View Live Demo Preview
              </button>
              <a
                href="https://wa.me/919150474495?text=Hi%20Go%20RoBo%2C%20I%20need%20help%20tracking%20my%20order"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white/80 hover:bg-white/10 transition"
              >
                <MessageCircle className="size-4 text-emerald-400" />
                Contact Support on WhatsApp
              </a>
            </div>
          </div>
        )}

        {/* ── STATE 3: ORDER LOADED VIEW WITH PERFECT TRANSITIONS ── */}
        {!isSearching && order && (
          <div className="space-y-6 animate-card-fade-in">
            {/* ── LIVE HYPERLOCAL WORKFLOW MOTION & PROMINENT TIME ── */}
            <CustomerOrderTrackingView
              order={{
                id: order.id,
                tracking_number: order.tracking_number,
                customer_name: order.customer_name,
                phone: order.phone,
                delivery_mode: order.delivery_mode,
                total: order.subtotal,
                status: order.status,
                status_label: order.status_label,
                delivery_estimate: order.delivery_estimate,
                estimated_delivery: order.estimated_delivery,
                estimated_delivery_updated_at: order.estimated_delivery_updated_at,
                items: order.items,
                doorstep_address: order.address,
                created_at: order.created_at,
                hyperlocal_tracking: order.hyperlocal_tracking,
              }}
              isStandalonePage={true}
            />

            {/* ── CARD 1: HERO STATUS & LIVE TELEMETRY BADGE ── */}
            <div
              className={`relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-white/10 via-white/5 to-transparent p-6 sm:p-8 backdrop-blur-xl transition-all duration-500 ${
                theme?.glow || ""
              }`}
            >
              {/* Ambient radial glow */}
              <div
                className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full opacity-25 blur-3xl"
                style={{ backgroundColor: theme?.accent || "#10b981" }}
              />

              <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  {/* Live Status Pill & Tracking Badge */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-mono font-semibold uppercase tracking-wider ${
                        theme?.badgeBg || ""
                      }`}
                    >
                      <span className="relative flex size-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-75" />
                        <span className="relative inline-flex size-2 rounded-full bg-current" />
                      </span>
                      {order.status_label}
                    </span>

                    {/* Delivery Mode Badge */}
                    {order.delivery_mode === "buzz" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
                        <Zap className="size-3.5 fill-current" />
                        Buzz Express (Same-Day)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300">
                        <Truck className="size-3.5" />
                        Standard Express
                      </span>
                    )}

                    {/* Order ID / Tracking Number with One-Click Copy */}
                    <button
                      type="button"
                      onClick={handleCopyTracking}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-mono text-white/70 hover:bg-white/10 transition active:scale-95"
                      title="Click to copy tracking code"
                    >
                      {copied ? (
                        <>
                          <Check className="size-3 text-emerald-400" />
                          <span className="text-emerald-400 font-semibold">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3 text-white/40" />
                          <span>{order.tracking_number || order.id.slice(0, 8)}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Customer Headline */}
                  <h2
                    className="mt-3 text-2xl sm:text-3xl font-extrabold text-white tracking-tight"
                    style={{ fontFamily: "DM Sans, sans-serif" }}
                  >
                    Order for {order.customer_name}
                  </h2>

                  {/* Estimated Delivery / Transit ETA & Price */}
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-white/60">
                    <div className="flex items-center gap-1.5">
                      <Clock className="size-4 text-emerald-400" />
                      <span>
                        {order.estimated_delivery ||
                          order.hyperlocal_tracking?.eta ||
                          order.delivery_estimate ||
                          "Awaiting estimated delivery time"}
                      </span>
                    </div>
                    <span>·</span>
                    <div className="flex items-center gap-1.5">
                      <Phone className="size-4 text-white/40" />
                      <span>+91 {order.phone}</span>
                    </div>
                    {order.subtotal > 0 && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                          Total: {formatINR(order.subtotal)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Right: Live Sync Button */}
                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 border-t border-white/10 pt-4 sm:border-0 sm:pt-0">
                  <button
                    type="button"
                    onClick={handleLiveRefresh}
                    disabled={isRefreshing}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-mono text-white/80 hover:bg-white/10 transition active:scale-95"
                  >
                    <RefreshCw className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                    <span>Live Sync</span>
                  </button>
                  <span className="text-[11px] font-mono text-white/35">
                    Ordered {formatDate(order.created_at)}
                  </span>
                </div>
              </div>
            </div>

            {/* ── CARD 2: INTERACTIVE STEPPER TIMELINE ── */}
            <div className="rounded-3xl border border-white/10 bg-black/40 p-6 sm:p-8 backdrop-blur-xl">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="text-xs font-mono uppercase tracking-wider text-emerald-400 font-semibold">
                    Delivery Telemetry
                  </span>
                  <h3 className="text-lg font-bold text-white">Transit Progress</h3>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono text-white/40">
                  <Radio className="size-3.5 text-emerald-400 animate-pulse" />
                  <span>Real-time GPS / Hub Status</span>
                </div>
              </div>

              <InteractiveTimeline
                order={order}
                selectedStep={selectedStep}
                onSelectStep={(idx) => setSelectedStep(idx)}
              />
            </div>

            {/* ── CARD 2.5: GO ROBO HYPERLOCAL EXPRESS RADAR (TIME ALONE, POINT-TO-POINT & PACKING TRANSITION) ── */}
            <HyperlocalRadarView
              orderId={order.id}
              trackingNumber={order.tracking_number}
              deliveryMode={order.delivery_mode}
              status={order.status}
              statusLabel={order.status_label}
              rawEta={order.estimated_delivery || order.hyperlocal_tracking?.eta || order.delivery_estimate}
              destinationAddress={order.address || (order.notes && order.notes.includes("Address:") ? order.notes : null)}
              customerName={order.customer_name}
              orderTotal={order.subtotal}
              createdAt={order.created_at}
              onRefresh={handleRefreshHyperlocal}
              isRefreshing={isScrapingLive}
            />

            {/* ── CARD 3: CARRIER & LOGISTICS TELEMETRY ── */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Carrier Details */}
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-md">
                <span className="text-[10px] font-mono uppercase tracking-wider text-white/40">
                  Logistics Carrier Fleet
                </span>
                <div className="mt-2 flex items-center justify-between">
                  <div>
                    <h4 className="text-base font-bold text-white">Go RoBo Express Dispatch</h4>
                    {order.tracking_number && (
                      <p className="mt-0.5 text-xs font-mono text-emerald-400">
                        AWB: {order.tracking_number}
                      </p>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                    <ShieldCheck className="size-3.5 text-emerald-400" />
                    <span>Verified Courier Active</span>
                  </span>
                </div>
              </div>

              {/* Delivery Pin / Location */}
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-md">
                <span className="text-[10px] font-mono uppercase tracking-wider text-white/40">
                  Delivery Destination
                </span>
                <div className="mt-2 flex items-center justify-between">
                  <div>
                    <h4 className="text-base font-bold text-white">
                      {order.delivery_mode === "buzz" ? "Chennai Buzz Direct" : "All-India Delivery"}
                    </h4>
                    <p className="mt-0.5 text-xs text-white/50">Verified contact: +91 {order.phone}</p>
                  </div>
                  {order.maps_url && (
                    <a
                      href={order.maps_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-white/10 border border-white/20 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/20 transition"
                    >
                      <MapPin className="size-3 text-emerald-400" /> View Pin
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* ── CARD 4: COMPONENT MANIFEST BREAKDOWN ── */}
            <div className="rounded-3xl border border-white/10 bg-black/40 backdrop-blur-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setItemsExpanded(!itemsExpanded)}
                className="w-full flex items-center justify-between p-6 text-left hover:bg-white/5 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                    <Box className="size-5" />
                  </div>
                  <div>
                    <span className="text-xs font-mono uppercase tracking-wider text-emerald-400 font-semibold">
                      Component Manifest
                    </span>
                    <h3 className="text-base font-bold text-white">
                      {order.items.length} Component{order.items.length === 1 ? "" : "s"} in Consignment
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-sm font-mono font-bold text-white">
                    {formatINR(order.subtotal)}
                  </span>
                  <ChevronRight
                    className={`size-4 text-white/40 transition-transform duration-300 ${
                      itemsExpanded ? "rotate-90" : ""
                    }`}
                  />
                </div>
              </button>

              {itemsExpanded && (
                <div className="border-t border-white/10 p-6 pt-2 space-y-3">
                  <div className="divide-y divide-white/5">
                    {order.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="py-3 flex items-center justify-between gap-4 text-sm hover:bg-white/5 px-2 rounded-lg transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Standardized Supabase Catalog SKU badge */}
                          <span className="shrink-0 rounded-md bg-white/10 border border-white/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                            {item.itemId}
                          </span>
                          <span className="whitespace-normal break-words text-white/85 font-medium">{item.name}</span>
                        </div>

                        <div className="flex shrink-0 items-center gap-4 font-mono">
                          <span className="text-xs text-white/40">×{item.quantity}</span>
                          <span className="text-xs text-white/80 font-semibold">
                            {formatINR(item.total_price)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Pricing Total Summary */}
                  <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between text-sm">
                    <span className="text-white/60">Subtotal</span>
                    <span className="font-mono text-base font-bold text-white">
                      {formatINR(order.subtotal)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* ── CARD: OFFICIAL AUTO-GENERATED TAX INVOICE (DELIVERED) ── */}
            {order.status === "delivered" && (
              <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-transparent p-6 sm:p-8 backdrop-blur-xl flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="flex items-center gap-4">
                  <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.3)]">
                    <FileText className="size-7" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-mono font-semibold text-emerald-300 border border-emerald-500/30 mb-1">
                      <CheckCircle2 className="size-3" />
                      TAX INVOICE AUTO-GENERATED
                    </div>
                    <h4 className="text-lg font-bold text-white">
                      Official Tax Invoice &amp; Bill Ready
                    </h4>
                    <p className="mt-0.5 text-xs text-white/60">
                      Certified invoice with complete company details (SHREE GROUPS OF COMPANIES / Go RoBo), HSN codes, and verified delivery seal.
                    </p>
                  </div>
                </div>

                <a
                  href={`/api/pdf?orderId=${encodeURIComponent(order.id)}&status=delivered`}
                  target="_blank"
                  download={`GoRoBo-Invoice-${order.tracking_number || order.id.slice(0, 8)}.pdf`}
                  className="shrink-0 inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-black shadow-lg shadow-emerald-500/30 hover:bg-emerald-400 transition active:scale-95"
                >
                  <Download className="size-4" />
                  Download Tax Invoice (PDF)
                </a>
              </div>
            )}

            {/* ── CARD: UPLOAD RECEIVED COMPONENTS PHOTOS (DELIVERED) ── */}
            {order.status === "delivered" && (
              <div className="rounded-3xl border border-cyan-500/35 bg-gradient-to-r from-cyan-500/15 via-emerald-500/10 to-transparent p-6 sm:p-8 backdrop-blur-xl flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="flex items-center gap-4">
                  <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                    <Camera className="size-7" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[11px] font-mono font-semibold text-cyan-300 border border-cyan-500/30 mb-1">
                      <CheckCircle2 className="size-3" />
                      DELIVERY VERIFICATION
                    </div>
                    <h4 className="text-lg font-bold text-white">
                      Upload Photos of All Received Components
                    </h4>
                    <p className="mt-0.5 text-xs text-white/60">
                      Confirm every module &amp; part in your package arrived safely by uploading photos of all components received.
                    </p>
                  </div>
                </div>

                <Link
                  href={`/received-photos?code=${encodeURIComponent(order.tracking_number || order.id)}`}
                  className="shrink-0 inline-flex items-center gap-2 rounded-2xl bg-cyan-400 px-6 py-3.5 text-sm font-bold text-black shadow-lg shadow-cyan-500/25 hover:bg-cyan-300 transition active:scale-95"
                >
                  <Camera className="size-4" />
                  Upload Component Photos
                </Link>
              </div>
            )}

            {/* ── CARD 5: 1-CLICK WHATSAPP CONCIERGE & SUPPORT ── */}
            <div className="rounded-3xl border border-emerald-500/20 bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent p-6 sm:p-8 backdrop-blur-xl flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h4 className="text-lg font-bold text-white flex items-center gap-2">
                  <MessageCircle className="size-5 text-emerald-400" />
                  Need Instant Assistance?
                </h4>
                <p className="mt-1 text-sm text-white/60">
                  Our Go RoBo Chennai dispatch desk is available on WhatsApp for live updates.
                </p>
              </div>

              <a
                href={order.whatsapp_support_url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-black shadow-lg shadow-emerald-500/30 hover:bg-emerald-400 transition active:scale-95"
              >
                Chat on WhatsApp <ArrowRight className="size-4" />
              </a>
            </div>
          </div>
        )}

        {/* ── STATE 4: DEFAULT IDLE TIPS (WHEN NO SEARCH YET) ── */}
        {!isSearching && !order && !notFound && (
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              {
                icon: Hash,
                title: "Tracking Code",
                desc: "Every order receives a GRB-XXXX tracking identifier upon checkout confirmation.",
              },
              {
                icon: Phone,
                title: "Mobile Lookup",
                desc: "Don't have your tracking code handy? Enter your 10-digit registered phone number.",
              },
              {
                icon: Zap,
                title: "Delivered in Minutes",
                desc: "Lightning delivery in minutes across Chennai via live hyper-local bike dispatch.",
              },
            ].map((tip, i) => {
              const Icon = tip.icon
              return (
                <div
                  key={i}
                  className="rounded-2xl border border-white/8 bg-white/4 p-5 text-center backdrop-blur-md hover:border-emerald-500/30 transition-all duration-300"
                >
                  <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <Icon className="size-5" />
                  </div>
                  <h4 className="text-sm font-bold text-white mb-1">{tip.title}</h4>
                  <p className="text-xs text-white/50 leading-relaxed">{tip.desc}</p>
                </div>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}

export default function TrackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[oklch(0.11_0.025_155)] flex items-center justify-center text-white/50 font-mono text-sm">
          Initializing telemetry interface…
        </div>
      }
    >
      <TrackContent />
    </Suspense>
  )
}
