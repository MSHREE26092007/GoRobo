"use client";

import React, { useMemo, useState } from "react";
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
  MapPin,
  Bot,
  Search,
  Layers,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import { useCatalog } from "@/components/catalog-context";
import { useDeliveryLocation } from "@/components/location/DeliveryLocationContext";
import { WHATSAPP_CHANNEL_URL } from "@/lib/contact";
import { POPULAR_CHENNAI_AREAS } from "@/lib/geolocation";
import { formatINR } from "@/lib/products";
import { rankProductsSemantically } from "@/lib/semantic-search";
import { catalogueSize, deliveryTimeText } from "@/lib/store-facts";
import { AstraTiltCard } from "./AstraTiltCard";

/** Sample searches, run through the shop's own search on the loaded catalogue. */
const SAMPLE_SEARCHES = [
  "laser distance sensor",
  "dual motor driver module",
  "ESP32 wifi bluetooth board",
  "4 in 1 drone esc",
];

/** What a rover needs, without prices: the estimator works those out. */
const EXAMPLE_ROVER_PARTS = [
  { name: "Wi-Fi and Bluetooth controller board", role: "Brain", qty: 1 },
  { name: "Distance sensor", role: "Sees obstacles", qty: 1 },
  { name: "Dual motor driver", role: "Drives the motors", qty: 1 },
  { name: "Geared DC motors", role: "Turn the wheels", qty: 2 },
  { name: "Buck converter", role: "Steady 5V supply", qty: 1 },
];

