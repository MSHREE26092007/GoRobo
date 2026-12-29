"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Battery,
  CheckCircle2,
  Cog,
  Cpu,
  Eye,
  Play,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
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
import { kitWires, stageParts, type StageKey } from "@/lib/kit-wires";
import { KitWires, type WiresHandle } from "./KitWires";
import { SignalTest } from "./SignalTest";
import styles from "./signal.module.css";

const HOMEPAGE_PRESETS = SIMULATOR_PRESETS.filter((p) => p.id !== "custom-sandbox");

/** Shown for a part without a photo. */
const STAGE_ICONS: Record<StageKey, React.ReactNode> = {
  brain: <Cpu className="size-7" />,
  sensor: <Eye className="size-7" />,
  driver: <Zap className="size-7" />,
  actuator: <Cog className="size-7" />,
  power: <Battery className="size-7" />,
};

const photoOf = (product: Product) => (product.image && !product.image.includes("_placeholder") ? product.image : null);

export function RoboticsStackSimulator() {
  const router = useRouter();
  const { items: catalogItems, setActiveCategory } = useCatalog();
  const { addItem } = useCart();
  const triggerFlyToCart = useFlyToCartTrigger();

  const [selectedPresetId, setSelectedPresetId] = useState<string>(HOMEPAGE_PRESETS[0].id);
  const [activeStageKey, setActiveStageKey] = useState<StageKey>("brain");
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
  const kitRef = useRef<HTMLDivElement | null>(null);
  const wiresRef = useRef<WiresHandle | null>(null);
  const runSignal = useCallback(() => wiresRef.current?.run(), []);

  const currentPreset = useMemo(
    () => HOMEPAGE_PRESETS.find((p) => p.id === selectedPresetId) ?? HOMEPAGE_PRESETS[0],
    [selectedPresetId]
  );

  // Resolve full preset kit cleanly against real store catalog items + apply user swaps
  const originalKit = useMemo(() => buildProjectFromPreset(currentPreset, catalogItems), [currentPreset, catalogItems]);
  const resolvedKit = useMemo<ResolvedBuildComponent[]>(() => {
    return originalKit.map((item) => {
      const overrideKey = `${selectedPresetId}:${item.instanceId}`;
      const swapped = customOverrides[overrideKey];
      if (!swapped) return item;
      return {
        ...item,
        product: swapped,
        spec: inferComponentSpec(swapped, item.role),
      };
    });
  }, [originalKit, selectedPresetId, customOverrides]);

  // Five parts of the kit, and the wires between them as in the simulator's pin list.
  const stages = useMemo(() => stageParts(resolvedKit, currentPreset.simMode, originalKit), [resolvedKit, currentPreset.simMode, originalKit]);
  const wires = useMemo(() => kitWires(stages, currentPreset.simMode), [stages, currentPreset.simMode]);
  const wireOf = (key: StageKey) => wires.find((w) => (w.from === "brain" ? w.to : w.from === "driver" ? w.to : w.from) === key);

  const activeStage = stages.find((s) => s.key === activeStageKey) || stages[0];
  const activeComponent = activeStage?.part;
  const activeWire = activeStage && wireOf(activeStage.key);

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
  const openSwap = (part: ResolvedBuildComponent) =>
    setSwapPicker({
      isOpen: true,
      slotKey: part.role,
      instanceId: part.instanceId,
      category: part.product.category,
      title: `Swap ${part.roleLabel}`,
    });
  const isIncompleteKit = missingKitParts.length > 0 || inStockKit.length === 0;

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
      className="relative overflow-clip rounded-3xl border border-border/80 bg-card/95 p-6 sm:p-8 shadow-2xl"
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
          <span className="size-3 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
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
          <Link
            href={`/simulator?preset=${encodeURIComponent(currentPreset.id)}`}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-border/80 bg-card hover:border-emerald-500/50 hover:bg-secondary px-3 py-2 text-xs sm:min-h-0 sm:w-auto font-bold text-foreground transition-all"
          >
            <Play className="size-3.5 text-emerald-400 fill-current" />
            <span>Open the full simulator</span>
          </Link>

          <button
            type="button"
            onClick={handleAddKitToCart}
            disabled={isIncompleteKit}
            className="inline-flex min-h-11 flex-auto items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3.5 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 transition-all cursor-pointer disabled:opacity-40 sm:min-h-0 sm:flex-none"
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
            className="inline-flex min-h-11 flex-auto items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-black text-black shadow-md shadow-emerald-500/20 transition-all cursor-pointer disabled:opacity-40 sm:min-h-0 sm:flex-none"
            title={missingKitParts.length > 0 ? `${missingKitParts.length} kit part(s) out of stock — swap them first` : undefined}
          >
            <ShoppingBag className="size-3.5" />
            <span>{missingKitParts.length > 0 ? "Unavailable" : "Buy Now"}</span>
          </button>
        </div>
      </div>

      {/* Not every part of a kit has a card below, so each one that holds up the order can be swapped here. */}
      {missingKitParts.length > 0 && (
        <div className={styles.missing}>
          <p>Out of stock in this kit. Swap {missingKitParts.length > 1 ? "these parts" : "this part"} to order it.</p>
          <ul>
            {missingKitParts.map((part) => (
              <li key={part.instanceId}>
                <span>{part.product.name}</span>
                <button type="button" className={styles.swap} onClick={() => openSwap(part)}>
                  <RefreshCw className="size-3.5" aria-hidden="true" /> Swap <span className="sr-only">{part.roleLabel}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <SignalTest
        key={currentPreset.id}
        mode={currentPreset.simMode}
        thrustToWeight={analysis.thrustToWeightRatio ?? 0}
        area={containerRef}
        onSignal={runSignal}
      />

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

      {/* Five parts of the kit, wired together */}
      <div className={styles.frame}>
        <div ref={kitRef} className={styles.kit}>
          <KitWires box={kitRef} wires={wires} handle={wiresRef} />
          {stages.map(({ key, part }) => {
            const photo = photoOf(part.product);
            const wire = wireOf(key);
            const current = activeStage?.key === key;
            return (
              <article key={key} data-stage={key} className={styles.card} data-current={current || undefined}>
                <span data-glow className={styles.glow} aria-hidden="true" />
                <button type="button" className={styles.pick} aria-pressed={current} aria-label={`Details of ${part.product.name}`} onClick={() => setActiveStageKey(key)} />
                <div className={styles.photo}>
                  {photo ? <img src={photo} alt="" width={104} height={104} loading="lazy" decoding="async" /> : STAGE_ICONS[key]}
                </div>
                <div className={styles.about}>
                  <small>{part.roleLabel}{part.qty > 1 ? `, ${part.qty} pieces` : ""}</small>
                  <h4>{part.product.name}</h4>
                  {wire?.partPin && (
                    <p className={styles.pins}>
                      <b>{wire.partPin}</b>{wire.controllerPin && <> to <b>{wire.controllerPin}</b></>}
                    </p>
                  )}
                </div>
                <div className={styles.foot}>
                  <span>{formatINR(part.product.price * part.qty)}</span>
                  <button
                    type="button"
                    className={styles.swap}
                    onClick={() => {
                      setActiveStageKey(key);
                      openSwap(part);
                    }}
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" /> Swap
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Active Node Detail Spotlight Banner */}
      {activeComponent && (
        <div className="mt-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
          <div className="flex items-start gap-3.5">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-card border border-border overflow-hidden p-1 shadow-sm">
              {photoOf(activeComponent.product) ? (
                <img
                  src={activeComponent.product.image}
                  alt={activeComponent.product.name}
                  className="size-full object-contain"
                />
              ) : (
                STAGE_ICONS[activeStage.key]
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
                {activeWire?.partPin && `${activeWire.partPin}${activeWire.controllerPin ? ` to ${activeWire.controllerPin}` : ""} · `}{activeComponent.spec.voltageLabel}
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
