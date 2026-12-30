"use client"

import React, { useEffect, useMemo, useState } from "react"
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Bot,
  Cable,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Droplets,
  FileCode2,
  Flame,
  Gauge,
  KeyRound,
  Lock,
  LockOpen,
  Pause,
  Plane,
  Play,
  Radar,
  Radio,
  RotateCcw,
  Terminal,
  Unlock,
  Volume2,
  Wifi,
  Zap,
} from "lucide-react"
import {
  type EngineeringAnalysis,
  type ResolvedBuildComponent,
  type SimulationEnvironment,
  type SimulationMode,
  ROLE_META,
  generateArduinoFirmware,
  generatePinoutConnections,
  normalizeCatalogText,
} from "@/lib/project-simulator"

interface SimulationArenaProps {
  projectTitle: string
  simMode: SimulationMode
  components: ResolvedBuildComponent[]
  analysis: EngineeringAnalysis
  env: SimulationEnvironment
  onChangeEnv: React.Dispatch<React.SetStateAction<SimulationEnvironment>>
  onResetEnv: () => void
}

type StageTab = "arena" | "topology"
type DrawerTab = "pinout" | "code" | "serial"

export function SimulationArena({
  projectTitle,
  simMode,
  components,
  analysis,
  env,
  onChangeEnv,
  onResetEnv,
}: SimulationArenaProps) {
  const [stageTab, setStageTab] = useState<StageTab>("arena")
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("pinout")
  const [tick, setTick] = useState(0)
  const [copiedCode, setCopiedCode] = useState(false)
  const [serialLines, setSerialLines] = useState<string[]>([])
  const [targetAngleDeg, setTargetAngleDeg] = useState(65)

  // Continuous lightweight animation clock for radar sweep, rotors, and serial stream
  useEffect(() => {
    if (!env.isRunning) return
    const ms = env.speedMultiplier === 2 ? 120 : 220
    const interval = setInterval(() => {
      setTick((t) => (t + 1) % 10000)
    }, ms)
    return () => clearInterval(interval)
  }, [env.isRunning, env.speedMultiplier])

  // Sweep angle oscillation for radar mode
  const sweepAngle = useMemo(() => {
    if (simMode !== "radar") return env.servoAngleDeg
    const phase = (tick * 4) % 300
    const sweep = phase <= 150 ? 15 + phase : 165 - (phase - 150)
    return sweep
  }, [simMode, tick, env.servoAngleDeg])

  // Auto-relock timer when RFID door lock is unlocked
  useEffect(() => {
    if (env.rfidScanState !== "authorized") return
    const timer = setTimeout(() => {
      onChangeEnv((prev) => ({ ...prev, rfidScanState: "idle" }))
    }, 3200)
    return () => clearTimeout(timer)
  }, [env.rfidScanState, onChangeEnv])

  // Compute simulated real-time state outputs from environment & hardware present
  const hasMcu = components.some((c) => c.role === "brain")
  const hasDriver = components.some((c) => c.role === "driver")
  const hasMotors =
    components.some((c) => c.role === "actuator" || Boolean(c.spec.thrustGramsPerUnit)) &&
    (analysis.thrustToWeightRatio ?? 0) > 0
  const hasPower = components.some((c) => c.spec.isPowerSource)

  const simOutputs = useMemo(() => {
    const powered = env.isRunning && hasMcu
    const driverActive = powered && hasDriver

    if (simMode === "rover") {
      const obstacleTooClose = env.distanceCm < 25
      const obstacleWarn = env.distanceCm < 50
      const pwmPct = !driverActive ? 0 : obstacleTooClose ? 72 : obstacleWarn ? 58 : 88
      const motionLabel = !powered
        ? "MCU HALTED"
        : !hasDriver
          ? "NO MOTOR DRIVER (CHECK WARNING)"
          : obstacleTooClose
            ? "AVOIDING OBSTACLE · TURN RIGHT"
            : obstacleWarn
              ? "CAUTIOUS APPROACH"
              : "CRUISE FORWARD"
      return {
        pwmPct,
        relayOn: false,
        buzzerOn: powered && obstacleTooClose,
        motionLabel,
        alertActive: obstacleTooClose,
        readoutA: `${env.distanceCm} cm`,
        readoutB: `${pwmPct}% PWM`,
      }
    }

    if (simMode === "drone") {
      const ratio = hasMotors ? (analysis.thrustToWeightRatio ?? 0) : 0
      const activeThrottle = driverActive && hasMotors ? env.throttlePct : 0
      const effectiveLiftRatio = (activeThrottle / 100) * ratio
      const status = !powered
        ? "DISARMED"
        : !hasDriver
          ? "MISSING ESC STAGE"
          : !hasMotors
            ? "MISSING MOTORS (NO LIFT)"
            : activeThrottle < 15
              ? "IDLE SPIN"
              : effectiveLiftRatio >= 1.05
                ? "AIRBORNE / CLIMBING"
                : effectiveLiftRatio >= 0.9
                  ? "GROUND HOVER"
                  : "LOW THROTTLE (ON GROUND)"
      return {
        pwmPct: activeThrottle,
        relayOn: false,
        buzzerOn: powered && hasMotors && ratio < 1.3 && activeThrottle > 50,
        motionLabel: status,
        alertActive: !hasDriver || !hasMotors || ratio < 1.5,
        readoutA: `${Math.round(activeThrottle * 118)} RPM`,
        readoutB: `${ratio.toFixed(2)}:1 TWR`,
      }
    }

    if (simMode === "garden") {
      const needsWater = env.moisturePct < 35
      const pumpOn =
        env.relayOverride !== null ? env.relayOverride && powered && hasDriver : powered && hasDriver && needsWater
      return {
        pwmPct: pumpOn ? 100 : 0,
        relayOn: pumpOn,
        buzzerOn: powered && env.tempC > 42,
        motionLabel: !powered
          ? "PAUSED"
          : !hasDriver
            ? "RELAY MISSING"
            : pumpOn
              ? "PUMP ACTIVE · IRRIGATING"
              : "SOIL HYDRATED · IDLE",
        alertActive: needsWater && !hasDriver,
        readoutA: `${env.moisturePct}% Soil`,
        readoutB: `${env.tempC}°C`,
      }
    }

    if (simMode === "radar") {
      const deltaAngle = Math.abs(sweepAngle - targetAngleDeg)
      const inBeam = deltaAngle <= 14
      const closeTarget = inBeam && env.distanceCm < 45
      return {
        pwmPct: Math.round((sweepAngle / 180) * 100),
        relayOn: false,
        buzzerOn: powered && closeTarget,
        motionLabel: !powered
          ? "SCANNER PAUSED"
          : closeTarget
            ? `TARGET LOCKED AT ${targetAngleDeg}° (${env.distanceCm}cm)`
            : `SWEEPING ${sweepAngle}°`,
        alertActive: closeTarget,
        readoutA: `${sweepAngle}° Azimuth`,
        readoutB: inBeam ? `${env.distanceCm} cm Echo` : "Clear",
      }
    }

    if (simMode === "lock") {
      const unlocked = powered && hasDriver && env.rfidScanState === "authorized"
      const denied = powered && env.rfidScanState === "denied"
      return {
        pwmPct: unlocked ? 100 : 0,
        relayOn: unlocked,
        buzzerOn: denied || unlocked,
        motionLabel: !powered
          ? "SYSTEM STANDBY"
          : !hasDriver
            ? "RELAY MISSING"
            : unlocked
              ? "ACCESS GRANTED · SOLENOID UNLOCKED"
              : denied
                ? "UNKNOWN UID · ACCESS DENIED"
                : "LOCKED · READY TO SCAN RFID",
        alertActive: denied,
        readoutA: unlocked ? "UNLOCKED" : "SECURED",
        readoutB: env.rfidScanState === "authorized" ? "UID: A4 7E 21 C9" : env.rfidScanState === "denied" ? "UID: FF 02 88" : "13.56 MHz",
      }
    }

    // Custom / Safety mode
    const highGas = env.gasPpm > 450
    const relayOn =
      env.relayOverride !== null ? env.relayOverride && powered : powered && hasDriver && (highGas || env.moisturePct < 30)
    return {
      pwmPct: env.throttlePct,
      relayOn,
      buzzerOn: powered && highGas,
      motionLabel: !powered ? "SIMULATION PAUSED" : highGas ? "THRESHOLD TRIGGERED" : "LIVE I/O NORMAL",
      alertActive: highGas,
      readoutA: `${components.length} Modules`,
      readoutB: `${analysis.peakCurrentMa} mA Peak`,
    }
  }, [env, simMode, hasMcu, hasDriver, analysis.thrustToWeightRatio, analysis.peakCurrentMa, sweepAngle, targetAngleDeg, components.length])

  // Stream simulated serial monitor output cleanly every few ticks
  useEffect(() => {
    if (!env.isRunning) return
    if (tick % 4 !== 0) return
    const ts = new Date().toTimeString().slice(0, 8)
    let msg = `[${ts}] TELEMETRY | ${simOutputs.motionLabel} | ${simOutputs.readoutA} | ${simOutputs.readoutB}`
    if (!hasPower) msg = `[${ts}] WARN: Operating on USB power fallback — attach battery/adapter for standalone run`
    if (!hasMcu) msg = `[${ts}] ERR: No MCU/Flight Controller detected on bus!`
    setSerialLines((prev) => [...prev.slice(-18), msg])
  }, [tick, env.isRunning, simOutputs.motionLabel, simOutputs.readoutA, simOutputs.readoutB, hasPower, hasMcu])

  const pinoutRows = useMemo(
    () => generatePinoutConnections(simMode, components),
    [simMode, components]
  )

  const firmwareCode = useMemo(
    () => generateArduinoFirmware(projectTitle, simMode, components),
    [projectTitle, simMode, components]
  )

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(firmwareCode)
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="rounded-3xl border border-border/80 bg-card/90 backdrop-blur-xl shadow-2xl overflow-hidden">
      {/* ── Top Telemetry & Control Header ───────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 bg-secondary/30 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onChangeEnv((p) => ({ ...p, isRunning: !p.isRunning }))}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm transition-all cursor-pointer ${
              env.isRunning
                ? "bg-amber-500/20 border border-amber-500/50 text-amber-500 hover:bg-amber-500/30"
                : "bg-emerald-500 text-black hover:bg-emerald-400"
            }`}
          >
            {env.isRunning ? <Pause className="size-3.5" /> : <Play className="size-3.5 fill-current" />}
            <span>{env.isRunning ? "Pause Sim" : "Run Simulation"}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeEnv((p) => ({ ...p, speedMultiplier: p.speedMultiplier === 1 ? 2 : 1 }))}
            className="rounded-xl border border-border bg-background/80 px-2.5 py-2 font-mono text-[11px] font-bold text-foreground hover:bg-secondary transition-colors cursor-pointer"
            title="Toggle simulation clock speed"
          >
            {env.speedMultiplier}x CLK
          </button>

          <button
            type="button"
            onClick={onResetEnv}
            className="inline-flex items-center gap-1 rounded-xl border border-border bg-background/80 px-2.5 py-2 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            title="Reset simulator sensors to defaults"
          >
            <RotateCcw className="size-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>

        {/* Mode Switcher Tabs: Interactive Arena vs Live Circuit Topology */}
        <div className="flex items-center gap-1 rounded-xl border border-border bg-background/80 p-1">
          <button
            type="button"
            onClick={() => setStageTab("arena")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
              stageTab === "arena"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Gauge className="size-3.5" />
            <span>Physics &amp; Sensor Sim</span>
          </button>
          <button
            type="button"
            onClick={() => setStageTab("topology")}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
              stageTab === "topology"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Cable className="size-3.5" />
            <span>Wiring Bus Graph</span>
          </button>
        </div>

        {/* Live telemetry pill */}
        <div className="hidden xl:flex items-center gap-2 font-mono text-[11px]">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-bold ${
              simOutputs.alertActive
                ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                : env.isRunning
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                  : "border-border bg-background text-muted-foreground"
            }`}
          >
            <span className={`size-2 rounded-full ${env.isRunning ? "bg-emerald-400 animate-ping" : "bg-zinc-500"}`} />
            {simOutputs.motionLabel}
          </span>
        </div>
      </div>

      {/* ── Main Visual Stage ────────────────────────────────────────────────── */}
      {stageTab === "arena" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 border-b border-border/80">
          {/* Left 7 cols: Visual Interactive Simulator Canvas */}
          <div className="lg:col-span-7 relative min-h-[320px] bg-zinc-950 p-5 flex flex-col justify-between overflow-hidden">
            {/* Background oscilloscope grid */}
            <div
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  "linear-gradient(rgba(16,185,129,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(16,185,129,0.22) 1px, transparent 1px)",
                backgroundSize: "28px 28px",
              }}
            />

            {/* Top HUD bar */}
            <div className="relative z-10 flex items-center justify-between gap-2 text-[11px] font-mono">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                <Radio className={`size-3 ${env.isRunning ? "animate-pulse" : ""}`} />
                LIVE BENCH: {simMode.toUpperCase()}
              </span>
              <span className="text-zinc-400">
                {simOutputs.readoutA} · <strong className="text-cyan-300">{simOutputs.readoutB}</strong>
              </span>
            </div>

            {/* Project-Specific SVG Physics Canvas */}
            <div className="relative z-10 my-4 flex items-center justify-center">
              {simMode === "rover" && (
                <RoverCanvasSVG
                  distanceCm={env.distanceCm}
                  isRunning={env.isRunning}
                  pwmPct={simOutputs.pwmPct}
                  hasDriver={hasDriver}
                  tick={tick}
                />
              )}
              {simMode === "drone" && (
                <DroneCanvasSVG
                  throttlePct={hasMotors ? env.throttlePct : 0}
                  thrustRatio={hasMotors ? (analysis.thrustToWeightRatio ?? 0) : 0}
                  isRunning={env.isRunning && hasMcu && hasDriver && hasMotors}
                  pitchDeg={env.pitchDeg}
                  tick={tick}
                />
              )}
              {simMode === "garden" && (
                <GardenCanvasSVG
                  moisturePct={env.moisturePct}
                  tempC={env.tempC}
                  pumpOn={simOutputs.relayOn}
                  tick={tick}
                />
              )}
              {simMode === "radar" && (
                <RadarCanvasSVG
                  sweepAngle={sweepAngle}
                  targetAngle={targetAngleDeg}
                  distanceCm={env.distanceCm}
                  isRunning={env.isRunning && hasMcu}
                />
              )}
              {simMode === "lock" && (
                <LockCanvasSVG
                  rfidScanState={env.rfidScanState}
                  unlocked={simOutputs.relayOn}
                  hasDriver={hasDriver}
                />
              )}
              {simMode === "custom" && (
                <CustomBenchSVG
                  components={components}
                  env={env}
                  simOutputs={simOutputs}
                  isRunning={env.isRunning}
                />
              )}
            </div>

            {/* Bottom HUD Badges */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400 border-t border-white/10 pt-3">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <Zap className="size-3 text-amber-400" />
                  Peak: <strong className="text-white">{analysis.peakCurrentMa} mA</strong> ({analysis.peakPowerWatts}W)
                </span>
                <span className="flex items-center gap-1">
                  <BatteryCharging className="size-3 text-emerald-400" />
                  {analysis.estimatedRuntimeMins ? `~${analysis.estimatedRuntimeMins}m est` : "USB / External"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {simOutputs.buzzerOn && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/40 px-2 py-0.5 text-[10px] font-bold text-rose-300 animate-pulse">
                    <Volume2 className="size-3" /> BEEP ALERT
                  </span>
                )}
                {simOutputs.relayOn && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    RELAY ON
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right 5 cols: Interactive Sensor Sliders & Virtual Switches */}
          <div className="lg:col-span-5 bg-card/70 p-5 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l border-border/80">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
                <Activity className="size-3.5 text-emerald-500" />
                Live Environment &amp; Sensor Controls
              </h3>

              <div className="space-y-4">
                {(simMode === "rover" || simMode === "radar" || simMode === "custom") && (
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-foreground">Obstacle Distance (HC-SR04 / ToF)</span>
                      <span className="font-mono font-bold text-cyan-400">{env.distanceCm} cm</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Obstacle Distance in centimeters"
                      min={5}
                      max={150}
                      value={env.distanceCm}
                      onChange={(e) => onChangeEnv((p) => ({ ...p, distanceCm: Number(e.target.value) }))}
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-muted-foreground mt-0.5">
                      <span>5 cm (Trigger Avoid)</span>
                      <span>25 cm Threshold</span>
                      <span>150 cm Clear</span>
                    </div>
                  </div>
                )}

                {simMode === "radar" && (
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-foreground">Virtual Target Azimuth Angle</span>
                      <span className="font-mono font-bold text-emerald-400">{targetAngleDeg}°</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Radar Target Angle"
                      min={15}
                      max={165}
                      value={targetAngleDeg}
                      onChange={(e) => setTargetAngleDeg(Number(e.target.value))}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </div>
                )}

                {simMode === "drone" && (
                  <>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-foreground">Throttle Stick (ESC PWM)</span>
                        <span className="font-mono font-bold text-sky-400">{env.throttlePct}%</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Drone Throttle Percentage"
                        min={0}
                        max={100}
                        value={env.throttlePct}
                        onChange={(e) => onChangeEnv((p) => ({ ...p, throttlePct: Number(e.target.value) }))}
                        className="w-full accent-sky-400 cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-foreground">IMU Pitch Tilt Angle</span>
                        <span className="font-mono font-bold text-amber-400">{env.pitchDeg}°</span>
                      </div>
                      <input
                        type="range"
                        aria-label="IMU Pitch Angle"
                        min={-25}
                        max={25}
                        value={env.pitchDeg}
                        onChange={(e) => onChangeEnv((p) => ({ ...p, pitchDeg: Number(e.target.value) }))}
                        className="w-full accent-amber-400 cursor-pointer"
                      />
                    </div>
                  </>
                )}

                {(simMode === "garden" || simMode === "custom") && (
                  <>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-foreground">Soil Moisture Level</span>
                        <span className="font-mono font-bold text-emerald-400">{env.moisturePct}%</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Soil Moisture Percentage"
                        min={5}
                        max={95}
                        value={env.moisturePct}
                        onChange={(e) => onChangeEnv((p) => ({ ...p, moisturePct: Number(e.target.value) }))}
                        className="w-full accent-emerald-400 cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] text-muted-foreground mt-0.5">
                        <span>Dry (&lt;35% Pump ON)</span>
                        <span>Wet (&gt;35% Pump IDLE)</span>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-foreground">Ambient Temperature (DHT)</span>
                        <span className="font-mono font-bold text-amber-400">{env.tempC}°C</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Ambient Temperature Celsius"
                        min={15}
                        max={48}
                        value={env.tempC}
                        onChange={(e) => onChangeEnv((p) => ({ ...p, tempC: Number(e.target.value) }))}
                        className="w-full accent-amber-400 cursor-pointer"
                      />
                    </div>
                  </>
                )}

                {simMode === "lock" && (
                  <div className="space-y-2.5">
                    <span className="text-xs font-medium text-foreground block">
                      Tap Virtual 13.56MHz RFID Keycard on RC522 Reader:
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onChangeEnv((p) => ({ ...p, rfidScanState: "authorized" }))}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/50 hover:bg-emerald-500/30 py-2.5 px-3 text-xs font-bold text-emerald-300 transition-all cursor-pointer"
                      >
                        <KeyRound className="size-3.5" />
                        <span>Scan Master Card</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeEnv((p) => ({ ...p, rfidScanState: "denied" }))}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40 hover:bg-rose-500/25 py-2.5 px-3 text-xs font-bold text-rose-300 transition-all cursor-pointer"
                      >
                        <AlertTriangle className="size-3.5" />
                        <span>Scan Unknown Tag</span>
                      </button>
                    </div>
                  </div>
                )}

                {simMode === "custom" && (
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-medium text-foreground">Gas / Smoke Sensor (MQ-2)</span>
                      <span className="font-mono font-bold text-rose-400">{env.gasPpm} PPM</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Gas Sensor PPM"
                      min={100}
                      max={900}
                      step={10}
                      value={env.gasPpm}
                      onChange={(e) => onChangeEnv((p) => ({ ...p, gasPpm: Number(e.target.value) }))}
                      className="w-full accent-rose-400 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Quick Output Status Box */}
            <div className="rounded-2xl border border-border/80 bg-secondary/40 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">MCU Status:</span>
                <span className={hasMcu ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>
                  {hasMcu ? "ONLINE · 115200 BAUD" : "NO MCU ATTACHED"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">Output Stage:</span>
                <span className="text-foreground font-bold">{simOutputs.readoutB}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">All-Up Mass:</span>
                <span className="text-foreground font-bold">{analysis.totalWeightGrams}g</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ── Interactive Circuit Bus Graph Tab ──────────────────────────────── */
        <div className="p-5 sm:p-6 bg-zinc-950 border-b border-border/80 relative overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider">
              Live Signal &amp; Power Bus Topology ({components.length} Nodes)
            </span>
            <span className="text-[11px] text-zinc-400 font-mono">
              Green/Cyan = Signal Bus · Amber = Power Rail
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 relative">
            {/* Group nodes logically into 4 bus stages */}
            {[
              {
                stage: "01 · Power Stage",
                roles: ["power"] as const,
                busLabel: "Battery / Buck 5V-12V",
                borderClass: "border-lime-500/40 bg-lime-500/5",
              },
              {
                stage: "02 · MCU / Brain",
                roles: ["brain"] as const,
                busLabel: "GPIO / I2C / SPI / UART",
                borderClass: "border-emerald-500/40 bg-emerald-500/5",
              },
              {
                stage: "03 · Sensors & UI",
                roles: ["sensor", "display"] as const,
                busLabel: "Input + OLED Telemetry",
                borderClass: "border-cyan-500/40 bg-cyan-500/5",
              },
              {
                stage: "04 · Drivers & Motors",
                roles: ["driver", "actuator"] as const,
                busLabel: "PWM / Relay Load",
                borderClass: "border-amber-500/40 bg-amber-500/5",
              },
            ].map((col) => {
              const itemsInStage = components.filter((c) =>
                (col.roles as readonly string[]).includes(c.role)
              )
              return (
                <div
                  key={col.stage}
                  className={`rounded-2xl border p-3.5 flex flex-col gap-2 ${col.borderClass}`}
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-[11px] font-bold text-white uppercase tracking-wider">
                      {col.stage}
                    </span>
                    <span className={`size-2 rounded-full ${itemsInStage.length > 0 && env.isRunning ? "bg-emerald-400 animate-ping" : "bg-zinc-600"}`} />
                  </div>
                  <span className="text-[10px] font-mono text-zinc-400">{col.busLabel}</span>

                  {itemsInStage.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/15 p-3 text-center text-[11px] text-zinc-500">
                      Empty stage — add a component below
                    </div>
                  ) : (
                    <div className="space-y-2 mt-1">
                      {itemsInStage.map((item) => (
                        <div
                          key={item.instanceId}
                          className="rounded-xl border border-white/10 bg-black/60 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-bold text-white truncate">{item.product.name}</span>
                            <span className="font-mono text-[10px] text-emerald-400 shrink-0">
                              x{item.qty}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-mono text-zinc-400">
                            <span>{item.spec.voltageLabel}</span>
                            <span>·</span>
                            <span>{item.spec.interfaces[0]}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Bottom Bench Drawer: Pinout | Firmware Code | Serial Console ───── */}
      <div>
        <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-secondary/20 px-4 py-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDrawerTab("pinout")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                drawerTab === "pinout" ? "bg-card text-foreground shadow-xs border border-border" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Cable className="size-3.5 text-cyan-400" />
              <span>Pinout Table ({pinoutRows.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab("code")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                drawerTab === "code" ? "bg-card text-foreground shadow-xs border border-border" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileCode2 className="size-3.5 text-emerald-400" />
              <span>Starter Sketch (.ino)</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab("serial")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                drawerTab === "serial" ? "bg-card text-foreground shadow-xs border border-border" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Terminal className="size-3.5 text-amber-400" />
              <span>Serial Monitor</span>
            </button>
          </div>

          {drawerTab === "code" && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-secondary cursor-pointer"
            >
              {copiedCode ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
              <span>{copiedCode ? "Copied!" : "Copy Code"}</span>
            </button>
          )}
        </div>

        <div className="max-h-56 overflow-y-auto p-4 bg-black/40 text-xs">
          {drawerTab === "pinout" && (
            pinoutRows.length === 0 ? (
              <p className="text-muted-foreground text-center py-4">
                Attach a microcontroller and sensors/drivers below to generate exact pin connections.
              </p>
            ) : (
              <table className="w-full text-left font-mono text-[11px]">
                <thead className="text-muted-foreground border-b border-border/60 uppercase text-[10px]">
                  <tr>
                    <th className="py-1.5 pr-3">Source</th>
                    <th className="py-1.5 pr-3">Pin</th>
                    <th className="py-1.5 pr-3">Target</th>
                    <th className="py-1.5 pr-3">Pin</th>
                    <th className="py-1.5 pr-3">Bus</th>
                    <th className="py-1.5">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/30">
                  {pinoutRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-white/5">
                      <td className="py-1.5 pr-3 font-semibold text-foreground">{row.fromModule}</td>
                      <td className="py-1.5 pr-3 text-emerald-400">{row.fromPin}</td>
                      <td className="py-1.5 pr-3 text-foreground">{row.toModule}</td>
                      <td className="py-1.5 pr-3 text-cyan-400">{row.toPin}</td>
                      <td className="py-1.5 pr-3">
                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-bold">
                          {row.bus}
                        </span>
                      </td>
                      <td className="py-1.5 text-muted-foreground">
                        <span className="text-foreground">{row.voltage}</span> · {row.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {drawerTab === "code" && (
            <pre className="font-mono text-[11px] leading-relaxed text-emerald-300/90 whitespace-pre-wrap">
              {firmwareCode}
            </pre>
          )}

          {drawerTab === "serial" && (
            <div className="font-mono text-[11px] space-y-1 text-zinc-300">
              {serialLines.length === 0 ? (
                <div className="text-zinc-500">
                  Press &ldquo;Run Simulation&rdquo; to stream live 115200 baud telemetry packets...
                </div>
              ) : (
                serialLines.map((line, i) => (
                  <div key={i} className="border-b border-white/5 pb-0.5">
                    {line}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Mode-Specific Interactive SVG Visualizers ────────────────────────────────

function RoverCanvasSVG({
  distanceCm,
  isRunning,
  pwmPct,
  hasDriver,
  tick,
}: {
  distanceCm: number
  isRunning: boolean
  pwmPct: number
  hasDriver: boolean
  tick: number
}) {
  const blocked = distanceCm < 25
  const wheelOffset = isRunning && hasDriver ? (tick % 4) * 3 : 0
  // Map distance 5..150 -> obstacle X offset 195..320
  const obstacleX = Math.min(320, Math.max(195, 185 + distanceCm * 0.9))

  return (
    <svg viewBox="0 0 380 175" className="w-full max-w-md h-44 select-none">
      {/* Ground track */}
      <line x1="15" y1="152" x2="365" y2="152" stroke="#27272a" strokeWidth="2" />
      <line
        x1="15"
        y1="152"
        x2="365"
        y2="152"
        stroke="#10b981"
        strokeWidth="1.5"
        strokeDasharray="8 8"
        strokeDashoffset={blocked ? wheelOffset : -wheelOffset * 2}
        opacity="0.55"
      />

      {/* Rover body */}
      <g transform={`translate(${blocked && isRunning ? 36 : 42}, 52)`}>
        {/* 4 wheels */}
        <rect x="8" y="-10" width="28" height="10" rx="3" fill="#18181b" stroke="#34d399" strokeWidth="1.5" />
        <rect x="74" y="-10" width="28" height="10" rx="3" fill="#18181b" stroke="#34d399" strokeWidth="1.5" />
        <rect x="8" y="68" width="28" height="12" rx="3" fill="#18181b" stroke="#34d399" strokeWidth="1.5" />
        <rect x="74" y="68" width="28" height="12" rx="3" fill="#18181b" stroke="#34d399" strokeWidth="1.5" />

        {/* Chassis deck */}
        <rect x="0" y="0" width="110" height="68" rx="12" fill="#064e3b" stroke="#10b981" strokeWidth="2" />
        <text x="12" y="22" fill="#a7f3d0" fontSize="9" fontFamily="monospace" fontWeight="bold">
          4WD ROVER
        </text>
        <text x="12" y="36" fill="#6ee7b7" fontSize="8" fontFamily="monospace">
          PWM: {pwmPct}%
        </text>
        <text x="12" y="50" fill={hasDriver ? "#34d399" : "#f43f5e"} fontSize="8" fontFamily="monospace">
          {hasDriver ? "L298N ACTIVE" : "NO DRIVER"}
        </text>

        {/* Ultrasonic Eyes Front */}
        <rect x="104" y="16" width="12" height="36" rx="3" fill="#0e7490" stroke="#22d3ee" strokeWidth="1.5" />
        <circle cx="110" cy="25" r="3.5" fill="#cffafe" />
        <circle cx="110" cy="43" r="3.5" fill="#cffafe" />
      </g>

      {/* Sonar Pulse Cones */}
      {isRunning && (
        <g opacity="0.85">
          <path
            d={`M 164 76 L ${obstacleX - 6} 50 M 164 96 L ${obstacleX - 6} 122`}
            stroke={blocked ? "#f43f5e" : "#22d3ee"}
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx={164 + ((tick * 12) % Math.max(20, obstacleX - 170))}
            cy="86"
            r="4"
            fill={blocked ? "#f43f5e" : "#22d3ee"}
          />
        </g>
      )}

      {/* Movable Obstacle Block */}
      <g transform={`translate(${obstacleX}, 40)`}>
        <rect
          x="0"
          y="0"
          width="32"
          height="95"
          rx="6"
          fill={blocked ? "#4c0519" : "#1e293b"}
          stroke={blocked ? "#fb7185" : "#475569"}
          strokeWidth="2"
        />
        <text x="16" y="45" textAnchor="middle" fill="#fff" fontSize="9" fontFamily="monospace" fontWeight="bold">
          {distanceCm}
        </text>
        <text x="16" y="57" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="monospace">
          cm
        </text>
      </g>
    </svg>
  )
}

function DroneCanvasSVG({
  throttlePct,
  thrustRatio,
  isRunning,
  pitchDeg,
  tick,
}: {
  throttlePct: number
  thrustRatio: number
  isRunning: boolean
  pitchDeg: number
  tick: number
}) {
  const spinScale = isRunning && throttlePct > 0 ? 0.35 + ((tick * Math.max(1, Math.round(throttlePct / 20))) % 2) * 0.65 : 1
  const liftY = isRunning && throttlePct > 35 && thrustRatio >= 1.1 ? Math.min(24, (throttlePct - 35) * 0.35) : 0

  return (
    <svg viewBox="0 0 380 175" className="w-full max-w-md h-44 select-none">
      {/* Ground line */}
      <line x1="30" y1="152" x2="350" y2="152" stroke="#334155" strokeWidth="2" strokeDasharray="6 6" />
      <text x="35" y="166" fill="#64748b" fontSize="9" fontFamily="monospace">
        GROUND REF (ALTITUDE +{Math.round(liftY * 0.4)}m)
      </text>

      <g transform={`translate(190, ${108 - liftY}) rotate(${pitchDeg * 0.4})`}>
        {/* Carbon Frame Arms */}
        <line x1="-88" y1="-22" x2="88" y2="22" stroke="#38bdf8" strokeWidth="5" strokeLinecap="round" />
        <line x1="-88" y1="22" x2="88" y2="-22" stroke="#38bdf8" strokeWidth="5" strokeLinecap="round" />
        {/* Hub */}
        <rect x="-26" y="-14" width="52" height="28" rx="8" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
        <text x="0" y="3" textAnchor="middle" fill="#7dd3fc" fontSize="8" fontFamily="monospace" fontWeight="bold">
          F550 FC
        </text>

        {/* 4 Motors & Spinning Props */}
        {[
          { x: -88, y: -22 },
          { x: 88, y: -22 },
          { x: -88, y: 22 },
          { x: 88, y: 22 },
        ].map((m, idx) => (
          <g key={idx} transform={`translate(${m.x}, ${m.y})`}>
            <circle cx="0" cy="0" r="8" fill="#1e293b" stroke="#fbbf24" strokeWidth="1.5" />
            <ellipse
              cx="0"
              cy="0"
              rx={34 * spinScale}
              ry="4"
              fill={throttlePct > 10 && isRunning ? "rgba(56,189,248,0.45)" : "rgba(148,163,184,0.3)"}
              stroke="#38bdf8"
              strokeWidth="1.2"
            />
          </g>
        ))}
      </g>
    </svg>
  )
}

function GardenCanvasSVG({
  moisturePct,
  tempC,
  pumpOn,
  tick,
}: {
  moisturePct: number
  tempC: number
  pumpOn: boolean
  tick: number
}) {
  const dropY = (tick * 12) % 38

  return (
    <svg viewBox="0 0 380 175" className="w-full max-w-md h-44 select-none">
      {/* Water Pump Module Left */}
      <g transform="translate(24, 92)">
        <rect x="0" y="0" width="76" height="54" rx="10" fill={pumpOn ? "#064e3b" : "#1e293b"} stroke={pumpOn ? "#10b981" : "#475569"} strokeWidth="2" />
        <text x="38" y="24" textAnchor="middle" fill="#e2e8f0" fontSize="9" fontFamily="monospace" fontWeight="bold">
          WATER PUMP
        </text>
        <text x="38" y="38" textAnchor="middle" fill={pumpOn ? "#34d399" : "#94a3b8"} fontSize="8" fontFamily="monospace">
          {pumpOn ? "120 L/H ON" : "RELAY IDLE"}
        </text>
      </g>

      {/* Silicone Irrigation Tube */}
      <path
        d="M 100 105 C 125 40, 175 40, 195 70"
        fill="none"
        stroke={pumpOn ? "#22d3ee" : "#334155"}
        strokeWidth="4"
        strokeDasharray={pumpOn ? "6 4" : undefined}
      />

      {/* Water Droplets when active */}
      {pumpOn && (
        <g>
          <circle cx="195" cy={72 + dropY} r="3.5" fill="#22d3ee" />
          <circle cx="203" cy={78 + ((dropY + 18) % 38)} r="3" fill="#67e8f9" />
        </g>
      )}

      {/* Terracotta Pot & Plant Center */}
      <g transform="translate(155, 84)">
        <path d="M 10 28 L 78 28 L 68 78 L 20 78 Z" fill="#7c2d12" stroke="#ea580c" strokeWidth="1.5" />
        {/* Stem & Leaves */}
        <path d="M 44 28 L 44 0" stroke="#22c55e" strokeWidth="3" />
        <ellipse cx="32" cy="8" rx="12" ry="6" transform="rotate(-20 32 8)" fill="#16a34a" />
        <ellipse cx="56" cy="4" rx="12" ry="6" transform="rotate(20 56 4)" fill="#22c55e" />
        {/* Soil Sensor Probe */}
        <rect x="60" y="14" width="6" height="26" fill="#0ea5e9" />
      </g>

      {/* OLED Live Display Box Right */}
      <g transform="translate(262, 42)">
        <rect x="0" y="0" width="102" height="72" rx="8" fill="#09090b" stroke="#22d3ee" strokeWidth="2" />
        <text x="10" y="18" fill="#22d3ee" fontSize="8" fontFamily="monospace" fontWeight="bold">
          OLED 128x64 I2C
        </text>
        <text x="10" y="34" fill="#e2e8f0" fontSize="9" fontFamily="monospace">
          MOIST: {moisturePct}%
        </text>
        <text x="10" y="48" fill="#fbbf24" fontSize="9" fontFamily="monospace">
          TEMP : {tempC} C
        </text>
        <text x="10" y="62" fill={pumpOn ? "#34d399" : "#94a3b8"} fontSize="8" fontFamily="monospace">
          VALVE: {pumpOn ? "OPEN" : "CLOSED"}
        </text>
      </g>
    </svg>
  )
}

function RadarCanvasSVG({
  sweepAngle,
  targetAngle,
  distanceCm,
  isRunning,
}: {
  sweepAngle: number
  targetAngle: number
  distanceCm: number
  isRunning: boolean
}) {
  const cx = 190
  const cy = 152
  const maxR = 122
  const sweepRad = (sweepAngle * Math.PI) / 180
  const sweepX = cx + Math.cos(Math.PI - sweepRad) * maxR
  const sweepY = cy - Math.sin(Math.PI - sweepRad) * maxR

  const targetRad = (targetAngle * Math.PI) / 180
  const normDist = Math.min(1, Math.max(0.1, distanceCm / 150))
  const targetR = normDist * maxR
  const targetX = cx + Math.cos(Math.PI - targetRad) * targetR
  const targetY = cy - Math.sin(Math.PI - targetRad) * targetR
  const detected = Math.abs(sweepAngle - targetAngle) < 16

  return (
    <svg viewBox="0 0 380 175" className="w-full max-w-md h-44 select-none">
      {/* Semicircle Range Rings */}
      {[0.33, 0.66, 1].map((scale, i) => (
        <path
          key={i}
          d={`M ${cx - maxR * scale} ${cy} A ${maxR * scale} ${maxR * scale} 0 0 1 ${cx + maxR * scale} ${cy}`}
          fill="none"
          stroke="#10b981"
          strokeWidth="1"
          opacity="0.35"
        />
      ))}
      <line x1={cx - maxR} y1={cy} x2={cx + maxR} y2={cy} stroke="#10b981" strokeWidth="1.5" opacity="0.5" />
      <line x1={cx} y1={cy} x2={cx} y2={cy - maxR} stroke="#10b981" strokeWidth="1" strokeDasharray="3 3" opacity="0.3" />

      {/* Sweep Beam */}
      {isRunning && (
        <line
          x1={cx}
          y1={cy}
          x2={sweepX}
          y2={sweepY}
          stroke="#34d399"
          strokeWidth="2.5"
          style={{ filter: "drop-shadow(0 0 6px rgba(52, 211, 153, 0.8))" }}
        />
      )}

      {/* Virtual Obstacle Target Blip */}
      <circle
        cx={targetX}
        cy={targetY}
        r={detected ? 7 : 5}
        fill={detected ? "#f43f5e" : "#22d3ee"}
        opacity={detected ? 1 : 0.45}
      />
      <text x={targetX + 10} y={targetY + 3} fill={detected ? "#fda4af" : "#67e8f9"} fontSize="8.5" fontFamily="monospace">
        {distanceCm}cm @ {targetAngle}°
      </text>

      {/* SG90 Servo Hub */}
      <circle cx={cx} cy={cy} r="7" fill="#065f46" stroke="#34d399" strokeWidth="2" />
    </svg>
  )
}

function LockCanvasSVG({
  rfidScanState,
  unlocked,
  hasDriver,
}: {
  rfidScanState: "idle" | "authorized" | "denied"
  unlocked: boolean
  hasDriver: boolean
}) {
  return (
    <svg viewBox="0 0 380 175" className="w-full max-w-md h-44 select-none">
      {/* RC522 Reader Module Left */}
      <g transform="translate(36, 44)">
        <rect x="0" y="0" width="90" height="88" rx="10" fill="#172554" stroke="#3b82f6" strokeWidth="2" />
        <rect x="16" y="16" width="58" height="42" rx="4" fill="none" stroke="#60a5fa" strokeWidth="1.5" strokeDasharray="4 2" />
        <text x="45" y="40" textAnchor="middle" fill="#93c5fd" fontSize="9" fontFamily="monospace" fontWeight="bold">
          RC522
        </text>
        <text x="45" y="74" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="monospace">
          13.56MHz SPI
        </text>
      </g>

      {/* Signal link line */}
      <line
        x1="126"
        y1="88"
        x2="218"
        y2="88"
        stroke={unlocked ? "#10b981" : rfidScanState === "denied" ? "#f43f5e" : "#475569"}
        strokeWidth="3"
        strokeDasharray="6 4"
      />

      {/* 12V Solenoid Lock Actuator Right */}
      <g transform="translate(218, 44)">
        <rect
          x="0"
          y="0"
          width="110"
          height="88"
          rx="10"
          fill={unlocked ? "#064e3b" : rfidScanState === "denied" ? "#4c0519" : "#18181b"}
          stroke={unlocked ? "#10b981" : rfidScanState === "denied" ? "#fb7185" : "#64748b"}
          strokeWidth="2"
        />
        {/* Moving Solenoid Bolt */}
        <rect
          x={unlocked ? "84" : "106"}
          y="34"
          width="30"
          height="20"
          rx="3"
          fill={unlocked ? "#34d399" : "#e2e8f0"}
        />
        <text x="48" y="34" textAnchor="middle" fill="#fff" fontSize="10" fontFamily="monospace" fontWeight="bold">
          {unlocked ? "UNLOCKED" : "LOCKED"}
        </text>
        <text x="48" y="52" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="monospace">
          {hasDriver ? "12V Solenoid + Relay" : "Needs 5V Relay"}
        </text>
      </g>
    </svg>
  )
}

function CustomBenchSVG({
  components,
  env,
  simOutputs,
  isRunning,
}: {
  components: ResolvedBuildComponent[]
  env: SimulationEnvironment
  simOutputs: { relayOn: boolean; buzzerOn: boolean }
  isRunning: boolean
}) {
  const mcu = components.find((c) => c.role === "brain")
  const sensors = components.filter((c) => c.role === "sensor").slice(0, 3)
  const actuators = components.filter((c) => c.role === "actuator" || c.role === "driver").slice(0, 3)

  return (
    <div className="w-full max-w-md flex flex-col gap-3">
      {/* MCU Hub Box */}
      <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <Cpu className={`size-5 text-emerald-400 shrink-0 ${isRunning ? "animate-pulse" : ""}`} />
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">
              {mcu ? mcu.product.name : "No MCU Selected"}
            </div>
            <div className="text-[10px] font-mono text-emerald-300">
              {mcu ? mcu.spec.interfaces.slice(0, 3).join(" · ") : "Add Arduino / ESP32 below"}
            </div>
          </div>
        </div>
        <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300 shrink-0">
          {isRunning ? "RUN" : "IDLE"}
        </span>
      </div>

      {/* Sensors -> Actuators live bus row */}
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-3 space-y-1.5">
          <span className="text-[10px] font-mono uppercase text-cyan-300 font-bold block">
            Input Readings ({sensors.length})
          </span>
          <div className="font-mono text-[11px] text-zinc-300">Dist: {env.distanceCm} cm</div>
          <div className="font-mono text-[11px] text-zinc-300">Soil: {env.moisturePct}% · {env.tempC}°C</div>
          <div className="font-mono text-[11px] text-zinc-300">Gas: {env.gasPpm} PPM</div>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 space-y-1.5">
          <span className="text-[10px] font-mono uppercase text-amber-300 font-bold block">
            Outputs ({actuators.length})
          </span>
          <div className="font-mono text-[11px] text-zinc-300">
            Relay/Load: <strong className={simOutputs.relayOn ? "text-emerald-400" : "text-zinc-400"}>{simOutputs.relayOn ? "ACTIVE" : "OFF"}</strong>
          </div>
          <div className="font-mono text-[11px] text-zinc-300">
            Alarm: <strong className={simOutputs.buzzerOn ? "text-rose-400" : "text-zinc-400"}>{simOutputs.buzzerOn ? "ON" : "QUIET"}</strong>
          </div>
          <div className="font-mono text-[11px] text-zinc-300">Parts: {components.length} active</div>
        </div>
      </div>
    </div>
  )
}
