"use client"

import React, { useRef, useState, useEffect } from "react"
import { motion, AnimatePresence, LayoutGroup } from "framer-motion"
import {
  Clock,
  Truck,
  Percent,
  FileCheck,
  CheckCircle2,
  Zap,
  Navigation,
  Compass,
  MapPin,
  Check,
  ShieldCheck,
  MessageCircle,
  Sparkles,
} from "lucide-react"
import { useExpressMode } from "@/components/motion/ExpressModeContext"
import { buildGeneralInquiryUrl } from "@/lib/contact"

const CHENNAI_NODES = [
  { name: "Guindy", x: 42, y: 52, label: "Electronics Hub" },
  { name: "OMR", x: 68, y: 72, label: "Robotics Strip" },
  { name: "Anna Nagar", x: 30, y: 32, label: "West Hub" },
  { name: "T. Nagar", x: 50, y: 44, label: "GoRoBo Central" },
  { name: "Tambaram", x: 38, y: 84, label: "South Gate" },
]

export function ValuePropGrid({ className = "" }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [expandedCard, setExpandedCard] = useState<"buzz" | "standard" | null>(null)
  const [mousePos, setMousePos] = useState({ x: -500, y: -500 })
  const [isHovered, setIsHovered] = useState(false)
  const [etaString, setEtaString] = useState("")

  const { isExpressPreview, setIsExpressPreview, toggleExpressPreview, triggerScan } = useExpressMode()

  // Calculate dynamic ETA = Current Time + 30 mins (Common for all)
  useEffect(() => {
    const updateEta = () => {
      const target = new Date(Date.now() + 30 * 60 * 1000)
      let hours = target.getHours()
      const minutes = target.getMinutes()
      const ampm = hours >= 12 ? "PM" : "AM"
      hours = hours % 12
      hours = hours ? hours : 12
      const minutesStr = minutes < 10 ? `0${minutes}` : minutes
      setEtaString(`${hours}:${minutesStr} ${ampm}`)
    }
    updateEta()
    const interval = setInterval(updateEta, 30000)
    return () => clearInterval(interval)
  }, [])

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    setMousePos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    })
  }

  return (
    <LayoutGroup>
      <div
        ref={containerRef}
        onMouseMove={handleMouseMove}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false)
          setExpandedCard(null)
          setMousePos({ x: -500, y: -500 })
        }}
        className={`relative mb-6 rounded-3xl p-1 ${className}`}
        style={
          {
            "--mouse-x": `${mousePos.x}px`,
            "--mouse-y": `${mousePos.y}px`,
          } as React.CSSProperties
        }
      >
        {/* Shared Cursor-Tracked Border Spotlight */}
        <div
          className="pointer-events-none absolute -inset-0.5 rounded-3xl opacity-0 transition-opacity duration-300"
          style={{
            opacity: isHovered ? 1 : 0,
            background: `radial-gradient(320px circle at var(--mouse-x) var(--mouse-y), var(--theme-accent, rgba(245, 158, 11, 0.45)), transparent 75%)`,
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. EXPANDING "BUZZ 30-MIN CHENNAI" RADAR BANNER (Double prominence / Hero bento cell) */}
          <motion.div
            layout
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            onMouseEnter={() => setExpandedCard("buzz")}
            onMouseLeave={() => setExpandedCard(null)}
            onClick={() => setExpandedCard((prev) => (prev === "buzz" ? null : "buzz"))}
            className={`group relative overflow-hidden rounded-2xl border-2 transition-all duration-300 backdrop-blur-md cursor-pointer ${
              expandedCard === "buzz"
                ? "col-span-1 sm:col-span-2 lg:col-span-4 border-amber-500 bg-zinc-950/95 shadow-[0_0_35px_rgba(245,158,11,0.3)] p-5"
                : "col-span-1 sm:col-span-2 lg:col-span-2 border-amber-500/40 bg-zinc-950/85 hover:border-amber-500/80 hover:shadow-xl p-4"
            }`}
          >
            {/* Chennai Hyperlocal Radar Map background */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-35" aria-hidden="true">
              {/* Concentric sonar rings pulsing outward from central hub */}
              <div className="absolute right-4 top-1/2 size-48 -translate-y-1/2">
                <span className="absolute inset-0 rounded-full border border-amber-500/30 animate-ping" style={{ animationDuration: "3.2s" }} />
                <span className="absolute -inset-8 rounded-full border border-amber-500/20 animate-ping" style={{ animationDuration: "3.2s", animationDelay: "1s" }} />
                <span className="absolute -inset-16 rounded-full border border-amber-500/10 animate-ping" style={{ animationDuration: "3.2s", animationDelay: "2s" }} />
                {/* 360-degree radar sweep beam */}
                <div
                  className="absolute inset-0 rounded-full animate-spin"
                  style={{
                    animationDuration: "5s",
                    background: "conic-gradient(from 0deg, transparent 0deg, rgba(245, 158, 11, 0.35) 60deg, transparent 65deg)",
                  }}
                />
              </div>

              {/* Chennai Metro Micro-Nodes: Guindy, OMR, Anna Nagar, T. Nagar, Tambaram */}
              <div className="absolute inset-0 hidden sm:block">
                {CHENNAI_NODES.map((node) => (
                  <div
                    key={node.name}
                    className="absolute flex items-center gap-1 -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${node.x}%`, top: `${node.y}%` }}
                  >
                    <span className="size-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_#f59e0b] animate-pulse" />
                    <span className="text-[9px] font-mono text-amber-300/80 font-bold tracking-tight">
                      {node.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative z-10 flex flex-col gap-3">
              {/* Header Strip with Live Dynamic ETA Pill & Express Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-500 border border-amber-500/40 shadow-inner">
                    <span className="absolute inset-0 rounded-xl bg-amber-400/25 animate-ping opacity-60" style={{ animationDuration: "2.4s" }} />
                    <Clock className="size-5 relative z-10" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-black text-amber-400 tracking-tight sm:text-lg">
                        BUZZ &middot; 30 MINS
                      </span>
                      <span className="rounded-full bg-amber-500/20 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        CHENNAI EXPRESS
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Navigation className="size-3 text-amber-500" />
                      Instant 30-Min Dispatch to Guindy, OMR, T. Nagar, Anna Nagar &amp; Tambaram
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Dynamic ETA Pill: Current Time + 30 mins */}
                  {etaString && (
                    <div className="flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/35 px-3 py-1 text-xs font-mono font-bold text-amber-300 shadow-xs">
                      <Zap className="size-3.5 fill-amber-400 text-amber-400 animate-pulse" />
                      <span>Order now &rarr; At your desk in <strong>30 mins ({etaString})</strong></span>
                    </div>
                  )}

                  {/* Express Preview Toggle Pill */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      toggleExpressPreview()
                    }}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all shadow-sm cursor-pointer ${
                      isExpressPreview
                        ? "bg-amber-500 text-zinc-950 font-bold shadow-[0_0_16px_rgba(245,158,11,0.8)] ring-2 ring-amber-300"
                        : "bg-secondary/70 text-foreground border border-border/80 hover:bg-amber-500/20 hover:border-amber-500/50"
                    }`}
                    title="Toggle 30-Min Express badges across the whole catalog"
                  >
                    <Sparkles className={`size-3.5 ${isExpressPreview ? "animate-spin text-zinc-950" : "text-amber-500"}`} />
                    <span>{isExpressPreview ? "⚡ 30-Min Active across Catalog" : "⚡ Preview 30-Min Dispatch"}</span>
                  </button>
                </div>
              </div>

              {/* 3-Step High-Speed Fulfillment Flow (Visible on Hover/Expand or Mobile) */}
              <AnimatePresence>
                {expandedCard === "buzz" && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.3 }}
                    className="overflow-hidden pt-3 border-t border-amber-500/20"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {/* Step 1 */}
                      <div className="flex items-center gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400 font-mono font-bold text-xs border border-amber-500/30">
                          01
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-foreground">00&ndash;05 min</span>
                            <CheckCircle2 className="size-3.5 text-amber-400" />
                          </div>
                          <p className="text-xs text-muted-foreground leading-snug">
                            Component Picked &amp; Bench-Tested
                          </p>
                        </div>
                      </div>

                      {/* Step 2 */}
                      <div className="flex items-center gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400 font-mono font-bold text-xs border border-amber-500/30">
                          02
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-foreground">05&ndash;15 min</span>
                            <Truck className="size-3.5 text-amber-400" />
                          </div>
                          <p className="text-xs text-muted-foreground leading-snug">
                            Instant Dedicated Rider Dispatch
                          </p>
                        </div>
                      </div>

                      {/* Step 3 */}
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 sm:flex-row">
                        <div className="flex items-center gap-3">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/25 text-emerald-400 font-mono font-bold text-xs border border-emerald-500/40">
                            03
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-foreground">15&ndash;30 min</span>
                              <MapPin className="size-3.5 text-emerald-400 animate-bounce" />
                            </div>
                            <p className="text-xs text-emerald-400 font-semibold leading-snug">
                              At Your Desk in Chennai
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            window.open(buildGeneralInquiryUrl(), "_blank", "noopener,noreferrer")
                          }}
                          className="shrink-0 flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white shadow-md hover:bg-emerald-500 transition-colors cursor-pointer"
                        >
                          <MessageCircle className="size-3.5" />
                          <span>WhatsApp</span>
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          {/* 2. "STANDARD 1 DAY" PAN-INDIA FLIGHT ARC CARD */}
          <motion.div
            layout
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            onMouseEnter={() => setExpandedCard("standard")}
            onMouseLeave={() => setExpandedCard(null)}
            className={`group relative overflow-hidden rounded-2xl border transition-all duration-300 backdrop-blur-md cursor-pointer ${
              expandedCard === "standard"
                ? "col-span-1 sm:col-span-2 border-blue-500 bg-card/95 shadow-xl p-4"
                : "border-blue-500/30 bg-card/90 hover:border-blue-500/60 hover:shadow-lg p-3"
            }`}
          >
            {/* SVG Trajectory Flight Arc from Chennai across India */}
            <div className="pointer-events-none absolute inset-0 opacity-20 overflow-hidden" aria-hidden="true">
              <svg className="size-full stroke-blue-400 fill-none" viewBox="0 0 200 100">
                <path d="M 20 80 Q 100 10 180 50" strokeWidth="2" strokeDasharray="4 4" />
                <circle cx="20" cy="80" r="4" fill="#3b82f6" />
                <circle cx="180" cy="50" r="4" fill="#60a5fa" />
              </svg>
            </div>

            <div className="relative z-10 flex flex-col justify-between h-full gap-2">
              <div className="flex items-center gap-2.5">
                <div className="relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500 overflow-hidden">
                  <Truck className="size-4.5 transition-transform duration-300 group-hover:translate-x-1" />
                  <span className="absolute left-0.5 h-0.5 w-2 rounded-full bg-blue-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <div>
                  <span className="block text-sm font-bold text-foreground">Standard &middot; 1 day</span>
                  <span className="block text-xs font-medium text-muted-foreground">Pan-India Express Flight</span>
                </div>
              </div>

              {expandedCard === "standard" && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="pt-2 text-[11px] text-blue-400 font-mono font-medium flex items-center justify-between"
                >
                  <span>Chennai &rarr; Bangalore / Hyd / Mumbai</span>
                  <span className="font-bold">Next-Day Air</span>
                </motion.div>
              )}
            </div>
          </motion.div>

          {/* 3. "2% OFF EVERY ORDER" CARD */}
          <motion.div
            layout
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            className="group relative overflow-hidden rounded-2xl border border-emerald-500/35 bg-card/90 p-3 backdrop-blur-md transition-all duration-300 hover:border-emerald-500/70 hover:shadow-lg"
          >
            {/* Rotating Conic Gradient Border Shimmer Beam */}
            <div
              className="pointer-events-none absolute -inset-[100%] z-0 opacity-20 transition-opacity duration-300 group-hover:opacity-40 animate-spin"
              style={{
                animationDuration: "5s",
                background: "conic-gradient(from 0deg, transparent 0deg, #10b981 120deg, transparent 240deg)",
              }}
              aria-hidden="true"
            />

            <div className="relative z-10 flex items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                <motion.div
                  animate={{ y: [0, -3, 0] }}
                  transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                >
                  <Percent className="size-4.5" />
                </motion.div>
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">2% off</span>
                <span className="text-xs font-medium text-muted-foreground">Every order &middot; Cart instant</span>
              </div>
            </div>
          </motion.div>

          {/* 4. "ALL CHENNAI IN MINUTES" CARD WITH 3D HOLOGRAPHIC BADGE FLIP */}
          <motion.div
            layout
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            className="group relative overflow-hidden rounded-2xl border border-cyan-500/35 bg-card/90 p-3 backdrop-blur-md transition-all duration-300 hover:border-cyan-500/70 hover:shadow-[0_0_24px_rgba(6,182,212,0.25)]"
          >
            {/* Holographic metallic shine sweep on hover */}
            <div
              className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-cyan-400/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
              aria-hidden="true"
            />

            <div className="relative z-10 flex items-center gap-2.5">
              <div className="relative flex size-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-500 transition-transform duration-500 [transform-style:preserve-3d] group-hover:[transform:rotateY(180deg)]">
                <div className="[backface-visibility:hidden]">
                  <Zap className="size-4.5 fill-cyan-400 text-cyan-400 animate-pulse" />
                </div>
                <div className="absolute inset-0 flex items-center justify-center [backface-visibility:hidden] [transform:rotateY(180deg)] text-cyan-400 font-bold text-xs">
                  <CheckCircle2 className="size-4.5 text-cyan-500" />
                </div>
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold text-foreground">All Chennai in Minutes</span>
                <span className="text-xs font-medium text-muted-foreground">Express Hyperlocal &middot; Instant Dispatch</span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </LayoutGroup>
  )
}
