"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Zap,
  Cpu,
  Truck,
  MessageCircle,
  BrainCircuit,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Bot,
  Search,
  Layers,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import { useCatalog } from "@/components/catalog-context";
import { WHATSAPP_CHANNEL_URL, buildGeneralInquiryUrl } from "@/lib/contact";
import { AstraTiltCard } from "./AstraTiltCard";

interface DemoQuery {
  id: string;
  label: string;
  query: string;
  matchedCategory: string;
  matchedProduct: string;
  specs: string;
  confidence: string;
  bus: string;
}

const DEMO_QUERIES: DemoQuery[] = [
  {
    id: "lidar",
    label: "Laser Distance Ranging",
    query: "obstacle detection laser 10m",
    matchedCategory: "Sensors & Modules",
    matchedProduct: "Benewake TFMini-S Micro LiDAR (12m Range)",
    specs: "0.1m - 12m Range · 100Hz · IP65 Water Resistant",
    confidence: "99.8% Match",
    bus: "UART / I2C",
  },
  {
    id: "motor",
    label: "Heavy Duty Motor Control",
    query: "high current dual motor driver 40A",
    matchedCategory: "Motor Driver & Shield",
    matchedProduct: "BTS7960 43A High Power H-Bridge Driver Module",
    specs: "6V-27V Bus · 43A Continuous · Thermal Cutoff",
    confidence: "99.4% Match",
    bus: "High-Freq PWM",
  },
  {
    id: "esp",
    label: "Wireless IoT Brain",
    query: "microcontroller wifi bluetooth dual core",
    matchedCategory: "ESP Boards & Shields",
    matchedProduct: "ESP32-WROOM-32D Development Board",
    specs: "240MHz Dual Core · 4MB Flash · 36 GPIOs",
    confidence: "99.9% Match",
    bus: "Wi-Fi & BLE 4.2",
  },
  {
    id: "esc",
    label: "Quadcopter Brushless Drive",
    query: "drone brushless speed controller 4-in-1",
    matchedCategory: "Quadcopter & Drones",
    matchedProduct: "BLHeli_S 35A 4-in-1 DShot600 ESC",
    specs: "2S-6S LiPo Input · 35A Continuous · DShot600",
    confidence: "98.7% Match",
    bus: "Digital DShot",
  },
];

const CHENNAI_HUBS = [
  { name: "Guindy Industrial Estate", time: "30 mins", status: "Active Dispatch" },
  { name: "OMR IT Corridor & Sholinganallur", time: "30 mins", status: "Active Dispatch" },
  { name: "Velachery & Taramani (IITM)", time: "30 mins", status: "Lightning Zone" },
  { name: "Anna Nagar & Ambattur", time: "30 mins", status: "Active Dispatch" },
  { name: "Tambaram & Chromepet", time: "30 mins", status: "Active Dispatch" },
];

