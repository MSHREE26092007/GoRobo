"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Battery,
  CheckCircle2,
  Cpu,
  Eye,
  Play,
  Radio,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Sliders,
  Sparkles,
  Zap,
} from "lucide-react";
import { useCatalog } from "@/components/catalog-context";
import { useCart } from "@/components/cart-context";
import { useFlyToCartTrigger } from "@/components/motion/FlyToCartContext";
import { formatINR, type Product } from "@/lib/products";
import {
  SIMULATOR_PRESETS,
  type ResolvedBuildComponent,
  type SlotRole,
  analyzeProjectBuild,
  buildProjectFromPreset,
  inferComponentSpec,
} from "@/lib/project-simulator";
import { CatalogPartPickerModal } from "@/components/simulator/CatalogPartPickerModal";
import { AstraTiltCard } from "./AstraTiltCard";

const HOMEPAGE_PRESETS = SIMULATOR_PRESETS.filter((p) => p.id !== "custom-sandbox");

const STAGE_SLOTS: {
  key: "brain" | "sensor" | "driver" | "actuator" | "power";
  stageNum: string;
  glow: "emerald" | "cyan" | "amber" | "violet" | "sky";
  busLabel: string;
  icon: React.ReactNode;
}[] = [
  { key: "brain", stageNum: "01", glow: "emerald", busLabel: "MCU / Bus Master", icon: <Cpu className="size-5 text-emerald-400" /> },
  { key: "sensor", stageNum: "02", glow: "cyan", busLabel: "Input Telemetry", icon: <Eye className="size-5 text-cyan-400" /> },
  { key: "driver", stageNum: "03", glow: "amber", busLabel: "Driver / Relay", icon: <Zap className="size-5 text-amber-400" /> },
  { key: "actuator", stageNum: "04", glow: "violet", busLabel: "Motion / Load", icon: <Activity className="size-5 text-purple-400" /> },
  { key: "power", stageNum: "05", glow: "sky", busLabel: "Energy & Buck", icon: <Battery className="size-5 text-emerald-400" /> },
];

