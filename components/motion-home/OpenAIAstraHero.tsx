"use client";

import React, { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Sparkles,
  ArrowDown,
  BrainCircuit,
  ShieldCheck,
  Zap,
  ArrowRight,
  Eye,
  Radio,
  Cpu,
  Scan,
  Mic,
} from "lucide-react";
import { AstraCinematicPlayer } from "./AstraCinematicPlayer";
import { useVoiceAgent } from "@/components/voice/VoiceAgentContext";

const AstraGalaxyCanvas = dynamic(
  () => import("./AstraGalaxyCanvas").then((m) => m.AstraGalaxyCanvas),
  { ssr: true }
);
const AstraResearchUpdateSection = dynamic(
  () => import("./AstraResearchUpdateSection").then((m) => m.AstraResearchUpdateSection),
  { ssr: true }
);
const RoboticsStackSimulator = dynamic(
  () => import("./RoboticsStackSimulator").then((m) => m.RoboticsStackSimulator),
  { ssr: true }
);

/** `showHeroStage` controls the galaxy banner; the sections below it always render. */
export function OpenAIAstraHero({ showHeroStage = true }: { showHeroStage?: boolean }) {
  const [activeChip, setActiveChip] = useState<string | null>(null);
  const { openVoiceAgent } = useVoiceAgent();

  const scrollToCatalog = () => {
    const el = document.getElementById("catalog-section");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const scrollToPlayer = () => {
    const el = document.getElementById("cinematic-showcase");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className={`relative text-white w-full overflow-hidden select-none ${showHeroStage ? "bg-black" : ""}`}>
      {/* ── Outer Sapphire Edge Glow Vignette (Exact OpenAI GPT-6 Astra Effect) ── */}
      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          boxShadow: showHeroStage ? "inset 0 0 140px 30px rgba(10, 50, 160, 0.45), inset 0 0 40px 10px rgba(6, 182, 212, 0.25)" : undefined,
        }}
        aria-hidden="true"
      />

      {/* ── Hero Stage with 3D Spiral Galaxy Canvas ── */}
      {showHeroStage && <section className="relative min-h-[92vh] flex flex-col justify-between items-center px-4 sm:px-8 pt-8 pb-12 overflow-hidden">
        {/* 3D Rotating Galaxy Canvas Backdrop */}
        <AstraGalaxyCanvas />

        {/* Top Minimalist Header Tag */}
        <div className="relative z-20 flex flex-col items-center text-center pt-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 backdrop-blur-xl shadow-lg transition-all hover:bg-white/15">
            <span className="size-2 rounded-full bg-cyan-400 animate-pulse" />
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-white/90">
              Go Robo Intelligence Architecture &middot; 6,960+ Active SKUs
            </span>
          </div>
        </div>

        {/* ── Centered Huge "Go" / Galaxy / "RoBo" Framing ── */}
        <div className="relative z-20 w-full max-w-6xl my-auto flex items-center justify-between pointer-events-none px-4 sm:px-12">
          {/* Left Hero Word */}
          <div className="flex flex-col items-start select-none">
            <span className="text-5xl sm:text-7xl md:text-8xl lg:text-9xl font-black tracking-tighter text-white drop-shadow-[0_10px_35px_rgba(0,0,0,0.8)]">
              Go
            </span>
            <span className="text-xs sm:text-sm font-mono tracking-widest uppercase text-white/60 pl-1 mt-1">
              Robotics &middot; Hardware &middot; Intelligence
            </span>
          </div>

          {/* Right Hero Word */}
          <div className="flex flex-col items-end select-none">
            <span className="text-5xl sm:text-7xl md:text-8xl lg:text-9xl font-black tracking-tighter text-white drop-shadow-[0_10px_35px_rgba(0,0,0,0.8)]">
              RoBo
            </span>
            <span className="text-xs sm:text-sm font-mono tracking-widest uppercase text-cyan-400 pr-1 mt-1">
              Sourcing Engine &middot; 6,960+ SKUs
            </span>
          </div>
        </div>

        {/* ── Bottom Hero Call-to-Actions ── */}
        <div className="relative z-20 flex flex-col items-center text-center max-w-3xl mt-4">
          <p className="text-sm sm:text-base text-white/80 max-w-xl font-normal leading-relaxed">
            The world&apos;s most intelligent hardware sourcing engine. Natural language intent mapping across 6,960+ active robotics SKUs with instant delivery in minutes.
          </p>

          {/* Action Buttons */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={scrollToCatalog}
              className="group flex items-center gap-2 rounded-full bg-white text-black hover:bg-white/90 px-6 py-3 text-xs sm:text-sm font-bold shadow-xl transition-all active:scale-95 cursor-pointer"
            >
              <span>Explore 6,960+ Components</span>
              <ArrowDown className="size-4 transition-transform group-hover:translate-y-0.5" />
            </button>

            {/* AI Voice Agent Hero Trigger Button */}
            <button
              onClick={() => openVoiceAgent()}
              className="group flex items-center gap-2 rounded-full border border-cyan-400/60 bg-gradient-to-r from-cyan-500/25 via-blue-500/25 to-indigo-500/25 hover:from-cyan-500/40 hover:to-blue-500/40 px-5 py-3 text-xs sm:text-sm font-bold text-cyan-200 backdrop-blur-md transition-all active:scale-95 cursor-pointer shadow-[0_0_20px_rgba(6,182,212,0.35)]"
            >
              <Mic className="size-4 text-cyan-300 animate-pulse" />
              <span>Talk to AI Voice Agent</span>
            </button>

            <button
              onClick={scrollToPlayer}
              className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 px-5 py-3 text-xs sm:text-sm font-bold text-white backdrop-blur-md transition-all active:scale-95 cursor-pointer"
            >
              <Scan className="size-4 text-cyan-400" />
              <span>Live AI Hardware Scanner</span>
            </button>

            <Link
              href="/simulator"
              className="flex items-center gap-2 rounded-full border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/30 px-5 py-3 text-xs sm:text-sm font-bold text-emerald-200 backdrop-blur-md transition-all active:scale-95 cursor-pointer shadow-lg shadow-emerald-500/15"
            >
              <Cpu className="size-4 text-emerald-400" />
              <span>Project Simulator</span>
            </Link>

            <Link
              href="/estimate"
              className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 px-5 py-3 text-xs sm:text-sm font-bold text-white backdrop-blur-md transition-all active:scale-95 cursor-pointer"
            >
              <BrainCircuit className="size-4 text-emerald-400" />
              <span>AI BOM Estimator</span>
            </Link>
          </div>
        </div>
      </section>}

      {/* ── Section 2: OpenAI-Style Widescreen Cinematic Player ── */}
      <section id="cinematic-showcase" className="relative z-20 px-4 sm:px-6 py-12 border-t border-white/10 scroll-mt-6">
        <AstraCinematicPlayer />
      </section>

      {/* ── Section 3: OpenAI Research Updates & Benchmark Matrix ── */}
      <AstraResearchUpdateSection />

      {/* ── Section 4: Interactive Connected Robotics Hardware Stack ── */}
      <section className="relative z-20 px-4 sm:px-6 py-12 border-t border-white/10 bg-black">
        <div className="mx-auto max-w-7xl">
          <RoboticsStackSimulator />
        </div>
      </section>
    </div>
  );
}
