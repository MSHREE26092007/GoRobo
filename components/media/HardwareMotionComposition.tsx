"use client"

import React, { useMemo } from "react"
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion"
import {
  getHardwareMotionProfile,
  type MotionSceneType,
  type ProductMotionPayload,
} from "@/lib/hardware-motion"

export interface HardwareMotionCompositionProps extends Record<string, unknown> {
  scene: MotionSceneType
  title: string
  subtitle?: string
  posterSrc: string
  description?: string
  tags: string[]
  productMedia?: ProductMotionPayload
}

const SCENE_STAGE_CONFIG: Record<
  Exclude<MotionSceneType, "product">,
  {
    badge: string
    accent: string
    secondary: string
    metrics: Array<{ label: string; value: string }>
    blueprintImage: string
    calloutHeader: string
  }
> = {
  "hardware-architecture": {
    badge: "4-LAYER PCB & 40A MOSFET ARCHITECTURE",
    accent: "#10b981",
    secondary: "#38bdf8",
    metrics: [
      { label: "Power Switch Stage", value: "4x NMOS · 40A Cont." },
      { label: "Logic & Control Core", value: "32-Bit MCU · PWM" },
      { label: "Bus Telemetry", value: "I2C / SPI / UART" },
      { label: "Copper Pour & Via", value: "2oz Heavy Copper FR4" },
    ],
    blueprintImage: "/images/esd-packaging-dispatch.jpg",
    calloutHeader: "Stacked Power & Telemetry CAD Analysis",
  },
  "esd-packaging": {
    badge: "ESD SHIELDED PACKING & CHENNAI DISPATCH",
    accent: "#10b981",
    secondary: "#f59e0b",
    metrics: [
      { label: "Static Shield", value: "Silver-Metal ESD Bag" },
      { label: "Moisture Guard", value: "Silica Gel Vacuum Seal" },
      { label: "Batch Inspection", value: "Optical Barcode QA" },
      { label: "Hyperlocal Transit", value: "Two-Wheeler Express" },
    ],
    blueprintImage: "/images/esd-packaging-dispatch.jpg",
    calloutHeader: "Anti-Static Protection & Fulfillment Workflow",
  },
  "drone-build": {
    badge: "5-INCH FPV FREESTYLE & AUTONOMOUS UAV",
    accent: "#38bdf8",
    secondary: "#10b981",
    metrics: [
      { label: "Flight Controller", value: "STM32 F405 + OSD" },
      { label: "Motor Propulsion", value: "2205 / 2306 2450kV" },
      { label: "Speed Controller", value: "35A–45A 4-in-1 DShot" },
      { label: "Thrust-to-Weight", value: "4.2 : 1 Freestyle Ratio" },
    ],
    blueprintImage: "/images/fpv-drone-build.jpg",
    calloutHeader: "Avionics & Motor Phase Telemetry",
  },
  "rover-build": {
    badge: "4WD AUTONOMOUS OBSTACLE-AVOIDANCE ROVER",
    accent: "#10b981",
    secondary: "#06b6d4",
    metrics: [
      { label: "Compute Brain", value: "ESP32 Dual-Core BLE/WiFi" },
      { label: "Drive Power Stage", value: "BTS7960 / L298N Bridge" },
      { label: "Radar Sweep", value: "HC-SR04 + SG90 Turret" },
      { label: "Detection Corridor", value: "2 cm – 400 cm Active" },
    ],
    blueprintImage: "/images/autonomous-rover-build.jpg",
    calloutHeader: "Ultrasonic Sonar & PWM Wheel Drive",
  },
  "slam-ugv": {
    badge: "360° LIDAR SLAM UGV & 3D-PRINTED RIG",
    accent: "#a855f7",
    secondary: "#38bdf8",
    metrics: [
      { label: "360° Laser Ranging", value: "LiDAR · 8,000 pts/sec" },
      { label: "Inertial Odometry", value: "MPU-6050 6-DOF + Encoders" },
      { label: "Chassis Rig", value: "PETG / TPU 0.12mm Layer" },
      { label: "Navigation Stack", value: "ROS 2 SLAM Mapping" },
    ],
    blueprintImage: "/images/slam-lidar-ugv-build.jpg",
    calloutHeader: "Optical Point-Cloud Scan & UGV Chassis",
  },
}

