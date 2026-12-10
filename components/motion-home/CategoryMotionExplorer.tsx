"use client";

import React from "react";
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
import { AstraTiltCard } from "./AstraTiltCard";

interface CategoryShowcaseItem {
  id: string;
  name: string;
  categoryName: string;
  badge: string;
  count: string;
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
    badge: "Most Diverse",
    count: "1,240+ SKUs",
    popularChips: ["TFMini-S LiDAR", "MPU6050 Gyro", "HC-SR04", "DHT22"],
    description: "Distance ranging, environmental, optical vision, and IMU telemetry modules.",
    accentColor: "from-cyan-500/20 to-blue-500/10",
    glow: "cyan",
    glowColor: "group-hover:border-cyan-500/50",
    icon: <Eye className="size-6 text-cyan-400" />,
  },
  {
    id: "mcus",
    name: "Microcontrollers & ESP",
    categoryName: "ESP Boards & Shields",
    badge: "High Demand",
    count: "890+ SKUs",
    popularChips: ["ESP32 Dual-Core", "ESP8266 NodeMCU", "STM32F4", "RP2040"],
    description: "Wi-Fi & BLE compute engines, IoT edge processors, and expansion breakout shields.",
    accentColor: "from-emerald-500/20 to-teal-500/10",
    glow: "emerald",
    glowColor: "group-hover:border-emerald-500/50",
    icon: <Cpu className="size-6 text-emerald-400" />,
  },
  {
    id: "drivers",
    name: "Motor Drivers & ESCs",
    categoryName: "Motor Driver & Shield",
    badge: "Heavy Current",
    count: "450+ SKUs",
    popularChips: ["BTS7960 43A", "L298N Dual H", "TB6612FNG", "TMC2209"],
    description: "PWM current switches, stepper drivers with stealthChop, and industrial H-bridges.",
    accentColor: "from-amber-500/20 to-orange-500/10",
    glow: "amber",
    glowColor: "group-hover:border-amber-500/50",
    icon: <Zap className="size-6 text-amber-400" />,
  },
  {
    id: "actuators",
    name: "Motors & Actuators",
    categoryName: "Motors & Actuators",
    badge: "High Torque",
    count: "620+ SKUs",
    popularChips: ["MG996R Metal Servo", "300RPM DC Geared", "NEMA 17 Stepper", "Micro Linear"],
    description: "Precision metal-gear servos, planetary geared DC drives, and high-holding steppers.",
    accentColor: "from-purple-500/20 to-pink-500/10",
    glow: "violet",
    glowColor: "group-hover:border-purple-500/50",
    icon: <Activity className="size-6 text-purple-400" />,
  },
  {
    id: "drones",
    name: "Quadcopter & Avionics",
    categoryName: "Quadcopter & Drones",
    badge: "FPV & Flight",
    count: "380+ SKUs",
    popularChips: ["BLHeli_S 35A ESC", "2212 920KV Motor", "F405 Flight Controller", "5045 Props"],
    description: "Brushless power trains, flight controllers with OSD, and high-discharge components.",
    accentColor: "from-sky-500/20 to-indigo-500/10",
    glow: "sky",
    glowColor: "group-hover:border-sky-500/50",
    icon: <Plane className="size-6 text-sky-400" />,
  },
  {
    id: "power",
    name: "Power Supply & BMS",
    categoryName: "Power Supply & Converters",
    badge: "Clean Voltage",
    count: "510+ SKUs",
    popularChips: ["LM2596 Buck", "TP4056 Type-C", "3S/4S BMS", "XT60 Power Rail"],
    description: "Switch-mode step-down/boost converters, lithium protection, and filtered BECs.",
    accentColor: "from-emerald-500/20 to-lime-500/10",
    glow: "emerald",
    glowColor: "group-hover:border-emerald-500/50",
    icon: <Battery className="size-6 text-emerald-400" />,
  },
];

export function CategoryMotionExplorer() {
  const { setActiveCategory } = useCatalog();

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
              Click any domain to immediately filter the 6,960+ component inventory below.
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
                    {cat.count}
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
                  Popular Modules:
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
