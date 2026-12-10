"use client"

import React, { useState, useRef, useEffect } from "react"
import {
  Cpu,
  Sparkles,
  Package,
  Send,
  Loader2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Download,
  RotateCcw,
  Zap,
  Clock,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Copy,
  Check,
  X,
} from "lucide-react"
import Link from "next/link"
import { useAuth } from "@/components/auth-context"

interface ComponentItem {
  name: string
  qty: number
  estimatedPriceINR: number
  subtotal: number
  notes?: string
}

interface ProjectEstimate {
  projectTitle: string
  description: string
  complexity: "Beginner" | "Intermediate" | "Advanced"
  estimatedBuildTime: string
  components: ComponentItem[]
  totalEstimateINR: number
  imagePrompt: string
  imageUrl?: string
  imageSource?: "gemini-nano-banana" | "gemini-argon" | "gemini-flash-image" | "gemini-image-processing" | "gemini-imagen" | "dall-e-3" | "realistic-render" | "concept-cad"
  aiEngine?: string
  imageModel?: string
  generatedAt: string
}

const EXAMPLE_PROMPTS = [
  "Autonomous GPS Quadcopter Drone (F450)",
  "Arduino & IoT-based Smart Automated Garden System",
  "ESP32 WiFi-controlled 4-wheel Robot Car",
  "FPV Racing Drone with Brushless Motors & ESCs",
  "Raspberry Pi AI Face Recognition Door Lock",
  "Ultrasonic Obstacle-Avoiding Robot with OLED display",
  "Smart Home Automation with Relay & Voice Control",
  "Line Follower Robot with PID Control",
]

const COMPLEXITY_COLORS = {
  Beginner: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
  Intermediate: "text-amber-600 dark:text-amber-400 bg-amber-500/10",
  Advanced: "text-red-600 dark:text-red-400 bg-red-500/10",
}

function formatINR(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount)
}