export function MarketingStrategySection() {
  const { setActiveCategory, items, source, submitSearch } = useCatalog();
  const { address, selectAreaPreset, isLocationChosen } = useDeliveryLocation();
  const [activeTab, setActiveTab] = useState<"ai-search" | "bom" | "delivery" | "concierge">("ai-search");
  const [sampleSearch, setSampleSearch] = useState(SAMPLE_SEARCHES[0]);

  const catalogueReady = catalogueSize(items, source) !== null;
  const topMatch = useMemo(
    () =>
      catalogueReady && activeTab === "ai-search"
        ? rankProductsSemantically(items, sampleSearch, { inStockOnly: true, limit: 1 })[0]?.item ?? null
        : null,
    [catalogueReady, activeTab, items, sampleSearch]
  );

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
            Why build with Go RoBo
          </div>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-foreground leading-tight">
            Everything for your robot,{" "}
            <span className="bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-500 bg-clip-text text-transparent">
              in one place
            </span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-muted-foreground leading-relaxed">
            Search by what your robot has to do, get a parts list for the whole build, and have it delivered in Chennai or anywhere in India.
          </p>
        </div>

        {/* 4 Pillars Interactive Tab Switcher */}
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 mb-10">
          {[
            {
              id: "ai-search",
              icon: <BrainCircuit className="size-4" />,
              title: "Semantic AI Search",
              badge: "Search by need",
            },
            {
              id: "bom",
              icon: <Layers className="size-4" />,
              title: "Parts List Estimator",
              badge: "Parts and cost",
            },
            {
              id: "delivery",
              icon: <Zap className="size-4 text-amber-500 fill-amber-500" />,
              title: "Buzz Delivery",
              badge: "Chennai",
            },
            {
              id: "concierge",
              icon: <Bot className="size-4" />,
              title: "AI Engineering Desk",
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
                  01 &middot; Search in plain words
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-foreground">
                  Search by What It Does, Not by Part Number
                </h3>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                  You don&apos;t need the exact chip code. Type what your robot has to do, and the search finds the parts in our catalogue that fit.
                </p>

                <div className="mt-6 space-y-2.5">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Understands uses, not only part names</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Searches the name, category and description of every part</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Shows why each part matched</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-border/80">
                <button
                  onClick={() => scrollToCatalog()}
                  className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <span>Search the full catalogue below</span>
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Interactive Neural Intent Demo Box */}
            <div className="lg:col-span-7 flex flex-col rounded-2xl border border-cyan-500/30 bg-background/90 p-5 sm:p-7 shadow-xl">
              <div className="flex items-center justify-between border-b border-border/80 pb-3 mb-4">
                <span className="text-xs font-mono font-bold text-cyan-500 uppercase tracking-wider flex items-center gap-2">
                  <span className="size-2 rounded-full bg-cyan-400" />
                  Try the search
                </span>
              </div>

              {/* Sample prompts */}
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
                Pick a sample search:
              </span>
              <div className="grid grid-cols-2 gap-2 mb-4">
                {SAMPLE_SEARCHES.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    aria-pressed={sampleSearch === sample}
                    onClick={() => setSampleSearch(sample)}
                    className={`text-left rounded-xl border p-2.5 text-xs font-medium transition-all cursor-pointer ${
                      sampleSearch === sample
                        ? "border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-bold"
                        : "border-border/80 bg-secondary/30 text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    &ldquo;{sample}&rdquo;
                  </button>
                ))}
              </div>

              {/* Simulated Search Bar */}
              <div className="rounded-xl border border-border bg-card p-3 flex items-center gap-3 shadow-inner">
                <Search className="size-4 text-cyan-500 shrink-0" />
                <span className="text-xs font-mono text-foreground font-semibold">
                  {sampleSearch}
                </span>
              </div>

              {/* Matched Result Card with AstraTiltCard */}
              <AstraTiltCard
                glowColor="emerald"
                className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="shrink-0 whitespace-nowrap rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
                      {topMatch ? "Best match" : "Catalogue"}
                    </span>
                    {topMatch && (
                      <span className="text-xs text-muted-foreground">
                        Category: <strong>{topMatch.category}</strong>
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-foreground mt-1">
                    {topMatch ? topMatch.name : source === "loading" ? "Loading the catalogue…" : "Search the catalogue below"}
                  </h4>
                  {topMatch && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatINR(topMatch.price)} &middot; In stock
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    submitSearch(sampleSearch);
                    scrollToCatalog();
                  }}
                  className="shrink-0 flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 active:scale-95 cursor-pointer transition-transform"
                >
                  <span>See all results</span>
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
                  02 &middot; Parts list and cost
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-foreground">
                  Describe Your Robot. Get a Parts List and an Estimated Cost.
                </h3>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                  From a college robot to a farm monitor, the estimator drafts a parts list for your idea with an estimated cost.
                </p>

                <div className="mt-6 space-y-2.5">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-violet-500" />
                    <span>Send the list to us on WhatsApp</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-violet-500" />
                    <span>Covers the brain, sensors, motors and power</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-violet-500" />
                    <span>Ask us for a team or college quote</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-border/80">
                <Link
                  href="/estimate"
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-violet-700 active:scale-95 transition-all"
                >
                  <Sparkles className="size-3.5" />
                  <span>Open the Estimator</span>
                </Link>
              </div>
            </div>

            {/* Interactive BOM Sample Preview */}
            <div className="lg:col-span-7 flex flex-col rounded-2xl border border-violet-500/30 bg-background/90 p-5 sm:p-7 shadow-xl">
              <div className="flex items-center justify-between border-b border-border/80 pb-3 mb-4">
                <span className="text-xs font-mono font-bold text-violet-500 uppercase tracking-wider flex items-center gap-2">
                  <span className="size-2 rounded-full bg-violet-400" />
                  Example: parts for a small rover
                </span>
              </div>

              <div className="space-y-2">
                {EXAMPLE_ROVER_PARTS.map((row, idx) => (
                  <div key={idx} className="flex items-center justify-between rounded-xl border border-border/60 bg-secondary/20 p-2.5 text-xs">
                    <div>
                      <span className="font-bold text-foreground">{row.name}</span>
                      <span className="text-[11px] text-muted-foreground ml-2">({row.role})</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-4">
                      <span className="shrink-0 whitespace-nowrap text-muted-foreground">Qty: {row.qty}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between p-3 rounded-xl bg-violet-500/10 border border-violet-500/20">
                <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                  The estimator adds an estimated cost.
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

        {/* Tab 3: Buzz Delivery in Chennai */}
        {activeTab === "delivery" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-3xl border border-border/90 bg-card/90 p-6 sm:p-10 backdrop-blur-xl shadow-2xl">
            <div className="lg:col-span-5 flex flex-col justify-between h-full">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 border border-amber-500/30 px-3 py-1 text-xs font-bold text-amber-600 dark:text-amber-400 mb-3">
                  <Zap className="size-3.5 fill-amber-500 text-amber-500" />
                  03 &middot; Buzz Delivery
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-foreground">
                  Express Delivery Inside Chennai
                </h3>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                  Short of a part in the middle of a build? Choose Buzz Delivery at checkout and a two-wheeler rider brings your order to your Chennai address.
                </p>

                <div className="mt-6 space-y-2.5">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-amber-500" />
                    <span>{deliveryTimeText("buzz")}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-amber-500" />
                    <span>Pick Buzz or Normal Delivery at checkout</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-amber-500" />
                    <span>Follow your order status on the tracking page</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-border/80">
                <span className="text-xs text-muted-foreground">
                  Outside Chennai, we send orders by courier across India.
                </span>
              </div>
            </div>

            {/* Interactive Hub Dispatch Matrix */}
            <div className="lg:col-span-7 flex flex-col rounded-2xl border border-amber-500/30 bg-background/90 p-5 sm:p-7 shadow-xl">
              <div className="flex items-center justify-between border-b border-border/80 pb-3 mb-4">
                <span className="text-xs font-mono font-bold text-amber-500 uppercase tracking-wider flex items-center gap-2">
                  <span className="size-2 rounded-full bg-amber-400" />
                  Set your Chennai area
                </span>
              </div>

              <div className="space-y-2.5">
                {POPULAR_CHENNAI_AREAS.map((area) => {
                  const isSelected = isLocationChosen && address.pincode === area.pincode;
                  return (
                    <button
                      key={area.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => selectAreaPreset(area.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        isSelected
                          ? "border-amber-500 bg-amber-500/10"
                          : "border-border/60 bg-secondary/20 hover:bg-secondary/40"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <MapPin className="size-4 text-amber-500 shrink-0" />
                        <span>
                          <span className="text-xs font-bold text-foreground">{area.name}</span>
                          <span className="block text-[10px] text-muted-foreground">{area.landmark}</span>
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                        {isSelected ? "Selected" : area.pincode}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-muted-foreground">
                Need parts urgently for a competition? Message us on WhatsApp and we will tell you what is possible.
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
                  04 &middot; WhatsApp and voice
                </div>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-foreground">
                  Send Us Your Parts List on WhatsApp
                </h3>
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
                  Send a photo of your circuit, a voice note or a typed list. We check the parts and reply with a quote.
                </p>

                <div className="mt-6 space-y-2.5">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Ask the AI assistant about pinouts and wiring</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>A tax invoice with every order</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span>Help choosing the right part</span>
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
                  <span className="size-2 rounded-full bg-emerald-400" />
                  Go RoBo Assistant
                </span>
                <span className="text-[11px] font-bold text-emerald-500">
                  Example chat
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-start gap-2.5 max-w-[85%]">
                  <div className="size-7 rounded-full bg-secondary flex items-center justify-center text-xs font-bold shrink-0">
                    You
                  </div>
                  <div className="rounded-2xl rounded-tl-none bg-secondary/50 border border-border/60 p-3 text-xs text-foreground">
                    &ldquo;I need an ESC that supports DShot600 for a small racing drone. What should I look for?&rdquo;
                  </div>
                </div>

                <div className="flex items-start gap-2.5 max-w-[85%] ml-auto flex-row-reverse">
                  <div className="size-7 rounded-full bg-emerald-500/20 text-emerald-500 border border-emerald-500/40 flex items-center justify-center text-xs font-bold shrink-0">
                    <Bot className="size-4" />
                  </div>
                  <div className="rounded-2xl rounded-tr-none bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-foreground">
                    &ldquo;Match three things: the battery (for example 2-6S), the current your motors draw, and DShot600 support on both the ESC and the flight controller. Shall I list the ones in our catalogue?&rdquo;
                  </div>
                </div>

                <div className="flex items-start gap-2.5 max-w-[85%]">
                  <div className="size-7 rounded-full bg-secondary flex items-center justify-center text-xs font-bold shrink-0">
                    You
                  </div>
                  <div className="rounded-2xl rounded-tl-none bg-secondary/50 border border-border/60 p-3 text-xs text-foreground">
                    &ldquo;Yes please, and XT60 connectors too.&rdquo;
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                <span>See the parts themselves</span>
                <button
                  onClick={() => scrollToCatalog("(ESC) Drone Speed Controller")}
                  className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Browse drone ESCs &rarr;
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
