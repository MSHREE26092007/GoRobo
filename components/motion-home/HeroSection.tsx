"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  ArrowDown,
  BrainCircuit,
  ShieldCheck,
  Zap,
  Truck,
  Cpu,
  Eye,
  Activity,
  Layers,
  Search,
} from "lucide-react";
import { RoboticsStackSimulator } from "./RoboticsStackSimulator";
import { AstraCanvasBackground } from "./AstraCanvasBackground";
import { AstraTiltCard } from "./AstraTiltCard";

export function HeroSection() {
  const [activeChip, setActiveChip] = useState<string | null>(null);

  const scrollToCatalog = () => {
    const el = document.getElementById("catalog-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const scrollToSimulator = () => {
    const el = document.getElementById("stack-simulator-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section className="relative overflow-hidden pt-6 pb-14 min-h-[90vh] flex flex-col justify-center">
      {/* Interactive Living Astra Particle Constellation Canvas */}
      <AstraCanvasBackground />

      {/* Cyber Grid Pattern Overlay */}
      <div className="absolute inset-0 cyber-grid-pattern opacity-40 pointer-events-none" />

      {/* Fluid Dynamic Astra Ambient Glowing Orbs */}
      <div className="absolute top-1/4 left-1/3 -translate-x-1/2 -translate-y-1/2 size-[600px] rounded-full bg-emerald-500/15 blur-[140px] pointer-events-none animate-astra-orb-1" />
      <div className="absolute top-1/3 right-1/4 size-[520px] rounded-full bg-cyan-500/15 blur-[130px] pointer-events-none animate-astra-orb-2" />
      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 size-[400px] rounded-full bg-violet-500/10 blur-[120px] pointer-events-none" />

      {/* Floating 3D Hardware Spec Badges (Parallax Depth Layer) */}
      <div className="hidden 2xl:block absolute left-8 top-28 z-10 animate-float-gentle pointer-events-none">
        <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/30 bg-card/70 px-4 py-2.5 backdrop-blur-xl shadow-lg shadow-emerald-500/10">
          <div className="flex size-7 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <Cpu className="size-4" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-foreground">ESP32-WROOM MCU</div>
            <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">240MHz · Dual Core</div>
          </div>
        </div>
      </div>

      <div className="hidden 2xl:block absolute right-10 top-24 z-10 animate-float-gentle pointer-events-none [animation-delay:1.8s]">
        <div className="flex items-center gap-2.5 rounded-2xl border border-cyan-500/30 bg-card/70 px-4 py-2.5 backdrop-blur-xl shadow-lg shadow-cyan-500/10">
          <div className="flex size-7 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400">
            <Eye className="size-4" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-foreground">LiDAR Micro TFMini-S</div>
            <div className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400">12m Range · 100Hz</div>
          </div>
        </div>
      </div>

      <div className="hidden 2xl:block absolute right-16 bottom-48 z-10 animate-float-gentle pointer-events-none [animation-delay:3.2s]">
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/30 bg-card/70 px-4 py-2.5 backdrop-blur-xl shadow-lg shadow-amber-500/10">
          <div className="flex size-7 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
            <Zap className="size-4" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-foreground">BTS7960 43A Driver</div>
            <div className="text-[10px] font-mono text-amber-600 dark:text-amber-400">Dual H-Bridge · 27V</div>
          </div>
        </div>
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 z-10">
        {/* Top Hero Pill Badge */}
        <div className="flex flex-col items-center text-center">
          <div className="animate-in-card inline-flex items-center gap-2.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 backdrop-blur-md shadow-xs transition-all hover:bg-emerald-500/15 cursor-default">
            <span className="flex size-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full size-2 bg-emerald-500" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Go Robo Hardware Intelligence &middot; 6,960+ Active SKUs
            </span>
          </div>

          {/* Main Hero Kinetic Iridescent Headline */}
          <h1 className="animate-in-card mt-6 max-w-4xl text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight text-foreground leading-[1.06]">
            The Intelligent Hardware Sourcing Engine for{" "}
            <span className="astra-text-gradient block sm:inline">
              Next-Gen Robotics
            </span>
          </h1>

          {/* Subtitle */}
          <p className="animate-in-card mt-5 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed">
            Stop digging through cryptic part numbers. Search semantically by engineering intent, calculate complete project bills of materials with AI, and get rapid 30-minute Buzz delivery in Chennai.
          </p>

          {/* Interactive Quick Engineering Prompt Chips (Astra Style) */}
          <div className="animate-in-card mt-6 flex flex-wrap items-center justify-center gap-2 max-w-2xl">
            <span className="text-xs font-semibold text-muted-foreground mr-1">Try Prompt:</span>
            {[
              { label: "Obstacle LiDAR Rover", preset: "rover" },
              { label: "High-Current Dual Motor Driver", preset: "rover" },
              { label: "ESP32 Wi-Fi IoT Brain", preset: "drone" },
              { label: "12V Planetary Gearbox", preset: "combat" },
            ].map((chip) => (
              <button
                key={chip.label}
                onClick={() => {
                  setActiveChip(chip.label);
                  scrollToSimulator();
                }}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  activeChip === chip.label
                    ? "border-emerald-500 bg-emerald-500/20 text-emerald-300 shadow-sm shadow-emerald-500/20"
                    : "border-border/70 bg-card/50 text-muted-foreground hover:border-emerald-500/40 hover:text-foreground hover:bg-card"
                }`}
              >
                <Sparkles className="size-3 text-emerald-400" />
                <span>{chip.label}</span>
              </button>
            ))}
          </div>

          {/* Primary Action Buttons */}
          <div className="animate-in-card mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <button
              onClick={scrollToCatalog}
              className="group flex items-center gap-2.5 rounded-2xl bg-primary px-6 py-3.5 text-sm font-bold text-primary-foreground shadow-lg shadow-emerald-500/20 transition-all hover:opacity-95 hover:shadow-emerald-500/40 hover:scale-[1.02] active:scale-95 cursor-pointer"
            >
              <span>Explore 6,960+ Components</span>
              <ArrowDown className="size-4 transition-transform group-hover:translate-y-0.5" />
            </button>

            <Link
              href="/estimate"
              className="group flex items-center gap-2 rounded-2xl border border-violet-500/30 bg-violet-500/10 px-5 py-3.5 text-sm font-bold text-violet-700 dark:text-violet-300 shadow-sm backdrop-blur-sm transition-all hover:bg-violet-500/20 hover:border-violet-500/50 hover:scale-[1.02] active:scale-95"
            >
              <BrainCircuit className="size-4 text-violet-500 transition-transform group-hover:rotate-12" />
              <span>AI BOM Estimator</span>
            </Link>

            <Link
              href="/about"
              className="flex items-center gap-2 rounded-2xl border border-border bg-card/80 px-5 py-3.5 text-sm font-semibold text-foreground shadow-xs hover:bg-secondary hover:scale-[1.02] active:scale-95 transition-all"
            >
              <ShieldCheck className="size-4 text-emerald-500" />
              <span>100% Genuine OEM</span>
            </Link>
          </div>

          {/* 3D Astra Tilt Key Metrics Cards */}
          <div className="animate-in-card mt-12 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5 w-full max-w-4xl pt-6 border-t border-border/80">
            <AstraTiltCard glowColor="emerald" className="rounded-2xl border border-border/60 bg-card/60 backdrop-blur-md p-4">
              <div className="flex flex-col items-center">
                <span className="font-mono text-2xl sm:text-3xl font-black text-foreground">
                  6,960+
                </span>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mt-1 text-center">
                  Verified Parts
                </span>
              </div>
            </AstraTiltCard>

            <AstraTiltCard glowColor="cyan" className="rounded-2xl border border-border/60 bg-card/60 backdrop-blur-md p-4">
              <div className="flex flex-col items-center">
                <span className="font-mono text-2xl sm:text-3xl font-black text-emerald-500">
                  127+
                </span>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mt-1 text-center">
                  Robotics Categories
                </span>
              </div>
            </AstraTiltCard>

            <AstraTiltCard glowColor="sky" className="rounded-2xl border border-border/60 bg-card/60 backdrop-blur-md p-4">
              <div className="flex flex-col items-center">
                <span className="font-mono text-2xl sm:text-3xl font-black text-cyan-500">
                  30 Mins
                </span>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mt-1 text-center">
                  Chennai Buzz Dispatch
                </span>
              </div>
            </AstraTiltCard>

            <AstraTiltCard glowColor="violet" className="rounded-2xl border border-border/60 bg-card/60 backdrop-blur-md p-4">
              <div className="flex flex-col items-center">
                <span className="font-mono text-2xl sm:text-3xl font-black text-violet-500">
                  ₹0 Cost
                </span>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mt-1 text-center">
                  Instant AI Quotes
                </span>
              </div>
            </AstraTiltCard>
          </div>
        </div>

        {/* Interactive Robotics Hardware Stack Simulator */}
        <div id="stack-simulator-section" className="mt-14 scroll-mt-8">
          <RoboticsStackSimulator />
        </div>
      </div>
    </section>
  );
}