export default function EstimatePage() {
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [estimate, setEstimate] = useState<ProjectEstimate | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [imageLoaded, setImageLoaded] = useState(false)
  const { openAuthModal } = useAuth()
  const [showAllComponents, setShowAllComponents] = useState(false)
  const [usedDemo, setUsedDemo] = useState(false)
  const [showLightbox, setShowLightbox] = useState(false)
  const resultRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      localStorage.removeItem("gorobo_gemini_key")
    } catch {
      // Ignore storage errors
    }
  }, [])

  const handleExportBom = () => {
    if (!estimate) return
    const lines = [
      `Go-RoBo Project Estimate: ${estimate.projectTitle}`,
      `Complexity: ${estimate.complexity} | Est. Build Time: ${estimate.estimatedBuildTime}`,
      `Generated: ${new Date(estimate.generatedAt).toLocaleString("en-IN")}`,
      "",
      "Bill of Materials (BOM):",
      ...estimate.components.map(
        (c, idx) =>
          `${idx + 1}. ${c.name} x${c.qty} — ₹${c.estimatedPriceINR} each = ₹${c.subtotal}`
      ),
      "",
      `Estimated Total: ₹${estimate.totalEstimateINR.toLocaleString("en-IN")}`,
      "",
      estimate.description,
    ]
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `GoRoBo-Estimate-${Date.now().toString(36).toUpperCase()}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleEstimate = async (projectInput?: string) => {
    const query = (projectInput || input).trim()
    if (!query) return

    setIsLoading(true)
    setError(null)
    setEstimate(null)
    setImageLoaded(false)
    setShowAllComponents(false)
    setUsedDemo(false)

    try {
      const res = await fetch("/api/ai/project-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          projectTitle: query,
        }),
      })

      const data = await res.json()

      if (res.status === 401 || data?.requireAuth) {
        openAuthModal()
        throw new Error(data.error || "Please sign in with Google or Phone OTP to generate AI project estimates.")
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to generate estimate")
      }

      setEstimate(data.estimate)
      setUsedDemo(data.usedDemo || false)

      // Smooth scroll to result
      setTimeout(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
      }, 100)
    } catch (err: any) {
      setError(err.message || "Something went wrong. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  const handleReset = () => {
    setEstimate(null)
    setError(null)
    setUsedDemo(false)
    setInput("")
    setImageLoaded(false)
  }

  const handleCopyPrompt = async () => {
    if (!estimate?.imagePrompt) return
    await navigator.clipboard.writeText(estimate.imagePrompt)
    setCopiedPrompt(true)
    setTimeout(() => setCopiedPrompt(false), 2000)
  }

  const visibleComponents = showAllComponents
    ? estimate?.components || []
    : (estimate?.components || []).slice(0, 6)

  return (
    <div className="min-h-screen bg-background">
      {/* ── Hero Section ────────────────────────────────────────────── */}
      <div className="relative overflow-hidden border-b border-border bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900">
        {/* Animated grid background */}
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(rgba(59,130,246,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(59,130,246,0.3) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        {/* Glowing orbs */}
        <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-32 top-0 h-96 w-96 rounded-full bg-violet-600/20 blur-3xl" />

        <div className="relative mx-auto max-w-4xl px-4 py-16 sm:py-24 text-center">
          {/* Badge */}
          <div className="mb-6 flex flex-wrap items-center justify-center gap-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-4 py-1.5 text-xs font-semibold text-blue-400">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              <span>Authenticated Server AI BOM & Concept Visualizer</span>
            </div>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight">
            AI Project Estimator
            <br />
            <span className="bg-gradient-to-r from-blue-400 via-cyan-400 to-violet-400 bg-clip-text text-transparent">
              & Concept Visualizer
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm sm:text-base text-blue-200/70 leading-relaxed">
            Describe your robotics or IoT project idea. Our AI will generate a complete
            Bill of Materials with Indian market pricing — plus a photorealistic 3D concept render.
          </p>

          {/* Search Input */}
          <div className="mx-auto mt-10 max-w-2xl">
            <div className="relative flex items-center rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm shadow-2xl ring-1 ring-inset ring-white/10 focus-within:ring-blue-500/50 transition-all">
              <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center pl-4">
                <Cpu className="h-5 w-5 text-blue-400" />
              </div>
              <input
                type="text"
                id="project-estimator-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !isLoading && handleEstimate()}
                placeholder="e.g. Arduino IoT Smart Garden System..."
                className="flex-1 bg-transparent px-3 py-4 text-sm text-white placeholder:text-white/30 focus:outline-none"
                disabled={isLoading}
              />
              <button
                id="generate-estimate-btn"
                onClick={() => handleEstimate()}
                disabled={isLoading || !input.trim()}
                className="m-1.5 flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40 transition-all"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:block">{isLoading ? "Estimating…" : "Estimate"}</span>
              </button>
            </div>

            {/* Loading states */}
            {isLoading && (
              <div className="mt-4 flex items-center justify-center gap-3 text-xs text-blue-300/70">
                <div className="flex gap-1">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:0ms]" />
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:150ms]" />
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-400 animate-bounce [animation-delay:300ms]" />
                </div>
                <span>
                  Analyzing project specs + generating photorealistic concept visual…
                </span>
              </div>
            )}
          </div>

          {/* Example prompts */}
          <div className="mx-auto mt-6 flex max-w-2xl flex-wrap items-center justify-center gap-2">
            {EXAMPLE_PROMPTS.slice(0, 4).map((prompt) => (
              <button
                key={prompt}
                onClick={() => {
                  setInput(prompt)
                  handleEstimate(prompt)
                }}
                disabled={isLoading}
                className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-white/60 hover:border-blue-400/50 hover:bg-white/10 hover:text-white/90 transition-all disabled:pointer-events-none truncate max-w-[200px]"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Error State ──────────────────────────────────────────────── */}
      {error && (
        <div className="mx-auto mt-8 max-w-2xl px-4">
          <div className="flex items-start gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-600 dark:text-red-400">
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <div>
              <p className="font-semibold">Estimate Failed</p>
              <p className="mt-0.5 text-xs opacity-80">{error}</p>
            </div>
            <button onClick={handleReset} className="ml-auto rounded-lg border border-red-500/20 px-3 py-1 text-xs hover:bg-red-500/10 transition-colors">
              Try Again
            </button>
          </div>
        </div>
      )}

      {/* ── Estimate Result ───────────────────────────────────────────── */}
      {estimate && (
        <div ref={resultRef} className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          {/* Demo mode banner */}
          {usedDemo && (
            <div className="mb-5 flex items-start gap-3 rounded-2xl border border-blue-500/20 bg-blue-500/5 px-4 py-3 text-xs">
              <Sparkles className="mt-0.5 h-4 w-4 flex-shrink-0 text-blue-500" />
              <div>
                <p className="font-semibold text-blue-600 dark:text-blue-400">Go RoBo Intelligent Engine • Component Database & 3D CAD Blueprint</p>
                <p className="mt-0.5 text-muted-foreground">
                  Estimate generated using Indian electronics market pricing catalogue. Real-time 3D CAD blueprints are rendered natively for interactive viewing.
                </p>
              </div>
            </div>
          )}

          {/* Header row */}
          <div className="mb-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-2xl font-black text-foreground">{estimate.projectTitle}</h2>
                <span
                  className={`rounded-full px-3 py-0.5 text-xs font-bold ${COMPLEXITY_COLORS[estimate.complexity] || COMPLEXITY_COLORS.Intermediate}`}
                >
                  {estimate.complexity}
                </span>
                {usedDemo && (
                  <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-500">
                    Demo
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed max-w-2xl">
                {estimate.description}
              </p>
              <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  {estimate.estimatedBuildTime} build time
                </span>
                <span className="flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5" />
                  {estimate.components.length} components
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  {new Date(estimate.generatedAt).toLocaleTimeString("en-IN")}
                </span>
              </div>
            </div>

            <div className="flex gap-2 flex-shrink-0">
              <button
                onClick={handleReset}
                className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                New Estimate
              </button>
              <button
                type="button"
                onClick={handleExportBom}
                className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-500 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export BOM (.txt)
              </button>
            </div>
          </div>

          {/* ── Two Column Layout: Image | BOM ──────────────────────── */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Concept Image Card */}
            <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <h3 className="font-bold text-sm text-foreground">
                      {estimate.imageSource === "gemini-nano-banana"
                        ? "Gemini Nano Banana Render"
                        : estimate.imageSource === "gemini-argon"
                        ? "Gemini Argon 3D Concept"
                        : estimate.imageSource === "gemini-flash-image"
                        ? "Gemini Flash Concept Render"
                        : estimate.imageSource === "gemini-image-processing"
                        ? "Gemini Image Processing Render"
                        : estimate.imageSource === "gemini-imagen" || estimate.imageUrl?.startsWith("data:")
                        ? "Realistic Concept Photo"
                        : estimate.imageSource === "realistic-render" || estimate.imageUrl?.includes("-realistic")
                        ? "Realistic 3D Concept"
                        : "3D Concept Render"}
                    </h3>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      estimate.imageSource?.startsWith("gemini-") || estimate.imageUrl?.startsWith("data:")
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                        : estimate.imageSource === "realistic-render" || estimate.imageUrl?.includes("-realistic")
                        ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20"
                        : estimate.imageSource === "dall-e-3"
                        ? "bg-violet-500/10 text-violet-600 dark:text-violet-400"
                        : "bg-slate-500/10 text-slate-600 dark:text-slate-400"
                    }`}>
                      {estimate.imageSource === "gemini-nano-banana"
                        ? "✨ Gemini Nano Banana"
                        : estimate.imageSource === "gemini-argon"
                        ? "✨ Gemini 4 Argon"
                        : estimate.imageSource === "gemini-flash-image"
                        ? "✨ Gemini Flash Image"
                        : estimate.imageSource === "gemini-image-processing"
                        ? "✨ Gemini Image Processing"
                        : estimate.imageSource === "gemini-imagen" || estimate.imageUrl?.startsWith("data:")
                        ? "✨ Gemini Image"
                        : estimate.imageSource === "realistic-render" || estimate.imageUrl?.includes("-realistic")
                        ? "Realistic 3D Render"
                        : estimate.imageSource === "dall-e-3"
                        ? "DALL·E 3"
                        : "3D CAD Blueprint"}
                    </span>
                  </div>
                  {estimate.imageUrl && (
                    <div className="flex items-center gap-2">
                      <a
                        href={estimate.imageUrl}
                        download={`${estimate.projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-concept.${
                          estimate.imageUrl.startsWith("data:image/jpeg") || estimate.imageUrl.endsWith(".jpg")
                            ? "jpg"
                            : estimate.imageUrl.endsWith(".png")
                            ? "png"
                            : "svg"
                        }`}
                        className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted transition-colors"
                        title="Download Concept Render"
                      >
                        <Download className="h-3 w-3" />
                        Download
                      </a>
                      <button
                        onClick={() => setShowLightbox(true)}
                        className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted transition-colors"
                        title="Full Size Lightbox"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Enlarge
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div
                onClick={() => estimate.imageUrl && setShowLightbox(true)}
                className={`relative aspect-square bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 ${estimate.imageUrl ? "cursor-zoom-in group" : ""}`}
              >
                {estimate.imageUrl ? (
                  <>
                    {!imageLoaded && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Loader2 className="h-8 w-8 animate-spin text-violet-400/50" />
                      </div>
                    )}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={estimate.imageUrl}
                      alt={`3D concept render of ${estimate.projectTitle}`}
                      className={`h-full w-full object-contain p-2 transition-opacity duration-700 ${imageLoaded ? "opacity-100" : "opacity-0"}`}
                      onLoad={() => setImageLoaded(true)}
                    />
                    <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 backdrop-blur-md border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-white flex items-center gap-1.5 pointer-events-none shadow-lg">
                      <ExternalLink className="h-3 w-3 text-cyan-400" />
                      Click to Enlarge
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 text-white/20">
                      <ImageIcon className="h-8 w-8" />
                    </div>
                    <p className="text-xs text-white/50 leading-relaxed">
                      Generating 3D concept blueprint…
                    </p>
                  </div>
                )}
              </div>

              {/* Image Prompt */}
              <div className="border-t border-border px-5 py-3 bg-muted/30">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                    <span className="font-semibold text-foreground">Prompt:</span>{" "}
                    {estimate.imagePrompt}
                  </p>
                  <button
                    onClick={handleCopyPrompt}
                    className="flex-shrink-0 flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted transition-colors"
                  >
                    {copiedPrompt ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Bill of Materials Card */}
            <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm flex flex-col">
              <div className="border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
                    <Package className="h-4 w-4" />
                  </div>
                  <h3 className="font-bold text-sm text-foreground">Bill of Materials</h3>
                  <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                    {estimate.components.length} items
                  </span>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto">
                {/* Column Headers */}
                <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 px-5 py-2 border-b border-border bg-muted/40">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Component</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Qty</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Unit ₹</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Total</span>
                </div>

                <div className="divide-y divide-border/50">
                  {visibleComponents.map((component, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 px-5 py-3 hover:bg-muted/30 transition-colors"
                    >
                      <div>
                        <p className="text-xs font-medium text-foreground leading-snug">{component.name}</p>
                        {component.notes && (
                          <p className="mt-0.5 text-[10px] text-muted-foreground">{component.notes}</p>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground text-right self-center">
                        ×{component.qty}
                      </span>
                      <span className="text-xs text-muted-foreground text-right self-center font-mono">
                        {component.estimatedPriceINR.toLocaleString("en-IN")}
                      </span>
                      <span className="text-xs font-semibold text-foreground text-right self-center font-mono">
                        ₹{component.subtotal.toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Show more / less */}
                {estimate.components.length > 6 && (
                  <button
                    onClick={() => setShowAllComponents(!showAllComponents)}
                    className="flex w-full items-center justify-center gap-1.5 border-t border-border px-5 py-3 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors"
                  >
                    {showAllComponents ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" />
                        Show Less
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" />
                        Show {estimate.components.length - 6} More Components
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Total Footer */}
              <div className="border-t border-border bg-gradient-to-r from-blue-500/5 to-violet-500/5 px-5 py-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">Estimated Total (Indian Market)</p>
                    <p className="text-2xl font-black text-foreground mt-0.5">
                      {formatINR(estimate.totalEstimateINR)}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Inclusive of all components · Prices may vary by supplier
                    </p>
                  </div>
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 shadow-lg shadow-blue-500/20">
                    <TrendingUp className="h-6 w-6 text-white" />
                  </div>
                </div>

                {/* CTA */}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href="/simulator"
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 transition-colors"
                  >
                    <Cpu className="h-3.5 w-3.5" />
                    Simulate &amp; Buy Kit
                  </Link>
                  <Link
                    href="/"
                    className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-500 transition-colors"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Shop Components
                  </Link>
                  <a
                    href={`https://wa.me/919150474495?text=${encodeURIComponent(`Hi! I need components for: ${estimate.projectTitle} (Est. ${formatINR(estimate.totalEstimateINR)}). Can you help me source everything?`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                  >
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                    </svg>
                    WhatsApp Order
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* More project ideas */}
          <div className="mt-8">
            <p className="mb-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Try Another Project</p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLE_PROMPTS.filter((p) => p !== estimate.projectTitle).map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => {
                    setInput(prompt)
                    handleEstimate(prompt)
                  }}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground hover:border-blue-500/50 hover:bg-muted hover:text-foreground transition-all"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Empty State Info Cards ────────────────────────────────────── */}
      {!estimate && !isLoading && !error && (
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {[
              {
                icon: Cpu,
                color: "blue",
                title: "Structured BOM",
                desc: "Get a complete Bill of Materials with component names, quantities, and realistic Indian market pricing in INR.",
              },
              {
                icon: Sparkles,
                color: "violet",
                title: "3D Concept Render",
                desc: "DALL·E 3 generates a photorealistic studio render of your project — perfect for reports and presentations.",
              },
              {
                icon: Zap,
                color: "amber",
                title: "Instant Sourcing",
                desc: "One-click to shop matched components from Go RoBo's catalog or WhatsApp the full list to our team.",
              },
            ].map(({ icon: Icon, color, title, desc }) => (
              <div
                key={title}
                className="rounded-2xl border border-border bg-card p-6 shadow-sm"
              >
                <div
                  className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-${color}-500/10 text-${color}-600`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-bold text-foreground">{title}</h3>
                <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── 3D Concept Render Lightbox Modal ────────────────────── */}
      {showLightbox && estimate?.imageUrl && (
        <div
          onClick={() => setShowLightbox(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 sm:p-8 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full max-h-[92vh] bg-slate-950 border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-400">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-white">{estimate.projectTitle}</h4>
                  <p className="text-[11px] text-white/50">
                    {estimate.imageSource === "gemini-nano-banana"
                      ? "Gemini Nano Banana • 3D Concept Render"
                      : estimate.imageSource === "gemini-argon"
                      ? "Gemini 4 Argon • 3D Concept Visualizer"
                      : estimate.imageSource === "gemini-flash-image"
                      ? "Gemini Flash Image • Photorealistic Render"
                      : estimate.imageSource === "gemini-image-processing"
                      ? "Gemini Image Processing • Visual Blueprint"
                      : estimate.imageSource === "gemini-imagen" || estimate.imageUrl?.startsWith("data:")
                      ? "Google Gemini • Ultra HD Concept Photo"
                      : estimate.imageSource === "realistic-render" || estimate.imageUrl?.includes("-realistic")
                      ? "Realistic 3D Concept Render"
                      : "3D CAD Concept Visualizer • Vector Blueprint"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={estimate.imageUrl}
                  download={`${estimate.projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-concept.${
                    estimate.imageUrl.startsWith("data:image/jpeg") || estimate.imageUrl.endsWith(".jpg")
                      ? "jpg"
                      : estimate.imageUrl.endsWith(".png")
                      ? "png"
                      : "svg"
                  }`}
                  className="flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3.5 py-1.5 text-xs text-white transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Render
                </a>
                <button
                  onClick={() => setShowLightbox(false)}
                  className="rounded-xl px-3 py-1.5 text-white/70 hover:bg-white/10 hover:text-white transition-colors text-sm font-bold"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="p-4 sm:p-8 flex items-center justify-center bg-black/50 overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={estimate.imageUrl}
                alt={estimate.projectTitle}
                className="max-h-[68vh] w-auto object-contain rounded-2xl shadow-2xl"
              />
            </div>
            <div className="border-t border-white/10 px-6 py-3.5 bg-white/5 text-[11px] text-white/70">
              <span className="font-semibold text-white">Concept Prompt:</span> {estimate.imagePrompt}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
