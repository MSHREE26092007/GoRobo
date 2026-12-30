"use client";

import React, { useMemo } from "react";
import {
  Cpu,
  Eye,
  Zap,
  Activity,
  Battery,
  Plane,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { useCatalog } from "@/components/catalog-context";
import { catalogueSize } from "@/lib/store-facts";
import { AstraTiltCard } from "./AstraTiltCard";

interface CategoryShowcaseItem {
  id: string;
  name: string;
  categoryName: string;
  badge: string;
  popularChips: string[];
  description: string;
  accentColor: string;
  glow: "emerald" | "cyan" | "violet" | "amber" | "sky";
  glowColor: string;
  icon: React.ReactNode;
}

const CATEGORIES: CategoryShowcaseItem[] = [
  {
    id: "sensors",
    name: "Perception & Sensors",
    categoryName: "Sensors & Modules",
    badge: "Sense",
    popularChips: ["VL53L0X Laser", "HC-SR04", "DHT11"],
    description: "Distance, temperature, motion and light sensors for your robot.",
    accentColor: "from-cyan-500/20 to-blue-500/10",
    glow: "cyan",
    glowColor: "group-hover:border-cyan-500/50",
    icon: <Eye className="size-6 text-cyan-400" />,
  },
  {
    id: "mcus",
    name: "Microcontrollers & ESP",
    categoryName: "ESP Boards & Shields",
    badge: "Control",
    popularChips: ["ESP32 WROOM", "ESP32-S3", "ESP32-CAM", "ESP8266 NodeMCU"],
    description: "Wi-Fi and Bluetooth boards, camera boards, and expansion shields.",
    accentColor: "from-emerald-500/20 to-teal-500/10",
    glow: "emerald",
    glowColor: "group-hover:border-emerald-500/50",
    icon: <Cpu className="size-6 text-emerald-400" />,
  },
  {
    id: "drivers",
    name: "Motor Drivers & ESCs",
    categoryName: "Motor Driver & Shield",
    badge: "Drive",
    popularChips: ["L298N Dual H", "TB6612FNG", "L293D Shield", "A4988 Stepper"],
    description: "Drivers for DC motors, stepper motors and servos.",
    accentColor: "from-amber-500/20 to-orange-500/10",
    glow: "amber",
    glowColor: "group-hover:border-amber-500/50",
    icon: <Zap className="size-6 text-amber-400" />,
  },
  {
    id: "actuators",
    name: "Motors & Actuators",
    categoryName: "Motors & Actuators",
    badge: "Move",
    popularChips: ["MG995 Servo", "SG90 Servo", "N20 300RPM", "BO Motor"],
    description: "Servos, geared DC motors, linear parts and more.",
    accentColor: "from-purple-500/20 to-pink-500/10",
    glow: "violet",
    glowColor: "group-hover:border-purple-500/50",
    icon: <Activity className="size-6 text-purple-400" />,
  },
  {
    id: "drones",
    name: "Quadcopter & Avionics",
    categoryName: "Quadcopter & Drones",
    badge: "Fly",
    popularChips: ["Pixhawk 2.4.8", "2212 920KV Motor", "30A SimonK ESC", "F550 Frame"],
    description: "Brushless motors, flight controllers, frames and propellers.",
    accentColor: "from-sky-500/20 to-indigo-500/10",
    glow: "sky",
    glowColor: "group-hover:border-sky-500/50",
    icon: <Plane className="size-6 text-sky-400" />,
  },
  {
    id: "power",
    name: "Power Supply & BMS",
    categoryName: "Power Supply & Converters",
    badge: "Power",
    popularChips: ["LM2596 Buck", "TP4056 Type-C", "3S BMS", "XT60 Connector"],
    description: "Buck and boost converters, battery protection boards, cells and adapters.",
    accentColor: "from-emerald-500/20 to-lime-500/10",
    glow: "emerald",
    glowColor: "group-hover:border-emerald-500/50",
    icon: <Battery className="size-6 text-emerald-400" />,
  },
];

export function CategoryMotionExplorer() {
  const { setActiveCategory, items, source } = useCatalog();

  // Counted from the loaded catalogue, so a card never promises more than its filter shows.
  const counts = useMemo(() => {
    if (catalogueSize(items, source) === null) return null;
    const perCategory = new Map<string, number>();
    for (const item of items) perCategory.set(item.category, (perCategory.get(item.category) ?? 0) + 1);
    return perCategory;
  }, [items, source]);

  const handleSelectCategory = (categoryName: string) => {
    setActiveCategory(categoryName);
    const el = document.getElementById("catalog-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <section className="relative overflow-hidden py-14 border-t border-border/80">
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 mb-2">
              <Sparkles className="size-3.5" />
              Categorized Engineering Catalog
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Explore Hardware Subsystems
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Pick a group to see its parts in the catalogue below.
            </p>
            <p className="text-xs text-amber-600 dark:text-amber-400/90 font-medium mt-1.5 flex items-center gap-1.5">
              <span>*Note: Prices for microcontrollers, motors, and sensors might vary based on real-time semiconductor supply and batch cycles.</span>
            </p>
          </div>

          <button
            onClick={() => {
              setActiveCategory(null);
              const el = document.getElementById("catalog-section");
              if (el) el.scrollIntoView({ behavior: "smooth" });
            }}
            className="self-start md:self-auto flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            <span>View All Categories</span>
            <ArrowRight className="size-3.5" />
          </button>
        </div>

        {/* 6 Category Motion Grid with 3D Astra Tilt & Specular Reflection */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {CATEGORIES.map((cat) => (
            <AstraTiltCard
              key={cat.id}
              glowColor={cat.glow}
              onClick={() => handleSelectCategory(cat.categoryName)}
              className={`group flex flex-col justify-between rounded-3xl border border-border/80 bg-gradient-to-b ${cat.accentColor} p-6 backdrop-blur-md transition-all cursor-pointer shadow-lg hover:shadow-2xl ${cat.glowColor}`}
            >
              {/* Top row */}
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex size-12 items-center justify-center rounded-2xl bg-card/90 border border-border shadow-xs group-hover:scale-110 transition-transform">
                  {cat.icon}
                </div>
                <div className="flex flex-col items-end">
                  <span className="rounded-full bg-secondary/80 px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                    {cat.badge}
                  </span>
                  <span className="font-mono text-xs font-extrabold text-foreground mt-1">
                    {counts ? `${counts.get(cat.categoryName) ?? 0} products` : "\u00a0"}
                  </span>
                </div>
              </div>

              {/* Title & Description */}
              <div className="mb-4">
                <h3 className="text-lg font-bold text-foreground group-hover:text-emerald-500 transition-colors">
                  {cat.name}
                </h3>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  {cat.description}
                </p>
              </div>

              {/* Popular IC Chips Pills */}
              <div className="mt-auto pt-3 border-t border-border/50">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1.5">
                  In this group:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {cat.popularChips.map((chip, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg bg-card/80 border border-border/60 px-2 py-0.5 text-[10px] font-medium text-foreground/90 transition-colors group-hover:border-emerald-500/30"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              </div>

              {/* Hover Footer Action */}
              <div className="mt-4 pt-2 flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <span>Filter Catalog</span>
                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1.5" />
              </div>
            </AstraTiltCard>
          ))}
        </div>
      </div>
    </section>
  );
}