export function MarketingStrategySection() {
  const { setActiveCategory } = useCatalog();
  const [activeTab, setActiveTab] = useState<"ai-search" | "bom" | "delivery" | "concierge">("ai-search");
  const [selectedQuery, setSelectedQuery] = useState<DemoQuery>(DEMO_QUERIES[0]);
  const [selectedHubIndex, setSelectedHubIndex] = useState(0);

  const scrollToCatalog = (cat?: string) => {
    if (cat) {
      setActiveCategory(cat);
    }
    const el = document.getElementById("catalog-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section className="relative overflow-hidden py-14 sm:py-20 border-t border-border/80">
      {/* Dynamic background ambient glow */}
      <div className="absolute top-1/2 left-0 -translate-y-1/2 size-96 rounded-full bg-emerald-500/10 blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-0 size-96 rounded-full bg-cyan-500/10 blur-[140px] pointer-events-none" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-4 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 mb-4">
            <TrendingUp className="size-3.5" />
            Strategic Hardware Sourcing Advantage
          </div>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-foreground leading-tight">
            Built for High-Velocity Robotics:{" "}
            <span className="bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-500 bg-clip-text text-transparent">
              Zero Guesswork, Zero Delay
            </span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-muted-foreground leading-relaxed">
            From semantic AI component matching to instant delivery in minutes across Chennai, see how our infrastructure accelerates robotics teams from prototype to production.
          </p>
        </div>

        {/* 4 Pillars Interactive Tab Switcher */}
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 mb-10">
          {[
            {
              id: "ai-search",
              icon: <BrainCircuit className="size-4" />,
              title: "Semantic AI Search",
              badge: "Patent-Free Intent NLP",
            },
            {
              id: "bom",
              icon: <Layers className="size-4" />,
              title: "Autonomous BOM Estimator",
              badge: "Instant Cost Model",
            },
            {
              id: "delivery",
              icon: <Zap className="size-4 text-amber-500 fill-amber-500" />,
              title: "Delivered in Minutes",
              badge: "⚡ Chennai Hyperlocal",
            },
            {
              id: "concierge",
              icon: <Bot className="size-4" />,
              title: "24/7 AI Engineering Desk",
              badge: "Voice & WhatsApp",
            },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold transition-all cursor-pointer border ${
                  isActive
                    ? "bg-primary text-primary-foreground border-primary shadow-lg shadow-emerald-500/20 scale-[1.02]"
                    : "bg-card/70 text-muted-foreground border-border/80 hover:bg-secondary hover:text-foreground"
                }`}
              >
                {tab.icon}
                <span>{tab.title}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Semantic AI Search Demo */}
        {activeTab === "ai-search" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-3xl border border-border/90 bg-card/90 p-6 sm:p-10 backdrop-blur-xl shadow-2xl">
            <div className="lg:col-span-5 flex flex-col justify-between h-full">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-cyan-500/10 border border-cyan-500/30 px-3 py-1 text-xs font-bold text-cyan-600 dark:text-cyan-400 mb-3">
                  <Sparkles className="size-3.5" />
                  Pillar 01 &middot; Natural Language Intent Parser
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-foreground">
                  Engineers Search by Need, Not Obscure Part Numbers
                </h3>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                  Forget typing exact chip codes like <code>BTS7960B</code> or <code>TFMini-S</code>. Type what your robot actually needs to do — our semantic pipeline maps functional physics to verified catalog SKUs in 14ms.
                </p>

                <div className="mt-6 space-y-2.5">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Cross-references 127+ robotics parameters automatically</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Detects electrical voltage & bus compatibility flags</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Suggests pin-compatible drop-in alternatives</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-border/80">
                <button
                  onClick={() => scrollToCatalog()}
                  className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <span>Test search on 6,960+ active SKUs below</span>
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Interactive Neural Intent Demo Box */}
            <div className="lg:col-span-7 flex flex-col rounded-2xl border border-cyan-500/30 bg-background/90 p-5 sm:p-7 shadow-xl">
              <div className="flex items-center justify-between border-b border-border/80 pb-3 mb-4">
                <span className="text-xs font-mono font-bold text-cyan-500 uppercase tracking-wider flex items-center gap-2">
                  <span className="size-2 rounded-full bg-cyan-400 animate-ping" />
                  Live Semantic Neural Simulation
                </span>
                <span className="text-[11px] font-mono text-muted-foreground">
                  Latency: 14ms
                </span>
              </div>

              {/* Sample prompts */}
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
                Click a sample engineering query:
              </span>
              <div className="grid grid-cols-2 gap-2 mb-4">
                {DEMO_QUERIES.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSelectedQuery(item)}
                    className={`text-left rounded-xl border p-2.5 text-xs font-medium transition-all cursor-pointer ${
                      selectedQuery.id === item.id
                        ? "border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-bold"
                        : "border-border/80 bg-secondary/30 text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    &ldquo;{item.query}&rdquo;
                  </button>
                ))}
              </div>

              {/* Simulated Search Bar */}
              <div className="rounded-xl border border-border bg-card p-3 flex items-center gap-3 shadow-inner">
                <Search className="size-4 text-cyan-500 shrink-0" />
                <span className="text-xs font-mono text-foreground font-semibold">
                  {selectedQuery.query}
                </span>
                <span className="ml-auto rounded-full bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 px-2 py-0.5 text-[10px] font-bold">
                  {selectedQuery.confidence}
                </span>
              </div>

              {/* Matched Result Card with AstraTiltCard */}
              <AstraTiltCard
                glowColor="emerald"
                className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
                      Top Match
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Category: <strong>{selectedQuery.matchedCategory}</strong>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Bus: <strong>{selectedQuery.bus}</strong>
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-foreground mt-1">
                    {selectedQuery.matchedProduct}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {selectedQuery.specs}
                  </p>
                </div>

                <button
                  onClick={() => scrollToCatalog(selectedQuery.matchedCategory)}
                  className="shrink-0 flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 active:scale-95 cursor-pointer transition-transform"
                >
                  <span>Filter Catalog</span>
                  <ChevronRight className="size-3.5" />
                </button>
              </AstraTiltCard>
            </div>
          </div>
        )}

        {/* Tab 2: Autonomous BOM Estimator */}
        {activeTab === "bom" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-3xl border border-border/90 bg-card/90 p-6 sm:p-10 backdrop-blur-xl shadow-2xl">
            <div className="lg:col-span-5 flex flex-col justify-between h-full">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-violet-500/10 border border-violet-500/30 px-3 py-1 text-xs font-bold text-violet-600 dark:text-violet-400 mb-3">
                  <BrainCircuit className="size-3.5" />
                  Pillar 02 &middot; AI Bill of Materials Cost Engine
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-foreground">
                  Paste Your Robot Spec. Get a Budget Breakdown in 3 Seconds.
                </h3>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                  Whether building a university combat bot, an autonomous warehouse agv, or an IoT agricultural monitor, our AI tool builds a complete BOM with exact parts, pricing, and backup alternatives.
                </p>

                <div className="mt-6 space-y-2.5">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-violet-500" />
                    <span>Instant export to CSV, PDF or 1-Click WhatsApp Order</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-violet-500" />
                    <span>Sub-system compatibility matrix verification</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-violet-500" />
                    <span>Bulk team discounts for colleges and startup incubators</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-border/80">
                <Link
                  href="/estimate"
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-violet-700 active:scale-95 transition-all"
                >
                  <Sparkles className="size-3.5" />
                  <span>Open Full AI BOM Estimator Tool</span>
                </Link>
              </div>
            </div>

            {/* Interactive BOM Sample Preview */}
            <div className="lg:col-span-7 flex flex-col rounded-2xl border border-violet-500/30 bg-background/90 p-5 sm:p-7 shadow-xl">
              <div className="flex items-center justify-between border-b border-border/80 pb-3 mb-4">
                <span className="text-xs font-mono font-bold text-violet-500 uppercase tracking-wider flex items-center gap-2">
                  <span className="size-2 rounded-full bg-violet-400 animate-pulse" />
                  AI Generated BOM Example: Autonomous Rover
                </span>
                <span className="text-xs font-extrabold text-foreground">
                  Total: ₹4,120
                </span>
              </div>

              <div className="space-y-2">
                {[
                  { name: "ESP32 Dual-Core WiFi/BLE Board", cat: "Brain / Controller", qty: 1, cost: "₹380" },
                  { name: "Benewake TFMini-S LiDAR Sensor", cat: "Perception & Ranging", qty: 1, cost: "₹2,490" },
                  { name: "BTS7960 43A High Power H-Bridge", cat: "Motor Driver", qty: 1, cost: "₹480" },
                  { name: "12V 300RPM Metal Geared DC Motors", cat: "Actuator", qty: 2, cost: "₹650" },
                  { name: "LM2596 Dual Output Buck Converter", cat: "Power Rail", qty: 1, cost: "₹120" },
                ].map((row, idx) => (
                  <div key={idx} className="flex items-center justify-between rounded-xl border border-border/60 bg-secondary/20 p-2.5 text-xs">
                    <div>
                      <span className="font-bold text-foreground">{row.name}</span>
                      <span className="text-[11px] text-muted-foreground ml-2">({row.cat})</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-muted-foreground">Qty: {row.qty}</span>
                      <span className="font-mono font-extrabold text-emerald-500">{row.cost}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between p-3 rounded-xl bg-violet-500/10 border border-violet-500/20">
                <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                  Ready to quote your custom project?
                </span>
                <Link
                  href="/estimate"
                  className="text-xs font-bold text-violet-600 dark:text-violet-400 hover:underline flex items-center gap-1"
                >
                  <span>Launch Estimator</span>
                  <ArrowRight className="size-3" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Chennai 30-Min Delivery */}
        {activeTab === "delivery" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-3xl border border-border/90 bg-card/90 p-6 sm:p-10 backdrop-blur-xl shadow-2xl">
            <div className="lg:col-span-5 flex flex-col justify-between h-full">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 border border-amber-500/30 px-3 py-1 text-xs font-bold text-amber-600 dark:text-amber-400 mb-3">
                  <Zap className="size-3.5 fill-amber-500 text-amber-500" />
                  Pillar 03 &middot; Delivered in 30 Mins
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-foreground">
                  Components Delivered in 30 Mins. Never Stall a Prototype.
                </h3>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                  Traditional electronics suppliers take days to ship from outer states. Go RoBo stocks 6,960+ live components right here in Chennai. Order mid-solder or at midnight and get parts delivered to your lab in 30 minutes via instant express dispatch.
                </p>

                <div className="mt-6 space-y-2.5">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-amber-500" />
                    <span>Average Chennai dispatch: <strong>30 minutes</strong></span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-amber-500" />
                    <span>Zero minimum order requirement for Buzz delivery</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-amber-500" />
                    <span>Live GPS courier tracking and radar feed</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-border/80">
                <span className="text-xs text-muted-foreground">
                  All-India express shipping also available via Bluedart & DTDC.
                </span>
              </div>
            </div>

            {/* Interactive Hub Dispatch Matrix */}
            <div className="lg:col-span-7 flex flex-col rounded-2xl border border-amber-500/30 bg-background/90 p-5 sm:p-7 shadow-xl">
              <div className="flex items-center justify-between border-b border-border/80 pb-3 mb-4">
                <span className="text-xs font-mono font-bold text-amber-500 uppercase tracking-wider flex items-center gap-2">
                  <span className="size-2 rounded-full bg-amber-400 animate-ping" />
                  Live Chennai Hub Dispatch Latency
                </span>
                <span className="text-xs font-bold text-emerald-500">
                  98.4% On-Time Record
                </span>
              </div>

              <div className="space-y-2.5">
                {CHENNAI_HUBS.map((hub, idx) => (
                  <div
                    key={idx}
                    onClick={() => setSelectedHubIndex(idx)}
                    className={`flex items-center justify-between rounded-xl border p-3 transition-all cursor-pointer ${
                      selectedHubIndex === idx
                        ? "border-amber-500 bg-amber-500/10"
                        : "border-border/60 bg-secondary/20 hover:bg-secondary/40"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <MapPin className="size-4 text-amber-500 shrink-0" />
                      <div>
                        <span className="text-xs font-bold text-foreground">
                          {hub.name}
                        </span>
                        <span className="block text-[10px] text-muted-foreground">
                          Status: {hub.status}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Clock className="size-3.5 text-muted-foreground" />
                      <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                        ~{hub.time}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-muted-foreground">
                🚀 Need immediate emergency dispatch for an ongoing competition? Contact our WhatsApp priority desk!
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: AI Voice & WhatsApp Engineering Desk */}
        {activeTab === "concierge" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-3xl border border-border/90 bg-card/90 p-6 sm:p-10 backdrop-blur-xl shadow-2xl">
            <div className="lg:col-span-5 flex flex-col justify-between h-full">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 mb-3">
                  <MessageCircle className="size-3.5" />
                  Pillar 04 &middot; WhatsApp & Voice Concierge
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-foreground">
                  Order via WhatsApp Audio, Text, or PDF BOM.
                </h3>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                  Send a photo of your schematic, a voice note listing parts, or an Excel BOM. Our multi-modal assistant parses parts, checks inventory, and sends a payment link instantly.
                </p>

                <div className="mt-6 space-y-2.5">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Instant datasheet & pinout reference queries</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Bulk GST invoices automatically generated</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Direct engineering consultation for component selection</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-border/80">
                <a
                  href={WHATSAPP_CHANNEL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-700 active:scale-95 transition-all"
                >
                  <MessageCircle className="size-3.5" />
                  <span>Connect on WhatsApp Channel</span>
                </a>
              </div>
            </div>

            {/* Interactive Chat Conversation Mock */}
            <div className="lg:col-span-7 flex flex-col rounded-2xl border border-emerald-500/30 bg-background/90 p-5 sm:p-7 shadow-xl">
              <div className="flex items-center justify-between border-b border-border/80 pb-3 mb-4">
                <span className="text-xs font-mono font-bold text-emerald-500 uppercase tracking-wider flex items-center gap-2">
                  <span className="size-2 rounded-full bg-emerald-400 animate-ping" />
                  Go RoBo Concierge Agent
                </span>
                <span className="text-[11px] font-bold text-emerald-500">
                  Online 24/7
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-start gap-2.5 max-w-[85%]">
                  <div className="size-7 rounded-full bg-secondary flex items-center justify-center text-xs font-bold shrink-0">
                    You
                  </div>
                  <div className="rounded-2xl rounded-tl-none bg-secondary/50 border border-border/60 p-3 text-xs text-foreground">
                    &ldquo;Hey, do you have a 30A ESC that supports DShot600 in stock in Chennai? Need it by 4 PM today.&rdquo;
                  </div>
                </div>

                <div className="flex items-start gap-2.5 max-w-[85%] ml-auto flex-row-reverse">
                  <div className="size-7 rounded-full bg-emerald-500/20 text-emerald-500 border border-emerald-500/40 flex items-center justify-center text-xs font-bold shrink-0">
                    <Bot className="size-4" />
                  </div>
                  <div className="rounded-2xl rounded-tr-none bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-foreground">
                    &ldquo;Yes! We have the <strong>35A 2-6S BLHeli_S 4-in-1 ESC</strong> in stock (₹2,889). It supports DShot600 natively. Chennai Buzz delivery will reach your lab in ~35 mins via instant express dispatch. Would you like me to prepare the invoice?&rdquo;
                  </div>
                </div>

                <div className="flex items-start gap-2.5 max-w-[85%]">
                  <div className="size-7 rounded-full bg-secondary flex items-center justify-center text-xs font-bold shrink-0">
                    You
                  </div>
                  <div className="rounded-2xl rounded-tl-none bg-secondary/50 border border-border/60 p-3 text-xs text-foreground">
                    &ldquo;Yes please! Add a pair of XT60 connectors too.&rdquo;
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                <span>⚡ Experience real-time order execution</span>
                <button
                  onClick={() => scrollToCatalog("Quadcopter & Drones")}
                  className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Browse Drone &amp; ESCs &rarr;
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
