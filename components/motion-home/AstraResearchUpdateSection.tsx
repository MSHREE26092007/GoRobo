"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Cpu,
  BrainCircuit,
  Truck,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { useCatalog } from "@/components/catalog-context";

export function AstraResearchUpdateSection() {
  const { setActiveCategory } = useCatalog();

  const scrollToCatalog = () => {
    const el = document.getElementById("catalog-section");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section className="relative overflow-hidden py-16 sm:py-24 bg-black text-white">
      <div className="relative mx-auto max-w-4xl px-4 sm:px-6">
        {/* OpenAI-Style Italic Updates List */}
        <div className="space-y-6 text-sm sm:text-base text-white/90">
          <div className="border-t border-white/15 pt-6">
            <p className="italic">
              <strong className="font-semibold not-italic">Update on October 25, 2026:</strong>{" "}
              Live hardware sourcing engine now synchronizing 6,960+ active SKUs across Chennai with automated instant minutes delivery.{" "}
              <button
                onClick={scrollToCatalog}
                className="underline underline-offset-4 hover:text-cyan-400 cursor-pointer"
              >
                Explore catalog.
              </button>
            </p>
          </div>

          <div className="border-t border-white/15 pt-6">
            <p className="italic">
              <strong className="font-semibold not-italic">Update on September 28, 2026:</strong>{" "}
              We are expanding the GoRoBo hardware intelligence model with Autonomous AI BOM Synthesis and multi-voltage bus validation.{" "}
              <Link
                href="/estimate"
                className="underline underline-offset-4 hover:text-cyan-400 cursor-pointer"
              >
                Launch AI Estimator.
              </Link>
            </p>
          </div>

          <div className="border-t border-white/15 pt-6 pb-2">
            <p className="text-xl sm:text-2xl font-semibold leading-relaxed text-white">
              We&apos;re introducing Go Robo, the world&apos;s most intelligent robotics hardware sourcing engine.
            </p>
          </div>
        </div>

        {/* Narrative Statement */}
        <div className="mt-8 space-y-6 text-base sm:text-lg text-white/80 leading-relaxed font-normal">
          <p>
            Go Robo brings together deep robotics engineering heuristics, real-time inventory telemetry, and frontier semantic intelligence. Go Robo solves the biggest bottleneck in hardware innovation: navigating millions of cryptic part numbers, checking electrical pinouts, and waiting weeks for critical prototyping components.
          </p>

          <p>
            Engineers no longer need to manually decode datasheets or decipher manufacturer codes like <code>BTS7960</code>, <code>TFMini-S</code>, or <code>ESP32-S3</code>. Simply describe your robot&apos;s physical constraints and goals — Go Robo calculates electrical compatibility, matches verified in-stock components, and routes orders for immediate 30-minute dispatch.
          </p>
        </div>

        {/* Frontier Benchmark Matrix (OpenAI Style) */}
        <div className="mt-14 rounded-3xl border border-white/15 bg-white/[0.03] p-6 sm:p-8 backdrop-blur-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-4 mb-6">
            <div>
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
                Frontier Capabilities
              </span>
              <h3 className="text-lg sm:text-xl font-bold text-white mt-1">
                Go Robo vs. Conventional Component Sourcing
              </h3>
            </div>
            <span className="text-xs font-mono text-white/60">
              Evaluated on 6,960+ Hardware SKUs
            </span>
          </div>

          <div className="space-y-5 text-sm font-mono">
            {/* Metric 1 */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-white/90">Semantic Intent Mapping Accuracy</span>
                <span className="text-emerald-400 font-bold">99.4% (Go Robo)</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex">
                <div style={{ width: "99.4%" }} className="h-full bg-emerald-400" />
              </div>
              <div className="flex justify-between text-[11px] text-white/40 mt-1">
                <span>Traditional Keyword Search: 34.2%</span>
                <span>+65.2% Gain</span>
              </div>
            </div>

            {/* Metric 2 */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-white/90">AI Bill of Materials Synthesis Speed</span>
                <span className="text-cyan-400 font-bold">1.8 Seconds (Go Robo)</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex">
                <div style={{ width: "94%" }} className="h-full bg-cyan-400" />
              </div>
              <div className="flex justify-between text-[11px] text-white/40 mt-1">
                <span>Manual Engineering BOM Draft: 4.5 Hours</span>
                <span>Instantaneous</span>
              </div>
            </div>

            {/* Metric 3 */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-white/90">Automated Bus & Voltage Safety Checks</span>
                <span className="text-violet-400 font-bold">127 Rules Validated (Go Robo)</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex">
                <div style={{ width: "98%" }} className="h-full bg-violet-400" />
              </div>
              <div className="flex justify-between text-[11px] text-white/40 mt-1">
                <span>Standard E-commerce: 0 Validations</span>
                <span>Full Hardware Safety</span>
              </div>
            </div>

            {/* Metric 4 */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-white/90">Chennai Prototyping Dispatch Time</span>
                <span className="text-amber-400 font-bold">&lt; 30 Minutes Buzz</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex">
                <div style={{ width: "92%" }} className="h-full bg-amber-400" />
              </div>
              <div className="flex justify-between text-[11px] text-white/40 mt-1">
                <span>Standard Courier Shipping: 3 - 5 Days</span>
                <span>30-Min Prototyping</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