export function RoboticsStackSimulator() {
  const router = useRouter();
  const { items: catalogItems, setActiveCategory } = useCatalog();
  const { addItem } = useCart();
  const triggerFlyToCart = useFlyToCartTrigger();

  const [selectedPresetId, setSelectedPresetId] = useState<string>(HOMEPAGE_PRESETS[0].id);
  const [activeStageKey, setActiveStageKey] = useState<"brain" | "sensor" | "driver" | "actuator" | "power">("brain");
  const [isPulsing, setIsPulsing] = useState<boolean>(false);
  const [simSensorVal, setSimSensorVal] = useState<number>(32);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [customOverrides, setCustomOverrides] = useState<Record<string, Product>>({});
  const [swapPicker, setSwapPicker] = useState<{
    isOpen: boolean;
    slotKey: SlotRole | null;
    instanceId: string | null;
    category: string | null;
    title: string;
  }>({ isOpen: false, slotKey: null, instanceId: null, category: null, title: "" });

  const containerRef = useRef<HTMLDivElement | null>(null);

  const currentPreset = useMemo(
    () => HOMEPAGE_PRESETS.find((p) => p.id === selectedPresetId) ?? HOMEPAGE_PRESETS[0],
    [selectedPresetId]
  );

  // Resolve full preset kit cleanly against real store catalog items + apply user swaps
  const resolvedKit = useMemo<ResolvedBuildComponent[]>(() => {
    const base = buildProjectFromPreset(currentPreset, catalogItems);
    return base.map((item) => {
      const overrideKey = `${selectedPresetId}:${item.instanceId}`;
      const swapped = customOverrides[overrideKey];
      if (!swapped) return item;
      return {
        ...item,
        product: swapped,
        spec: inferComponentSpec(swapped, item.role),
      };
    });
  }, [currentPreset, catalogItems, selectedPresetId, customOverrides]);

  // Pick one representative card for each of the 5 core stack stages
  const stageNodes = useMemo(() => {
    return STAGE_SLOTS.map((stage) => {
      const match =
        resolvedKit.find((c) => c.role === stage.key) ||
        (stage.key === "actuator" ? resolvedKit.find((c) => c.role === "display") : undefined) ||
        resolvedKit[0];
      return {
        ...stage,
        component: match,
      };
    });
  }, [resolvedKit]);

  const activeStage = stageNodes.find((s) => s.key === activeStageKey) || stageNodes[0];
  const activeComponent = activeStage?.component;

  const analysis = useMemo(
    () => analyzeProjectBuild(resolvedKit, currentPreset.simMode),
    [resolvedKit, currentPreset.simMode]
  );

  const inStockKit = useMemo(
    () => resolvedKit.filter((c) => c.product.inStock && c.qty > 0),
    [resolvedKit]
  );

  const missingKitParts = useMemo(
    () => resolvedKit.filter((c) => !c.product.inStock && c.qty > 0),
    [resolvedKit]
  );
  const isIncompleteKit = missingKitParts.length > 0 || inStockKit.length === 0;

  // Interactive simulated response pill right inside homepage simulator
  const liveResponseLabel = useMemo(() => {
    if (currentPreset.simMode === "drone") {
      const twr = analysis.thrustToWeightRatio ?? 1.5;
      return simSensorVal >= 45
        ? `Throttle ${simSensorVal}% · Hover/Climb Ready (${twr}:1 TWR)`
        : `Throttle ${simSensorVal}% · Ground Idle Spin`;
    }
    if (currentPreset.simMode === "garden") {
      return simSensorVal < 35
        ? `Soil ${simSensorVal}% (Dry) ➔ Relay ON · Water Pump Irrigating`
        : `Soil ${simSensorVal}% (Wet) ➔ Relay OFF · Standby`;
    }
    if (currentPreset.simMode === "lock") {
      return simSensorVal >= 50
        ? "Authorized RFID UID Match ➔ Relay Latched · 12V Solenoid Unlocked"
        : "Standby ➔ Tap Card on RC522 Reader to Unlock";
    }
    return simSensorVal < 25
      ? `Object at ${simSensorVal}cm ➔ Avoiding Obstacle · L298N Turning Right`
      : `Path Clear (${simSensorVal}cm) ➔ Cruise Forward · PWM 85%`;
  }, [currentPreset.simMode, simSensorVal, analysis.thrustToWeightRatio]);

  useEffect(() => {
    setSimSensorVal(currentPreset.simMode === "garden" ? 26 : currentPreset.simMode === "drone" ? 62 : 32);
  }, [currentPreset.id, currentPreset.simMode]);

  const triggerSignalPulse = () => {
    setIsPulsing(true);
    setTimeout(() => setIsPulsing(false), 2200);
  };

  const handleAddKitToCart = (e: React.MouseEvent<HTMLElement>) => {
    if (isIncompleteKit) {
      setCartNotice(
        missingKitParts.length > 0
          ? `${missingKitParts.length} kit component(s) are out of stock — swap those parts before adding the kit.`
          : "No kit components are available."
      );
      setTimeout(() => setCartNotice(null), 4000);
      return;
    }
    let totalUnits = 0;
    for (const c of inStockKit) {
      addItem(c.product, c.qty);
      totalUnits += c.qty;
    }
    triggerFlyToCart(containerRef.current || e.currentTarget, inStockKit[0]?.product.image, e.currentTarget, totalUnits);
    setCartNotice(`Added ${totalUnits} parts (${formatINR(analysis.totalCost)}) to cart!`);
    setTimeout(() => setCartNotice(null), 3500);
  };

  const handleBuyKitNow = (e: React.MouseEvent<HTMLElement>) => {
    if (isIncompleteKit) {
      setCartNotice(
        missingKitParts.length > 0
          ? `${missingKitParts.length} kit component(s) are out of stock — swap those parts first.`
          : "No kit components are available."
      );
      setTimeout(() => setCartNotice(null), 4000);
      return;
    }
    for (const c of inStockKit) {
      addItem(c.product, c.qty);
    }
    triggerFlyToCart(containerRef.current || e.currentTarget, inStockKit[0]?.product.image, e.currentTarget, inStockKit.reduce((n, c) => n + c.qty, 0));
    router.push("/cart");
  };

  const handleFilterByCategory = (category: string) => {
    setActiveCategory(category);
    const el = document.getElementById("catalog-section");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div
      ref={containerRef}
      className="relative overflow-hidden rounded-3xl border border-border/80 bg-card/95 p-6 sm:p-8 backdrop-blur-xl shadow-2xl"
    >
      {/* Decorative ambient glowing orbs */}
      <div className="pointer-events-none absolute -left-20 -top-20 size-72 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 -bottom-20 size-72 rounded-full bg-cyan-500/10 blur-3xl" />

      {/* Header bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border/80 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 mb-2">
            <Sparkles className="size-3.5" />
            Interactive Project Simulator · Live Catalog Parts
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Build, Simulate &amp; Buy Real Robotics Projects
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Every node below uses real in-stock components from our catalog. Swap parts, simulate signals, or add the full build straight to your cart.
          </p>
        </div>

        {/* Preset Selector Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-background/80 p-1.5 shadow-inner">
          {HOMEPAGE_PRESETS.map((preset) => {
            const isSelected = preset.id === selectedPresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setSelectedPresetId(preset.id)}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  isSelected
                    ? "bg-primary text-primary-foreground shadow-sm scale-[1.02]"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                <span>{preset.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-header telemetry & Purchase Actions Bar */}
      <div className="mt-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4 rounded-2xl bg-secondary/30 border border-border/60 p-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex size-3 relative shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full size-3 bg-emerald-500" />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-bold text-foreground truncate">
              {currentPreset.title}
            </div>
            <div className="text-xs text-muted-foreground truncate">
              {currentPreset.subtitle} · {resolvedKit.length} verified store parts ({analysis.totalUnits} units)
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={triggerSignalPulse}
            disabled={isPulsing}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
              isPulsing
                ? "border-emerald-500 bg-emerald-500/20 text-emerald-400 shadow-sm shadow-emerald-500/30"
                : "border-border/80 bg-card hover:border-emerald-500/50 hover:bg-secondary text-foreground"
            }`}
          >
            <Radio className={`size-3.5 text-emerald-400 ${isPulsing ? "animate-pulse" : ""}`} />
            <span>{isPulsing ? "Transmitting..." : "Pulse Bus"}</span>
          </button>

          <button
            type="button"
            onClick={handleAddKitToCart}
            disabled={isIncompleteKit}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2 text-xs font-bold text-emerald-400 transition-all cursor-pointer disabled:opacity-40"
            title={missingKitParts.length > 0 ? `${missingKitParts.length} kit part(s) out of stock — swap them first` : undefined}
          >
            <ShoppingCart className="size-3.5" />
            <span>
              {missingKitParts.length > 0
                ? `Incomplete Kit (${missingKitParts.length} Out of Stock)`
                : `Add Kit (${formatINR(analysis.totalCost)})`}
            </span>
          </button>

          <button
            type="button"
            onClick={handleBuyKitNow}
            disabled={isIncompleteKit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-black text-black shadow-md shadow-emerald-500/20 transition-all cursor-pointer disabled:opacity-40"
            title={missingKitParts.length > 0 ? `${missingKitParts.length} kit part(s) out of stock — swap them first` : undefined}
          >
            <ShoppingBag className="size-3.5" />
            <span>{missingKitParts.length > 0 ? "Unavailable" : "Buy Now"}</span>
          </button>
        </div>
      </div>

      {/* Live Inline Simulation Slider Bar */}
      <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border border-cyan-500/25 bg-cyan-500/5 px-4 py-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Sliders className="size-4 text-cyan-400 shrink-0" />
          <div className="flex-1 max-w-xs">
            <div className="flex justify-between text-[11px] font-medium mb-1">
              <span className="text-muted-foreground">
                {currentPreset.simMode === "drone"
                  ? "Test Throttle Input:"
                  : currentPreset.simMode === "garden"
                    ? "Test Soil Moisture:"
                    : currentPreset.simMode === "lock"
                      ? "Simulate RFID Tap:"
                      : "Test Obstacle Distance:"}
              </span>
              <span className="font-mono font-bold text-cyan-400">
                {currentPreset.simMode === "lock"
                  ? simSensorVal >= 50
                    ? "Authorized Card"
                    : "Idle"
                  : currentPreset.simMode === "rover" || currentPreset.simMode === "radar"
                    ? `${simSensorVal} cm`
                    : `${simSensorVal}%`}
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={simSensorVal}
              aria-label="Simulate sensor input"
              onChange={(e) => {
                setSimSensorVal(Number(e.target.value));
                if (!isPulsing) triggerSignalPulse();
              }}
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between md:justify-end gap-3">
          <span className="font-mono text-xs font-bold text-emerald-400">
            {liveResponseLabel}
          </span>
          <Link
            href={`/simulator?preset=${encodeURIComponent(currentPreset.id)}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3.5 py-1.5 text-xs font-bold text-foreground transition-all"
          >
            <Play className="size-3.5 text-emerald-400 fill-current" />
            <span>Open Full 2D Simulator &amp; Code</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>

      {/* Cart confirmation banner */}
      {cartNotice && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{cartNotice}</span>
          </div>
          <Link href="/cart" className="rounded-lg bg-emerald-500 px-3 py-1 text-black font-extrabold">
            Checkout Now &rarr;
          </Link>
        </div>
      )}

      {/* 5 Stage Connected Component Cards */}
      <div className="mt-7 relative">
        <div className="hidden lg:block absolute left-8 right-8 top-1/2 -translate-y-1/2 h-8 pointer-events-none z-0">
          <svg className="w-full h-8 overflow-visible" preserveAspectRatio="none">
            <line x1="5%" y1="50%" x2="95%" y2="50%" stroke="currentColor" strokeWidth="2" className="text-emerald-500/20" />
            <line x1="5%" y1="50%" x2="95%" y2="50%" stroke="currentColor" strokeWidth="2.5" className="text-emerald-400 animate-circuit-flow" />
            {isPulsing && (
              <line
                x1="5%"
                y1="50%"
                x2="95%"
                y2="50%"
                stroke="currentColor"
                strokeWidth="4"
                className="text-cyan-300 animate-laser-sweep"
                style={{ filter: "drop-shadow(0 0 8px rgba(6, 182, 212, 0.8))" }}
              />
            )}
          </svg>
        </div>

        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {stageNodes.map(({ key, stageNum, glow, busLabel, icon, component }) => {
            if (!component) return null;
            const isActive = activeStageKey === key;
            return (
              <AstraTiltCard
                key={`${key}-${component.product.id}`}
                glowColor={glow}
                onClick={() => setActiveStageKey(key)}
                className={`group flex flex-col justify-between rounded-2xl border p-4 transition-all cursor-pointer ${
                  isActive
                    ? "border-emerald-500 bg-emerald-500/10 shadow-lg shadow-emerald-500/15 ring-2 ring-emerald-500/40 scale-[1.02]"
                    : "border-border/80 bg-background/90 hover:border-emerald-500/50 hover:bg-secondary/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex size-9 items-center justify-center rounded-xl bg-card border border-border/80 shadow-xs transition-transform group-hover:scale-110">
                      {icon}
                    </div>
                    <span className="text-[11px] font-mono font-bold text-muted-foreground uppercase tracking-wider">
                      {stageNum}
                    </span>
                  </div>
                  <span className="rounded-md bg-secondary/80 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground truncate max-w-[100px]">
                    {component.spec.interfaces[0] || busLabel}
                  </span>
                </div>

                <div className="mb-3">
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                    {component.roleLabel}
                  </span>
                  <h4 className="text-sm font-bold text-foreground line-clamp-2 mt-0.5">
                    {component.product.name}
                  </h4>
                  <p className="text-[11px] text-muted-foreground line-clamp-1 mt-1">
                    {component.spec.voltageLabel} · Qty {component.qty}
                  </p>
                </div>

                <div className="mt-auto pt-3 border-t border-border/60 flex items-center justify-between">
                  <span className="font-mono text-sm font-extrabold text-foreground">
                    {formatINR(component.product.price * component.qty)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveStageKey(key);
                      setSwapPicker({
                        isOpen: true,
                        slotKey: component.role,
                        instanceId: component.instanceId,
                        category: component.product.category,
                        title: `Swap ${component.roleLabel}`,
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-secondary hover:bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-foreground transition-colors cursor-pointer"
                  >
                    <RefreshCw className="size-3 text-cyan-400" />
                    <span>Swap</span>
                  </button>
                </div>
              </AstraTiltCard>
            );
          })}
        </div>
      </div>

      {/* Active Node Detail Spotlight Banner */}
      {activeComponent && (
        <div className="mt-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5 backdrop-blur-md">
          <div className="flex items-start gap-3.5">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-card border border-border overflow-hidden p-1 shadow-sm">
              {activeComponent.product.image && !activeComponent.product.image.includes("_placeholder") ? (
                <img
                  src={activeComponent.product.image}
                  alt={activeComponent.product.name}
                  className="size-full object-contain"
                />
              ) : (
                activeStage.icon
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                  {activeComponent.roleLabel}
                </span>
                <span className="text-xs text-muted-foreground">
                  Category: <strong>{activeComponent.product.category}</strong>
                </span>
                <span className="text-xs font-mono text-muted-foreground">
                  Peak: <strong>{activeComponent.spec.peakCurrentMa} mA</strong>
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-foreground mt-1">
                {activeComponent.product.name}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {activeComponent.pinHint} · {activeComponent.spec.voltageLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full md:w-auto">
            <button
              type="button"
              onClick={() => handleFilterByCategory(activeComponent.product.category)}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 rounded-xl border border-border bg-card hover:bg-secondary px-4 py-2.5 text-xs font-bold text-foreground transition-all cursor-pointer"
            >
              <span>Browse Category</span>
              <ArrowRight className="size-3.5" />
            </button>
            <Link
              href={`/simulator?preset=${encodeURIComponent(currentPreset.id)}`}
              className="flex-1 md:flex-none flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-md transition-all hover:opacity-90"
            >
              <span>Customize Full Project</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      )}

      <CatalogPartPickerModal
        isOpen={swapPicker.isOpen}
        onClose={() => setSwapPicker((p) => ({ ...p, isOpen: false }))}
        catalogItems={catalogItems}
        mode="swap"
        targetRole={swapPicker.slotKey || undefined}
        initialCategory={swapPicker.category}
        title={swapPicker.title || "Swap Component"}
        onSelectProduct={(product) => {
          if (!swapPicker.instanceId) return;
          setCustomOverrides((prev) => ({
            ...prev,
            [`${selectedPresetId}:${swapPicker.instanceId}`]: product,
          }));
        }}
      />
    </div>
  );
}
