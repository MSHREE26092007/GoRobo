"use client"

import React, { useState, useRef, useEffect } from "react"
import { motion, useSpring, useTransform, AnimatePresence } from "framer-motion"
import { Cpu, Layers, Zap, CheckCircle2, ShieldCheck, Activity, Film } from "lucide-react"
import { VideoMotionModal } from "@/components/media/VideoMotionModal"

export function ExplodedHardwareHero({ className = "" }: { className?: string }) {
  const [isAssembled, setIsAssembled] = useState(false)
  const [hasFiredPulse, setHasFiredPulse] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  // Spring physics for 3D tilt tracking
  const springX = useSpring(0, { stiffness: 220, damping: 22 })
  const springY = useSpring(0, { stiffness: 220, damping: 22 })

  const rotX = useTransform(springY, [-0.5, 0.5], [62, 48])
  const rotZ = useTransform(springX, [-0.5, 0.5], [-42, -28])

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const nx = (e.clientX - rect.left) / rect.width - 0.5
    const ny = (e.clientY - rect.top) / rect.height - 0.5
    springX.set(nx)
    springY.set(ny)
  }

  const handleMouseEnter = () => {
    setIsHovered(true)
    setIsAssembled(true)
    setHasFiredPulse(true)
  }

  const handleMouseLeave = () => {
    setIsHovered(false)
    springX.set(0)
    springY.set(0)
  }

  // Also auto-assemble on scroll
  useEffect(() => {
    const onScroll = () => {
      if (window.scrollY > 40 && !isAssembled) {
        setIsAssembled(true)
        setHasFiredPulse(true)
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [isAssembled])

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`relative mb-6 overflow-hidden rounded-3xl border border-border/80 bg-gradient-to-br from-card/85 via-background/90 to-card/75 p-5 shadow-xl backdrop-blur-md transition-all duration-300 hover:border-emerald-500/40 ${className}`}
    >
      {/* Background Circuit Grid & Pulse Beam */}
      <div className="pointer-events-none absolute inset-0 opacity-15" aria-hidden="true">
        <div
          className="size-full"
          style={{
            backgroundImage: `radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)`,
            backgroundSize: "24px 24px",
          }}
        />
      </div>

      {/* Animated Circuit Trace Pulse fired into Search & Value-Props below */}
      <AnimatePresence>
        {hasFiredPulse && (
          <motion.div
            initial={{ scaleY: 0, opacity: 1 }}
            animate={{ scaleY: 1, opacity: [1, 0.8, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: "easeOut" }}
            className="pointer-events-none absolute -bottom-2 left-1/2 h-14 w-1 -translate-x-1/2 origin-top bg-gradient-to-b from-emerald-400 via-teal-300 to-transparent shadow-[0_0_16px_rgba(16,185,129,0.9)]"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Left Info & Status Controls */}
        <div className="flex flex-1 flex-col gap-2.5 z-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <Activity className="size-3.5 animate-pulse" />
              Robotics Subsystem Architecture
            </span>
            <button
              type="button"
              onClick={() => {
                setIsAssembled((prev) => !prev)
                setHasFiredPulse(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-3 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
            >
              <Layers className="size-3.5 text-emerald-500" />
              {isAssembled ? "Explode Stack" : "Snap Assemble"}
            </button>
            <button
              type="button"
              onClick={() => setIsVideoModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-0.5 text-xs font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/20 cursor-pointer"
            >
              <Film className="size-3.5 text-emerald-400" />
              Watch 3D Motion Reel
            </button>
          </div>

          <div>
            <h3 className="text-lg font-bold text-foreground sm:text-xl">
              GoRoBo Smart ESC &amp; Motor Controller Architecture
            </h3>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              Explore the 4-layer stacked hardware: Gold Header Pins &rarr; Heavy Copper PCB &rarr; 40A MOSFET Stage &rarr; Telemetry Heatsink.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-mono font-medium text-foreground">
              <CheckCircle2 className="size-3.5 text-emerald-500" />
              State:{" "}
              <strong className={isAssembled ? "text-emerald-500" : "text-amber-500"}>
                {isAssembled ? "UNIFIED MODULE (ASSEMBLED)" : "ISOMETRIC EXPLODED (4 LAYERS)"}
              </strong>
            </span>
            <span className="hidden sm:inline">&middot;</span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="size-3.5 text-blue-500" />
              Verified 6,568 Component Compatibility
            </span>
          </div>
        </div>

        {/* Right 3D Stack Visualizer */}
        <div className="relative flex h-56 w-full items-center justify-center lg:h-64 lg:w-96 select-none">
          <div
            className="relative flex items-center justify-center"
            style={{
              perspective: 1000,
              transformStyle: "preserve-3d",
            }}
          >
            <motion.div
              style={{
                rotateX: rotX,
                rotateZ: rotZ,
                transformStyle: "preserve-3d",
              }}
              className="relative size-44 sm:size-48 flex items-center justify-center transition-all duration-300"
            >
              {/* LAYER 1 (Bottom): Gold Pin Headers & Baseplate */}
              <motion.div
                animate={{
                  z: isAssembled ? 0 : -52,
                  opacity: 1,
                }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                className="absolute inset-0 rounded-2xl border border-amber-500/40 bg-zinc-950/90 shadow-xl p-3 flex flex-col justify-between"
                style={{ transformStyle: "preserve-3d" }}
              >
                <div className="flex justify-between items-center text-[10px] font-mono text-amber-500">
                  <span>J1-HEADERS</span>
                  <span>GND/VCC</span>
                </div>
                {/* Gold header pins representation */}
                <div className="grid grid-cols-6 gap-1.5 px-1 py-2">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div
                      key={i}
                      className="size-2 rounded-xs bg-gradient-to-br from-amber-300 to-amber-600 shadow-xs"
                    />
                  ))}
                </div>
                <div className="text-[9px] font-mono text-muted-foreground/80 text-center">
                  Layer 1 · Base Header
                </div>
              </motion.div>

              {/* LAYER 2: Matte Dark PCB Substrate with Copper Traces */}
              <motion.div
                animate={{
                  z: isAssembled ? 0 : -16,
                  opacity: 1,
                }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                className="absolute inset-0 rounded-2xl border border-emerald-500/50 bg-emerald-950/70 shadow-xl p-3 flex flex-col justify-between backdrop-blur-xs"
                style={{ transformStyle: "preserve-3d" }}
              >
                <div className="flex justify-between items-center text-[10px] font-mono text-emerald-400">
                  <span>PCB-SUBSTRATE</span>
                  <span>4-LAYER</span>
                </div>
                {/* Copper traces lines */}
                <svg className="size-full stroke-emerald-500/60 fill-none" viewBox="0 0 100 60">
                  <path d="M 10 30 L 30 30 L 45 15 L 75 15 L 90 30" strokeWidth="1.5" />
                  <path d="M 20 45 L 40 45 L 55 35 L 80 35" strokeWidth="1.2" strokeDasharray="2 3" />
                  <circle cx="45" cy="15" r="2.5" fill="#10b981" />
                  <circle cx="75" cy="15" r="2.5" fill="#10b981" />
                  <circle cx="90" cy="30" r="2.5" fill="#34d399" />
                </svg>
                <div className="text-[9px] font-mono text-emerald-300/80 text-center">
                  Layer 2 · Copper Traces
                </div>
              </motion.div>

              {/* LAYER 3: High-Power MOSFETs, Inductors & SMD Array */}
              <motion.div
                animate={{
                  z: isAssembled ? 0 : 22,
                  opacity: 1,
                }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                className="absolute inset-0 rounded-2xl border border-purple-500/50 bg-zinc-900/80 shadow-2xl p-3 flex flex-col justify-between backdrop-blur-xs"
                style={{ transformStyle: "preserve-3d" }}
              >
                <div className="flex justify-between items-center text-[10px] font-mono text-purple-400">
                  <span>MOSFET-STAGE</span>
                  <span>40A PEAK</span>
                </div>
                {/* MOSFET packages */}
                <div className="flex items-center justify-around py-1">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="size-6 rounded-md border border-purple-400/40 bg-zinc-800 flex items-center justify-center text-[8px] font-mono text-purple-300 shadow-sm"
                    >
                      FET
                    </div>
                  ))}
                </div>
                <div className="text-[9px] font-mono text-purple-300/80 text-center">
                  Layer 3 · Power Stage
                </div>
              </motion.div>

              {/* LAYER 4 (Top): Anodized Heatsink & Telemetry Shield */}
              <motion.div
                animate={{
                  z: isAssembled ? 0 : 58,
                  opacity: 1,
                }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                className="absolute inset-0 rounded-2xl border-2 border-emerald-400/60 bg-gradient-to-br from-zinc-800 to-zinc-950 shadow-2xl p-3 flex flex-col justify-between"
                style={{ transformStyle: "preserve-3d" }}
              >
                <div className="flex justify-between items-center text-[10px] font-mono text-emerald-400 font-bold">
                  <span>GOROBO-ESC</span>
                  <span className="flex size-2 rounded-full bg-emerald-400 animate-ping" />
                </div>
                {/* Heatsink cooling fins */}
                <div className="flex flex-col gap-1 py-1">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-1.5 w-full rounded-full bg-gradient-to-r from-emerald-500/40 via-teal-400/60 to-emerald-500/40"
                    />
                  ))}
                </div>
                <div className="text-[9px] font-mono text-emerald-300 font-bold text-center">
                  Layer 4 · Heatsink &amp; Telemetry
                </div>
              </motion.div>
            </motion.div>

            {/* Floating Callout Labels (Visible in exploded view) */}
            <AnimatePresence>
              {!isAssembled && (
                <>
                  <motion.div
                    initial={{ opacity: 0, x: -15 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0 }}
                    className="absolute -left-20 top-4 rounded-lg border border-amber-500/40 bg-popover/90 px-2 py-0.5 text-[10px] font-mono font-semibold text-amber-500 shadow-md backdrop-blur-md"
                  >
                    PWM Input
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, x: 15 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0 }}
                    className="absolute -right-22 top-16 rounded-lg border border-purple-500/40 bg-popover/90 px-2 py-0.5 text-[10px] font-mono font-semibold text-purple-400 shadow-md backdrop-blur-md"
                  >
                    4x NMOS Stage (40A)
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="absolute -bottom-6 left-6 rounded-lg border border-emerald-500/40 bg-popover/90 px-2 py-0.5 text-[10px] font-mono font-semibold text-emerald-400 shadow-md backdrop-blur-md"
                  >
                    Telemetry / I2C
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <VideoMotionModal
        isOpen={isVideoModalOpen}
        onClose={() => setIsVideoModalOpen(false)}
        title="Go RoBo 3D Hardware Motion & Electronic Architecture"
        subtitle="CAD Animation · Multi-Layer Electronics"
        posterSrc="/images/esd-packaging-dispatch.jpg"
        motionScene="hardware-architecture"
        tags={["Hardware CAD", "40A MOSFET Stage", "Heavy Copper PCB", "Go RoBo Studio"]}
        description="High-fidelity 3D motion visualization demonstrating stacked robotics architecture, high-efficiency power stages, and rapid engineering dispatch."
      />
    </div>
  )
}

