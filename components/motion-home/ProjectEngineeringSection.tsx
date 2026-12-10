"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Plane,
  Bot,
  Printer,
  Layers,
  Cpu,
  Zap,
  Sparkles,
  ArrowRight,
  ExternalLink,
  Mail,
  CheckCircle2,
  Clock,
  Compass,
  Radio,
  FileCode,
  Film,
  Play,
} from "lucide-react";
import { useCatalog } from "@/components/catalog-context";
import { AstraTiltCard } from "./AstraTiltCard";
import { VideoMotionModal } from "@/components/media/VideoMotionModal";
import type { MotionSceneType } from "@/lib/hardware-motion";
import {
  buildDroneInquiryUrl,
  buildRoverInquiryUrl,
  build3DPrintingInquiryUrl,
  CONTACT_EMAIL,
} from "@/lib/contact";

export function ProjectEngineeringSection() {
  const { setActiveCategory } = useCatalog();
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [activeVideo, setActiveVideo] = useState<{
    isOpen: boolean;
    title: string;
    subtitle: string;
    posterSrc: string;
    motionScene: MotionSceneType;
    tags: string[];
    description: string;
  }>({
    isOpen: false,
    title: "",
    subtitle: "",
    posterSrc: "",
    motionScene: "drone-build",
    tags: [],
    description: "",
  });

  const handleSelectCategory = (categoryName: string) => {
    setActiveCategory(categoryName);
    const el = document.getElementById("catalog-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleCopyEmail = () => {
    navigator.clipboard.writeText(CONTACT_EMAIL);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  };

  return (
    <section className="relative overflow-hidden py-16 border-t border-border/80 bg-linear-to-b from-black via-zinc-950 to-black">
      {/* Background ambient lighting */}
      <div className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center">
        <div className="h-96 w-96 rounded-full bg-emerald-500/5 blur-3xl" />
        <div className="h-96 w-96 -translate-x-1/2 rounded-full bg-sky-500/5 blur-3xl" />
        <div className="h-96 w-96 translate-x-1/2 rounded-full bg-purple-500/5 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-1 text-xs font-bold text-emerald-400 mb-3 shadow-xs">
              <Sparkles className="size-3.5" />
              <span>PROJECT ACCELERATOR · DRONES · ROVERS · 3D PRINTING</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
              Build Drones, Autonomous Rovers &amp; Custom 3D Parts
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground mt-2 leading-relaxed">
              From high-thrust FPV quadcopters to heavy-duty terrain rovers and custom 3D printed sensor brackets. 
              Get production-grade robotics hardware <strong className="text-emerald-400 font-semibold">delivered in minutes</strong> across Chennai for your hackathons and hardware prototypes.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="flex flex-wrap items-center gap-2.5 sm:self-end">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300">
              <Zap className="size-3.5 fill-emerald-400 text-emerald-400" />
              Delivered in Minutes
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card/60 px-3 py-1.5 text-xs font-medium text-foreground">
              <Plane className="size-3.5 text-sky-400" />
              380+ Drone SKUs
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card/60 px-3 py-1.5 text-xs font-medium text-foreground">
              <Bot className="size-3.5 text-emerald-400" />
              890+ Rover Parts
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card/60 px-3 py-1.5 text-xs font-medium text-foreground">
              <Printer className="size-3.5 text-purple-400" />
              On-Demand 3D Lab
            </span>
          </div>
        </div>

        {/* Interactive Domain Quick Filters Bar */}
        <div className="mb-10 flex flex-wrap items-center gap-2 rounded-2xl border border-border/80 bg-zinc-900/60 p-3 backdrop-blur-md">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground px-2">
            Quick Jump:
          </span>
          <button
            type="button"
            onClick={() => handleSelectCategory("Quadcopter & Drones")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 transition-all cursor-pointer"
          >
            <Plane className="size-3.5 text-sky-400" />
            Flight Controllers &amp; ESCs
          </button>
          <button
            type="button"
            onClick={() => handleSelectCategory("Motors & Actuators")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-all cursor-pointer"
          >
            <Bot className="size-3.5 text-emerald-400" />
            Rover Chassis &amp; Geared Motors
          </button>
          <button
            type="button"
            onClick={() => handleSelectCategory("Sensors & Modules")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-all cursor-pointer"
          >
            <Radio className="size-3.5 text-cyan-400" />
            LiDAR &amp; Distance Ranging
          </button>
          <button
            type="button"
            onClick={() => handleSelectCategory("Motor Driver & Shield")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition-all cursor-pointer"
          >
            <Zap className="size-3.5 text-amber-400" />
            Heavy-Duty Motor Drivers
          </button>
          <button
            type="button"
            onClick={() => handleSelectCategory("ESP Boards & Shields")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-1.5 text-xs font-semibold text-teal-300 hover:bg-teal-500/20 transition-all cursor-pointer"
          >
            <Cpu className="size-3.5 text-teal-400" />
            ESP32 &amp; IoT Brains
          </button>
          <Link
            href="/simulator"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30 transition-all cursor-pointer ml-auto shadow-xs"
          >
            <Cpu className="size-3.5 text-cyan-300" />
            <span>Launch Project Simulator</span>
            <ArrowRight className="size-3" />
          </Link>
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition-all cursor-pointer"
          >
            <Sparkles className="size-3.5 text-emerald-400" />
            <span>Open Projects Hub</span>
            <ArrowRight className="size-3" />
          </Link>
          <a
            href={build3DPrintingInquiryUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-300 hover:bg-purple-500/25 transition-all cursor-pointer"
          >
            <Printer className="size-3.5 text-purple-400" />
            <span>3D Print Quote</span>
            <ArrowRight className="size-3" />
          </a>
        </div>

        {/* 3 Interactive Pillars Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Pillar 1: Building Drones */}
          <AstraTiltCard
            glowColor="sky"
            className="group flex flex-col justify-between rounded-3xl border border-border/80 bg-linear-to-b from-sky-500/15 via-zinc-900/80 to-zinc-950 p-6 sm:p-7 backdrop-blur-md shadow-lg hover:shadow-2xl hover:border-sky-500/50 transition-all"
          >
            <div>
              {/* Header */}
              <div className="flex items-start justify-between gap-4 mb-5">
                <div className="flex size-14 items-center justify-center rounded-2xl bg-sky-500/15 border border-sky-500/30 shadow-inner group-hover:scale-110 transition-transform">
                  <Plane className="size-7 text-sky-400" />
                </div>
                <div className="flex flex-col items-end">
                  <span className="rounded-full bg-sky-500/20 border border-sky-500/40 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                    FPV &amp; UAV Flight
                  </span>
                  <span className="font-mono text-xs font-bold text-muted-foreground mt-1.5">
                    380+ In-Stock SKUs
                  </span>
                </div>
              </div>

              {/* Title & Description */}
              <h3 className="text-xl font-extrabold text-foreground group-hover:text-sky-400 transition-colors">
                Building Drones &amp; UAVs
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground mt-2 leading-relaxed">
                Complete avionics and propulsion stacks for freestyle quadcopters, long-range survey wings, and autonomous GPS drones.
              </p>

              {/* High-Resolution AI Video Banner */}
              <div className="relative mt-4 aspect-16/9 w-full overflow-hidden rounded-2xl border border-sky-500/30 bg-zinc-950 group/media">
                <img
                  src="/images/fpv-drone-build.jpg"
                  alt="FPV Drone Assembly Blueprint"
                  className="size-full object-cover transition-transform duration-500 group-hover/media:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <button
                  type="button"
                  onClick={() =>
                    setActiveVideo({
                      isOpen: true,
                      title: "5-Inch Freestyle FPV Racing Drone Build",
                      subtitle: "CAD Blueprint · F405 FC · DShot600 ESC",
                      posterSrc: "/images/fpv-drone-build.jpg",
                      motionScene: "drone-build",
                      tags: ["4K Cinematic", "FPV Drone", "F405 Flight Controller", "Go RoBo Studio"],
                      description:
                        "Step-by-step avionics and motor soldering blueprint for high-thrust 5-inch carbon fiber quadcopters.",
                    })
                  }
                  className="absolute bottom-2.5 left-2.5 right-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-950/80 hover:bg-sky-500 hover:text-black px-3 py-1.5 text-[11px] font-bold text-sky-300 backdrop-blur-md transition-all cursor-pointer shadow-lg"
                >
                  <Play className="size-3 fill-current" />
                  <span>Watch 4K Assembly Video</span>
                </button>
              </div>

              {/* Hardware Spec Highlights */}
              <div className="mt-5 space-y-2 rounded-2xl bg-zinc-950/70 border border-border/60 p-4">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                  Core Flight Hardware:
                </span>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-sky-400 shrink-0" />
                  <span><strong>Flight Controllers:</strong> F405, F722 &amp; Pixhawk</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-sky-400 shrink-0" />
                  <span><strong>BLDC Motors:</strong> 2205, 2306, 1404 high-kV</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-sky-400 shrink-0" />
                  <span><strong>Electronic Speed:</strong> 35A–60A 4-in-1 DShot ESCs</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-sky-400 shrink-0" />
                  <span><strong>Telemetry:</strong> 5.8GHz VTX, GPS modules, LiPo BEC</span>
                </div>
              </div>

              {/* Delivery Tag */}
              <div className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-400">
                <Clock className="size-3.5" />
                <span>⚡ Delivered in Minutes across Chennai</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-6 pt-4 border-t border-border/60 flex flex-col sm:flex-row items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleSelectCategory("Quadcopter & Drones")}
                className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-black font-bold text-xs py-2.5 px-4 transition-all shadow-md cursor-pointer"
              >
                <span>Browse Drone Parts</span>
                <ArrowRight className="size-3.5" />
              </button>
              <a
                href={buildDroneInquiryUrl({
                  parts: ["F405 Flight Controller", "BLHeli_S 35A ESC", "2205 Motors"],
                  note: "Urgent drone project build",
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-card/80 hover:bg-sky-500/10 text-sky-300 font-semibold text-xs py-2.5 px-3 transition-all cursor-pointer"
                title="Instant Drone BOM WhatsApp Assistant"
              >
                <span>Instant BOM</span>
                <ExternalLink className="size-3 text-sky-400" />
              </a>
            </div>
          </AstraTiltCard>

          {/* Pillar 2: Autonomous Rovers */}
          <AstraTiltCard
            glowColor="emerald"
            className="group flex flex-col justify-between rounded-3xl border border-border/80 bg-linear-to-b from-emerald-500/15 via-zinc-900/80 to-zinc-950 p-6 sm:p-7 backdrop-blur-md shadow-lg hover:shadow-2xl hover:border-emerald-500/50 transition-all"
          >
            <div>
              {/* Header */}
              <div className="flex items-start justify-between gap-4 mb-5">
                <div className="flex size-14 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-500/30 shadow-inner group-hover:scale-110 transition-transform">
                  <Bot className="size-7 text-emerald-400" />
                </div>
                <div className="flex flex-col items-end">
                  <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                    AGVs &amp; Robotics
                  </span>
                  <span className="font-mono text-xs font-bold text-muted-foreground mt-1.5">
                    890+ In-Stock SKUs
                  </span>
                </div>
              </div>

              {/* Title & Description */}
              <h3 className="text-xl font-extrabold text-foreground group-hover:text-emerald-400 transition-colors">
                Autonomous Rovers &amp; Hardware
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground mt-2 leading-relaxed">
                Industrial AGV chassis, ROS2-ready navigation stacks, high-torque drive electronics, and obstacle avoidance sensors.
              </p>

              {/* High-Resolution AI Video Banner */}
              <div className="relative mt-4 aspect-16/9 w-full overflow-hidden rounded-2xl border border-emerald-500/30 bg-zinc-950 group/media">
                <img
                  src="/images/autonomous-rover-build.jpg"
                  alt="Autonomous Rover Assembly Blueprint"
                  className="size-full object-cover transition-transform duration-500 group-hover/media:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <button
                  type="button"
                  onClick={() =>
                    setActiveVideo({
                      isOpen: true,
                      title: "4WD Autonomous Smart Rover with Ultrasonic Radar",
                      subtitle: "CAD Blueprint · BTS7960 Driver · ESP32",
                      posterSrc: "/images/autonomous-rover-build.jpg",
                      motionScene: "rover-build",
                      tags: ["4K Cinematic", "Autonomous Rover", "ESP32", "BTS7960 43A", "Go RoBo Studio"],
                      description:
                        "Dual-bridge H-bridge driver stage coupled with rotating ultrasonic scanner and real-time obstacle avoidance telemetry.",
                    })
                  }
                  className="absolute bottom-2.5 left-2.5 right-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-950/80 hover:bg-emerald-500 hover:text-black px-3 py-1.5 text-[11px] font-bold text-emerald-300 backdrop-blur-md transition-all cursor-pointer shadow-lg"
                >
                  <Play className="size-3 fill-current" />
                  <span>Watch 4K Assembly Video</span>
                </button>
              </div>

              {/* Hardware Spec Highlights */}
              <div className="mt-5 space-y-2 rounded-2xl bg-zinc-950/70 border border-border/60 p-4">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                  Core Rover Hardware:
                </span>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                  <span><strong>Chassis &amp; Wheels:</strong> 4WD Aluminum, Mecanum Omni</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                  <span><strong>Drive Electronics:</strong> High-Torque Geared, BTS7960 43A</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                  <span><strong>Telemetry Ranging:</strong> TFMini-S LiDAR, HC-SR04, MPU6050</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                  <span><strong>Compute Brains:</strong> ESP32 Dual-Core, Arduino Mega, ROS2</span>
                </div>
              </div>

              {/* Delivery Tag */}
              <div className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-400">
                <Clock className="size-3.5" />
                <span>⚡ Delivered in Minutes across Chennai</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-6 pt-4 border-t border-border/60 flex flex-col sm:flex-row items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleSelectCategory("Motors & Actuators")}
                className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs py-2.5 px-4 transition-all shadow-md cursor-pointer"
              >
                <span>Browse Rover Motors</span>
                <ArrowRight className="size-3.5" />
              </button>
              <a
                href={buildRoverInquiryUrl({
                  parts: ["4WD Chassis", "BTS7960 43A Driver", "TFMini LiDAR"],
                  note: "Autonomous rover obstacle avoidance project",
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-card/80 hover:bg-emerald-500/10 text-emerald-300 font-semibold text-xs py-2.5 px-3 transition-all cursor-pointer"
                title="Rover BOM WhatsApp Assistant"
              >
                <span>Rover BOM</span>
                <ExternalLink className="size-3 text-emerald-400" />
              </a>
            </div>
          </AstraTiltCard>

          {/* Pillar 3: 3D Printing & Prototyping */}
          <AstraTiltCard
            glowColor="violet"
            className="group flex flex-col justify-between rounded-3xl border border-border/80 bg-linear-to-b from-purple-500/15 via-zinc-900/80 to-zinc-950 p-6 sm:p-7 backdrop-blur-md shadow-lg hover:shadow-2xl hover:border-purple-500/50 transition-all"
          >
            <div>
              {/* Header */}
              <div className="flex items-start justify-between gap-4 mb-5">
                <div className="flex size-14 items-center justify-center rounded-2xl bg-purple-500/15 border border-purple-500/30 shadow-inner group-hover:scale-110 transition-transform">
                  <Printer className="size-7 text-purple-400" />
                </div>
                <div className="flex flex-col items-end">
                  <span className="rounded-full bg-purple-500/20 border border-purple-500/40 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-300">
                    Custom Prototyping
                  </span>
                  <span className="font-mono text-xs font-bold text-muted-foreground mt-1.5">
                    On-Demand Service
                  </span>
                </div>
              </div>

              {/* Title & Description */}
              <h3 className="text-xl font-extrabold text-foreground group-hover:text-purple-400 transition-colors">
                3D Printing &amp; Custom Parts
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground mt-2 leading-relaxed">
                Send your STL or STEP CAD models and get custom robot arms, sensor brackets, and lightweight drone mounts 3D printed with rapid turnaround.
              </p>

              {/* High-Resolution AI Video Banner */}
              <div className="relative mt-4 aspect-16/9 w-full overflow-hidden rounded-2xl border border-purple-500/30 bg-zinc-950 group/media">
                <img
                  src="/images/slam-lidar-ugv-build.jpg"
                  alt="LiDAR SLAM UGV and 3D Printed Rig"
                  className="size-full object-cover transition-transform duration-500 group-hover/media:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <button
                  type="button"
                  onClick={() =>
                    setActiveVideo({
                      isOpen: true,
                      title: "LiDAR SLAM Industrial UGV & 3D Printed Rig",
                      subtitle: "CAD Blueprint · 360° Optical LiDAR",
                      posterSrc: "/images/slam-lidar-ugv-build.jpg",
                      motionScene: "slam-ugv",
                      tags: ["4K Cinematic", "LiDAR SLAM", "3D Printing Rig", "Go RoBo Studio"],
                      description:
                        "Industrial autonomous ground vehicle platform featuring custom 3D printed brackets and 360-degree LiDAR optical laser scanner.",
                    })
                  }
                  className="absolute bottom-2.5 left-2.5 right-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/40 bg-purple-950/80 hover:bg-purple-500 hover:text-white px-3 py-1.5 text-[11px] font-bold text-purple-300 backdrop-blur-md transition-all cursor-pointer shadow-lg"
                >
                  <Play className="size-3 fill-current" />
                  <span>Watch 4K Assembly Video</span>
                </button>
              </div>

              {/* Hardware Spec Highlights */}
              <div className="mt-5 space-y-2 rounded-2xl bg-zinc-950/70 border border-border/60 p-4">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                  Prototyping Capabilities:
                </span>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-purple-400 shrink-0" />
                  <span><strong>Materials:</strong> Tough PLA+, PETG, TPU 95A, ABS</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-purple-400 shrink-0" />
                  <span><strong>Precision:</strong> 0.12mm – 0.28mm layer accuracy</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-purple-400 shrink-0" />
                  <span><strong>Custom Parts:</strong> Drone arms, camera mounts, grippers</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-foreground/90">
                  <CheckCircle2 className="size-3.5 text-purple-400 shrink-0" />
                  <span><strong>Rapid Turnaround:</strong> Direct local express dispatch</span>
                </div>
              </div>

              {/* Delivery Tag */}
              <div className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-bold text-purple-400">
                <Clock className="size-3.5" />
                <span>⚡ Instant Slicing &amp; Express Local Courier</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-6 pt-4 border-t border-border/60 flex flex-col sm:flex-row items-center gap-2.5">
              <a
                href={build3DPrintingInquiryUrl({
                  material: "PETG or Tough PLA+",
                  project: "Custom Drone / Rover Hardware Mount",
                  note: "STL file ready for slicing",
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-purple-500 hover:bg-purple-400 text-white font-bold text-xs py-2.5 px-4 transition-all shadow-md cursor-pointer"
              >
                <span>Request 3D Print Quote</span>
                <ArrowRight className="size-3.5" />
              </a>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/40 bg-card/80 hover:bg-purple-500/10 text-purple-300 font-semibold text-xs py-2.5 px-3 transition-all cursor-pointer"
                title="Copy engineering email address to submit STL files"
              >
                <Mail className="size-3.5 text-purple-400" />
                <span>{copiedEmail ? "Copied!" : "Email STL"}</span>
              </button>
            </div>
          </AstraTiltCard>
        </div>
      </div>

      <VideoMotionModal
        isOpen={activeVideo.isOpen}
        onClose={() => setActiveVideo((prev) => ({ ...prev, isOpen: false }))}
        title={activeVideo.title}
        subtitle={activeVideo.subtitle}
        posterSrc={activeVideo.posterSrc}
        motionScene={activeVideo.motionScene}
        tags={activeVideo.tags}
        description={activeVideo.description}
      />
    </section>
  );
}