export const HardwareMotionComposition: React.FC<HardwareMotionCompositionProps> = ({
  scene,
  title,
  subtitle,
  posterSrc,
  tags,
  productMedia,
}) => {
  const frame = useCurrentFrame()
  const { fps, durationInFrames } = useVideoConfig()

  const profile = useMemo(() => {
    if (productMedia) {
      return getHardwareMotionProfile(productMedia.category, productMedia.name)
    }
    return null
  }, [productMedia])

  const stageCfg = scene !== "product" ? SCENE_STAGE_CONFIG[scene] : null
  const accent = profile?.accentHex ?? stageCfg?.accent ?? "#10b981"

  // Smooth loop progress [0, 1]
  const cycle = frame / durationInFrames
  const pulse = Math.sin(cycle * Math.PI * 2)
  const sweepProgress = (cycle * 2) % 1
  // Preserve the original 240-frame choreography at any loop duration.
  const motionFrame = cycle * 240

  // Card / Stage entrance spring
  const enter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 120 },
  })

  const visualSrc =
    scene === "product" && productMedia?.image
      ? productMedia.image
      : stageCfg?.blueprintImage || posterSrc || "/images/esd-packaging-dispatch.jpg"

  const metrics: Array<{ label: string; value: string }> =
    scene === "product" && profile && productMedia
      ? [
          { label: "Operating Rail", value: profile.operatingRail },
          { label: "Interface / Control", value: profile.busInterface },
          { label: "Thermal / Grade", value: profile.thermalProfile },
          {
            label: "Catalog Price & Stock",
            value: `${productMedia.priceFormatted} · ${productMedia.inStock ? "Ready" : "Backorder"}`,
          },
        ]
      : stageCfg?.metrics ?? []

  // Oscilloscope waveform SVG path computed deterministically from frame
  const wavePath = useMemo(() => {
    const pts: string[] = []
    for (let i = 0; i <= 36; i++) {
      const x = i * 10
      const phase = motionFrame * 0.14 + i * 0.45
      const y =
        34 +
        Math.sin(phase) * 14 +
        (scene === "hardware-architecture" || scene === "rover-build"
          ? Math.sign(Math.sin(phase * 0.5)) * 7
          : Math.cos(phase * 1.7) * 6)
      pts.push(`${i === 0 ? "M" : "L"} ${x} ${y.toFixed(1)}`)
    }
    return pts.join(" ")
  }, [motionFrame, scene])

  const imageScale =
    scene === "product"
      ? interpolate(cycle, [0, 0.5, 1], [0.96, 1.05, 0.96])
      : interpolate(cycle, [0, 1], [1.0, 1.08])

  const imageTranslateY = pulse * 6

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#04070e",
        color: "#f8fafc",
        fontFamily: "system-ui, -apple-system, sans-serif",
        overflow: "hidden",
      }}
    >
      {/* Background PCB Trace Grid */}
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(circle at 28% 50%, ${accent}22 0%, transparent 55%), linear-gradient(to right, rgba(148,163,184,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.06) 1px, transparent 1px)`,
          backgroundSize: "100% 100%, 44px 44px, 44px 44px",
        }}
      />

      {/* Top HUD Bar */}
      <div
        style={{
          position: "absolute",
          top: 28,
          left: 40,
          right: 40,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          opacity: enter,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: 999,
              backgroundColor: accent,
              boxShadow: `0 0 14px ${accent}`,
            }}
          />
          <span
            style={{
              fontSize: 15,
              fontFamily: "monospace",
              fontWeight: 700,
              letterSpacing: "0.12em",
              color: accent,
            }}
          >
            {scene === "product" && productMedia
              ? `GO ROBO HARDWARE STUDIO · SKU GR-${productMedia.id.padStart(4, "0")}`
              : stageCfg?.badge}
          </span>
        </div>

        <div
          style={{
            padding: "6px 14px",
            borderRadius: 999,
            border: `1px solid ${accent}55`,
            backgroundColor: "rgba(15,23,42,0.75)",
            fontSize: 13,
            fontFamily: "monospace",
            color: "#e2e8f0",
          }}
        >
          {subtitle || (productMedia ? productMedia.category : "Engineering Telemetry")}
        </div>
      </div>

      {/* Main Split Showcase Stage */}
      <div
        style={{
          position: "absolute",
          top: 86,
          bottom: 92,
          left: 40,
          right: 40,
          display: "flex",
          gap: 32,
          alignItems: "stretch",
        }}
      >
        {/* Left Visual Viewport: Actual Product Photo or Hardware Scene */}
        <div
          style={{
            flex: "1.12",
            position: "relative",
            borderRadius: 24,
            border: `1px solid ${accent}44`,
            background:
              "radial-gradient(circle at center, rgba(15,23,42,0.92) 0%, rgba(4,7,14,0.98) 100%)",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: `0 25px 60px rgba(0,0,0,0.65), inset 0 0 40px ${accent}14`,
            transform: `scale(${0.95 + enter * 0.05})`,
          }}
        >
          {/* Rotating CAD Reticle Circle */}
          <div
            style={{
              position: "absolute",
              width: 390,
              height: 390,
              borderRadius: 999,
              border: `1px dashed ${accent}55`,
              transform: `rotate(${motionFrame * 0.7}deg)`,
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              position: "absolute",
              width: 280,
              height: 280,
              borderRadius: 999,
              border: `1px solid ${accent}33`,
              transform: `rotate(${-motionFrame * 1.1}deg)`,
              pointerEvents: "none",
            }}
          />

          {/* Scene-specific Animated Overlays: LiDAR Sweep / Sonar Arc / Stacked PCB */}
          {scene === "slam-ugv" && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: `conic-gradient(from ${(motionFrame * 6) % 360}deg at 50% 50%, rgba(168,85,247,0.28) 0deg, transparent 58deg, transparent 360deg)`,
                pointerEvents: "none",
                zIndex: 2,
              }}
            />
          )}

          {scene === "rover-build" && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: `conic-gradient(from ${(160 + Math.sin(motionFrame * 0.08) * 45)}deg at 50% 62%, rgba(16,185,129,0.26) 0deg, transparent 40deg, transparent 360deg)`,
                pointerEvents: "none",
                zIndex: 2,
              }}
            />
          )}

          {/* Visual Image (clean product containment or full engineering scene) */}
          <img
            src={visualSrc}
            alt={title}
            style={{
              width: scene === "product" ? "74%" : "100%",
              height: scene === "product" ? "74%" : "100%",
              objectFit: scene === "product" ? "contain" : "cover",
              borderRadius: scene === "product" ? 16 : 0,
              filter:
                scene === "product"
                  ? `drop-shadow(0 24px 36px ${accent}40)`
                  : "contrast(1.06) brightness(0.92)",
              transform: `translateY(${scene === "product" ? imageTranslateY : 0}px) scale(${imageScale})`,
            }}
          />

          {/* Exploded Hardware Layers Overlay for Hero CAD Scene */}
          {scene === "hardware-architecture" && (
            <div
              style={{
                position: "absolute",
                inset: 28,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                pointerEvents: "none",
                zIndex: 3,
              }}
            >
              {[
                { name: "LAYER 04 · 32-Bit Logic & SPI/I2C Telemetry", color: "#38bdf8" },
                { name: "LAYER 03 · 4x NMOS 40A Power Switching", color: "#a855f7" },
                { name: "LAYER 02 · Heavy Copper High-Current Bus", color: "#f59e0b" },
                { name: "LAYER 01 · ESD Guarded FR4 PCB Substrate", color: "#10b981" },
              ].map((layer, idx) => {
                const layerShift = Math.sin(motionFrame * 0.06 + idx) * 6
                return (
                  <div
                    key={layer.name}
                    style={{
                      padding: "10px 16px",
                      borderRadius: 12,
                      backgroundColor: "rgba(4,7,14,0.84)",
                      border: `1px solid ${layer.color}66`,
                      color: layer.color,
                      fontFamily: "monospace",
                      fontSize: 14,
                      fontWeight: 700,
                      transform: `translateX(${layerShift}px)`,
                      boxShadow: `0 8px 24px rgba(0,0,0,0.45)`,
                    }}
                  >
                    {layer.name}
                  </div>
                )
              })}
            </div>
          )}

          {/* Optical Telemetry Scanline */}
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: `${sweepProgress * 100}%`,
              height: 3,
              background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
              boxShadow: `0 0 18px ${accent}`,
              pointerEvents: "none",
              zIndex: 4,
            }}
          />

          {/* Bottom-left Viewport Tag */}
          <div
            style={{
              position: "absolute",
              left: 16,
              bottom: 16,
              zIndex: 5,
              padding: "6px 12px",
              borderRadius: 10,
              backgroundColor: "rgba(4,7,14,0.82)",
              border: "1px solid rgba(255,255,255,0.14)",
              fontSize: 13,
              fontFamily: "monospace",
              color: "#e2e8f0",
            }}
          >
            {scene === "product" && productMedia
              ? productMedia.name
              : stageCfg?.calloutHeader}
          </div>
        </div>

        {/* Right Telemetry & Spec Breakdown */}
        <div
          style={{
            flex: "0.95",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 14,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                lineHeight: 1.2,
                color: "#ffffff",
                marginBottom: 8,
              }}
            >
              {productMedia ? productMedia.name : title}
            </div>
            <div
              style={{
                fontSize: 15,
                lineHeight: 1.45,
                color: "#94a3b8",
              }}
            >
              {productMedia?.description ||
                "Precision hardware validated for rapid prototyping, collegiate competitions, and Chennai hyperlocal dispatch."}
            </div>
          </div>

          {/* Spec Grid Cards */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 12,
            }}
          >
            {metrics.map((m, idx) => {
              const cardSpring = spring({
                frame: Math.max(0, frame - idx * 10),
                fps,
                config: { damping: 15, stiffness: 130 },
              })
              return (
                <div
                  key={m.label}
                  style={{
                    padding: "14px 16px",
                    borderRadius: 14,
                    backgroundColor: "rgba(15,23,42,0.85)",
                    border: `1px solid ${idx === 3 ? `${accent}55` : "rgba(148,163,184,0.16)"}`,
                    opacity: cardSpring,
                    transform: `translateY(${(1 - cardSpring) * 14}px)`,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontFamily: "monospace",
                      color: "#94a3b8",
                      marginBottom: 4,
                    }}
                  >
                    {m.label}
                  </div>
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      fontFamily: "monospace",
                      color: idx === 0 || idx === 3 ? accent : "#f8fafc",
                    }}
                  >
                    {m.value}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Live Signal Oscilloscope Box */}
          <div
            style={{
              padding: "12px 16px",
              borderRadius: 16,
              backgroundColor: "rgba(9,13,24,0.9)",
              border: "1px solid rgba(148,163,184,0.18)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 12,
                fontFamily: "monospace",
                color: "#94a3b8",
                marginBottom: 6,
              }}
            >
              <span>SIGNAL TELEMETRY WAVEFORM</span>
              <span style={{ color: accent }}>SYNC · 60Hz OK</span>
            </div>
            <svg width="100%" height="68" viewBox="0 0 360 68" preserveAspectRatio="none">
              <line x1="0" y1="34" x2="360" y2="34" stroke="rgba(148,163,184,0.2)" strokeWidth="1" />
              <path d={wavePath} fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </div>

      {/* Bottom Dispatch Bar */}
      <div
        style={{
          position: "absolute",
          bottom: 24,
          left: 40,
          right: 40,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderTop: "1px solid rgba(148,163,184,0.16)",
          paddingTop: 14,
          fontSize: 13,
          fontFamily: "monospace",
          color: "#94a3b8",
        }}
      >
        <span>⚡ CHENNAI HYPERLOCAL DARK-STORE DISPATCH · PAN-INDIA COURIER</span>
        <div style={{ display: "flex", gap: 8 }}>
          {tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              style={{
                padding: "4px 10px",
                borderRadius: 999,
                backgroundColor: "rgba(15,23,42,0.85)",
                border: `1px solid ${accent}44`,
                color: "#e2e8f0",
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  )
}
