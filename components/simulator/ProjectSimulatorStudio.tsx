"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  Bookmark,
  Bot,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FolderOpen,
  Gauge,
  Minus,
  PackageCheck,
  Plane,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Sprout,
  Trash2,
  Wrench,
  Zap,
} from "lucide-react"
import { useCatalog } from "@/components/catalog-context"
import { useCart } from "@/components/cart-context"
import { useDeliveryLocation } from "@/components/location/DeliveryLocationContext"
import { useFlyToCartTrigger } from "@/components/motion/FlyToCartContext"
import { FloatingCartButton } from "@/components/cart-button"
import { formatINR, type Product } from "@/lib/products"
import { WHATSAPP_NUMBER } from "@/lib/contact"
import {
  DEFAULT_SIMULATION_ENV,
  ROLE_META,
  SIMULATOR_PRESETS,
  type DiagnosticFixAction,
  type ResolvedBuildComponent,
  type SimulationEnvironment,
  type SimulationMode,
  type SimulatorProjectPreset,
  type SlotRole,
  analyzeProjectBuild,
  buildProjectFromPreset,
  inferComponentSpec,
  inferRoleFromProduct,
  resolveCatalogProduct,
} from "@/lib/project-simulator"
import { SimulationArena } from "./SimulationArena"
import { CatalogPartPickerModal } from "./CatalogPartPickerModal"

const SAVED_BUILDS_STORAGE_KEY = "gorobo-saved-simulator-builds-v1"

interface SavedBuildRecord {
  id: string
  title: string
  presetId: string
  simMode: SimulationMode
  savedAt: string
  totalCost: number
  items: {
    instanceId: string
    slotId: string
    role: SlotRole
    roleLabel: string
    productId: string
    productName: string
    qty: number
    pinHint: string
  }[]
}

const PRESET_ICONS: Record<string, React.ReactNode> = {
  "autonomous-rover": <Bot className="size-4 text-emerald-400" />,
  "fpv-drone": <Plane className="size-4 text-sky-400" />,
  "smart-garden": <Sprout className="size-4 text-cyan-400" />,
  "ultrasonic-radar": <Gauge className="size-4 text-violet-400" />,
  "rfid-door-lock": <Zap className="size-4 text-amber-400" />,
  "custom-sandbox": <Wrench className="size-4 text-teal-400" />,
}

const QUICK_ADD_SHORTCUTS: {
  label: string
  terms: string[]
  cats: string[]
  role: SlotRole
}[] = [
  { label: "+ 0.96\" OLED", terms: ["0.96 Inch OLED Display Module"], cats: ["Display Board & LED"], role: "display" },
  { label: "+ HC-SR04 Ultrasonic", terms: ["HC-SR04 Ultrasonic sensor"], cats: ["Sensors & Modules"], role: "sensor" },
  { label: "+ SG90 Servo", terms: ["TowerPro SG90 180 Servo Motor"], cats: ["Motors & Actuators"], role: "actuator" },
  { label: "+ 5V Relay", terms: ["1 Channel 5V Relay Module"], cats: ["Relays"], role: "driver" },
  { label: "+ 400pt Breadboard", terms: ["Breadboard 400 Points"], cats: ["Accesories & Cables"], role: "wiring" },
  { label: "+ Jumper Wires", terms: ["Male to Female Jumper Wires - 40 PCS"], cats: ["Accesories & Cables"], role: "wiring" },
]

export function ProjectSimulatorStudio() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { items: catalogItems, source: catalogSource } = useCatalog()
  const { addItem, createCart, count: cartCount } = useCart()
  const { deliveryName, deliveryTime } = useDeliveryLocation()
  const triggerFlyToCart = useFlyToCartTrigger()
  const buyCardRef = useRef<HTMLDivElement | null>(null)

  const initialPresetParam = searchParams.get("preset")
  const initialPreset =
    SIMULATOR_PRESETS.find((p) => p.id === initialPresetParam) || SIMULATOR_PRESETS[0]

  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset.id)
  const [simMode, setSimMode] = useState<SimulationMode>(initialPreset.simMode)
  const [projectTitle, setProjectTitle] = useState<string>(initialPreset.title)
  const [components, setComponents] = useState<ResolvedBuildComponent[]>(() =>
    buildProjectFromPreset(initialPreset, catalogItems)
  )
  const [hasCustomized, setHasCustomized] = useState(false)
  const [env, setEnv] = useState<SimulationEnvironment>(DEFAULT_SIMULATION_ENV)
  const [separateCart, setSeparateCart] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  // Modal picker state
  const [pickerState, setPickerState] = useState<{
    isOpen: boolean
    mode: "swap" | "add"
    targetInstanceId?: string
    targetRole?: SlotRole
    initialSearch?: string
    initialCategory?: string | null
    title: string
  }>({
    isOpen: false,
    mode: "add",
    title: "Add Component from Catalog",
  })

  // Saved builds list (client-only after hydration)
  const [savedBuilds, setSavedBuilds] = useState<SavedBuildRecord[]>([])
  const [pendingSavedBuild, setPendingSavedBuild] = useState<SavedBuildRecord | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_BUILDS_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) setSavedBuilds(parsed)
      }
    } catch {
      // ignore storage errors
    }
  }, [])

  // Sync URL ?preset= change if navigated via sidebar / projects link
  useEffect(() => {
    const param = searchParams.get("preset")
    if (!param) return
    const match = SIMULATOR_PRESETS.find((p) => p.id === param)
    if (match && match.id !== selectedPresetId) {
      setSelectedPresetId(match.id)
      setSimMode(match.simMode)
      setProjectTitle(match.title)
      setComponents(buildProjectFromPreset(match, catalogItems))
      setHasCustomized(false)
      setEnv(DEFAULT_SIMULATION_ENV)
    }
  }, [searchParams]) // eslint-disable-line react-hooks/exhaustive-deps

  // Re-sync live catalog prices & stock once /api/gorobo/items resolves
  useEffect(() => {
    if (catalogItems.length === 0) return
    if (!hasCustomized) {
      const activePreset = SIMULATOR_PRESETS.find((p) => p.id === selectedPresetId)
      if (activePreset) {
        setComponents(buildProjectFromPreset(activePreset, catalogItems))
        return
      }
    }
    const byId = new Map(catalogItems.map((p) => [p.id, p]))
    setComponents((prev) =>
      prev.map((comp) => {
        const fresh = byId.get(comp.product.id)
        return fresh ? { ...comp, product: fresh } : comp
      })
    )
  }, [catalogItems]) // eslint-disable-line react-hooks/exhaustive-deps

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(null), 3800)
  }, [])

  const applySavedBuild = useCallback(
    (record: SavedBuildRecord, catalog: Product[]) => {
      const byId = new Map(catalog.map((p) => [p.id, p]))
      const restored: ResolvedBuildComponent[] = []
      const missingNames: string[] = []
      for (const item of record.items) {
        const prod =
          byId.get(item.productId) ||
          resolveCatalogProduct(catalog, [item.productName])
        if (!prod) {
          missingNames.push(item.productName)
          continue
        }
        restored.push({
          instanceId: item.instanceId,
          slotId: item.slotId,
          role: item.role,
          roleLabel: item.roleLabel,
          product: prod,
          qty: item.qty,
          spec: inferComponentSpec(prod, item.role),
          pinHint: item.pinHint,
        })
      }
      setSelectedPresetId(record.presetId)
      setSimMode(record.simMode)
      setProjectTitle(record.title)
      setComponents(restored)
      setHasCustomized(true)
      if (missingNames.length > 0) {
        showToast(
          `Loaded "${record.title}" (${missingNames.length} unavailable part(s) skipped: ${missingNames.slice(0, 2).join(", ")})`
        )
      } else {
        showToast(`Loaded "${record.title}"`)
      }
    },
    [showToast]
  )

  useEffect(() => {
    if (catalogSource !== "loading" && pendingSavedBuild) {
      applySavedBuild(pendingSavedBuild, catalogItems)
      setPendingSavedBuild(null)
    }
  }, [catalogSource, catalogItems, pendingSavedBuild, applySavedBuild])

  const analysis = useMemo(
    () => analyzeProjectBuild(components, simMode),
    [components, simMode]
  )

  const inStockComponents = useMemo(
    () => components.filter((c) => c.product.inStock && c.qty > 0),
    [components]
  )

  const handleSelectPreset = (preset: SimulatorProjectPreset) => {
    setSelectedPresetId(preset.id)
    setSimMode(preset.simMode)
    setProjectTitle(preset.title)
    setComponents(buildProjectFromPreset(preset, catalogItems))
    setHasCustomized(false)
    setEnv(DEFAULT_SIMULATION_ENV)
  }

  const handleUpdateQty = (instanceId: string, delta: number) => {
    setHasCustomized(true)
    setComponents((prev) =>
      prev
        .map((c) =>
          c.instanceId === instanceId ? { ...c, qty: Math.max(0, Math.min(100, c.qty + delta)) } : c
        )
        .filter((c) => c.qty > 0)
    )
  }

  const handleRemoveComponent = (instanceId: string) => {
    setHasCustomized(true)
    setComponents((prev) => prev.filter((c) => c.instanceId !== instanceId))
  }

  const openSwapPicker = (comp: ResolvedBuildComponent) => {
    setPickerState({
      isOpen: true,
      mode: "swap",
      targetInstanceId: comp.instanceId,
      targetRole: comp.role,
      initialSearch: "",
      initialCategory: comp.product.category,
      title: `Swap ${comp.roleLabel}`,
    })
  }

  const openAddPicker = (role?: SlotRole) => {
    setPickerState({
      isOpen: true,
      mode: "add",
      targetRole: role,
      initialSearch: "",
      initialCategory: null,
      title: role ? `Add ${ROLE_META[role].label} from Catalog` : "Attach Any Store Component to Project",
    })
  }

  const handlePickerSelect = (product: Product) => {
    setHasCustomized(true)
    if (pickerState.mode === "swap" && pickerState.targetInstanceId) {
      setComponents((prev) =>
        prev.map((c) =>
          c.instanceId === pickerState.targetInstanceId
            ? {
                ...c,
                product,
                spec: inferComponentSpec(product, c.role),
              }
            : c
        )
      )
      showToast(`Swapped component to "${product.name}"`)
      return
    }

    const assignedRole = pickerState.targetRole || inferRoleFromProduct(product)
    setComponents((prev) => {
      const existing = prev.find((c) => c.product.id === product.id)
      if (existing) {
        return prev.map((c) =>
          c.instanceId === existing.instanceId ? { ...c, qty: c.qty + 1 } : c
        )
      }
      return [
        ...prev,
        {
          instanceId: `custom-${product.id}-${Date.now().toString(36)}`,
          slotId: `custom-${assignedRole}`,
          role: assignedRole,
          roleLabel: ROLE_META[assignedRole].label,
          product,
          qty: 1,
          spec: inferComponentSpec(product, assignedRole),
          pinHint: ROLE_META[assignedRole].defaultPinHint,
        },
      ]
    })
    showToast(`Attached "${product.name}" to your project`)
  }

  const handleApplyDiagnosticFix = (fix: DiagnosticFixAction) => {
    const matched = resolveCatalogProduct(catalogItems, fix.matchTerms, fix.preferredCategories)
    if (!matched) {
      openAddPicker(fix.targetRole)
      return
    }
    setHasCustomized(true)
    setComponents((prev) => {
      const existing = prev.find((c) => c.product.id === matched.id)
      if (existing) {
        return prev.map((c) =>
          c.instanceId === existing.instanceId ? { ...c, qty: c.qty + fix.defaultQty } : c
        )
      }
      return [
        ...prev,
        {
          instanceId: `fix-${matched.id}-${Date.now().toString(36)}`,
          slotId: `fix-${fix.targetRole}`,
          role: fix.targetRole,
          roleLabel: fix.roleLabel,
          product: matched,
          qty: fix.defaultQty,
          spec: inferComponentSpec(matched, fix.targetRole),
          pinHint: fix.pinHint,
        },
      ]
    })
    showToast(`Auto-fixed: Added "${matched.name}" (x${fix.defaultQty})`)
  }

  const handleQuickShortcutAdd = (shortcut: (typeof QUICK_ADD_SHORTCUTS)[number]) => {
    const matched = resolveCatalogProduct(catalogItems, shortcut.terms, shortcut.cats)
    if (!matched) {
      openAddPicker(shortcut.role)
      return
    }
    setHasCustomized(true)
    setComponents((prev) => {
      const existing = prev.find((c) => c.product.id === matched.id)
      if (existing) {
        return prev.map((c) =>
          c.instanceId === existing.instanceId ? { ...c, qty: c.qty + 1 } : c
        )
      }
      return [
        ...prev,
        {
          instanceId: `quick-${matched.id}-${Date.now().toString(36)}`,
          slotId: `quick-${shortcut.role}`,
          role: shortcut.role,
          roleLabel: ROLE_META[shortcut.role].label,
          product: matched,
          qty: 1,
          spec: inferComponentSpec(matched, shortcut.role),
          pinHint: ROLE_META[shortcut.role].defaultPinHint,
        },
      ]
    })
    showToast(`Added "${matched.name}" to build`)
  }

  const addBuildItemsToCart = (): number => {
    if (inStockComponents.length === 0) return 0
    if (separateCart) {
      createCart(`Project: ${projectTitle.slice(0, 26)}`)
    }
    let units = 0
    for (const c of inStockComponents) {
      addItem(c.product, c.qty)
      units += c.qty
    }
    return units
  }

  const handleAddToCart = (e: React.MouseEvent<HTMLElement>) => {
    const addedUnits = addBuildItemsToCart()
    if (addedUnits === 0) {
      showToast("Add at least one in-stock component first.")
      return
    }
    triggerFlyToCart(buyCardRef.current || e.currentTarget, inStockComponents[0]?.product.image, e.currentTarget, addedUnits)
    showToast(`Added ${addedUnits} parts (${formatINR(analysis.totalCost)}) for "${projectTitle}" to cart!`)
  }

  const handleBuyNow = (e: React.MouseEvent<HTMLElement>) => {
    const addedUnits = addBuildItemsToCart()
    if (addedUnits === 0) {
      showToast("Add at least one in-stock component first.")
      return
    }
    triggerFlyToCart(buyCardRef.current || e.currentTarget, inStockComponents[0]?.product.image, e.currentTarget, addedUnits)
    router.push("/cart")
  }

  const handleSaveBuild = () => {
    const record: SavedBuildRecord = {
      id: `build-${Date.now().toString(36)}`,
      title: projectTitle.trim() || "Untitled Robotics Build",
      presetId: selectedPresetId,
      simMode,
      savedAt: new Date().toISOString(),
      totalCost: analysis.totalCost,
      items: components.map((c) => ({
        instanceId: c.instanceId,
        slotId: c.slotId,
        role: c.role,
        roleLabel: c.roleLabel,
        productId: c.product.id,
        productName: c.product.name,
        qty: c.qty,
        pinHint: c.pinHint,
      })),
    }
    const next = [record, ...savedBuilds].slice(0, 8)
    setSavedBuilds(next)
    try {
      localStorage.setItem(SAVED_BUILDS_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
    showToast(`Saved build "${record.title}"`)
  }

  const handleLoadSavedBuild = (record: SavedBuildRecord) => {
    if (catalogSource === "loading") {
      setPendingSavedBuild(record)
      showToast(`Waiting for live catalog before loading "${record.title}"...`)
      return
    }
    setPendingSavedBuild(null)
    applySavedBuild(record, catalogItems)
  }

  const handleDeleteSavedBuild = (id: string) => {
    const next = savedBuilds.filter((b) => b.id !== id)
    setSavedBuilds(next)
    try {
      localStorage.setItem(SAVED_BUILDS_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }

  const whatsappBomUrl = useMemo(() => {
    const lines = [
      `Hi Go RoBo! I designed a project in the Go RoBo Project Simulator:`,
      `*Project:* ${projectTitle}`,
      `*Est. Total:* ${formatINR(analysis.totalCost)} (${analysis.totalUnits} units)`,
      "",
      "*Bill of Materials:*",
      ...components.map(
        (c, i) => `${i + 1}. ${c.product.name} x${c.qty} — ${formatINR(c.product.price * c.qty)}`
      ),
      "",
      "Please confirm availability and delivery.",
    ]
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`
  }, [projectTitle, analysis.totalCost, analysis.totalUnits, components])

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 rounded-2xl border border-emerald-500/40 bg-zinc-950/95 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-400 shadow-2xl backdrop-blur-md">
          <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
          <span>{toastMsg}</span>
          <Link
            href="/cart"
            className="ml-2 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-bold text-black hover:bg-emerald-400"
          >
            View Cart ({cartCount})
          </Link>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 pb-24">
        {/* Breadcrumb */}
        <nav className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Link href="/" className="hover:text-foreground transition-colors">
              Store Catalog
            </Link>
            <span>/</span>
            <Link href="/projects" className="hover:text-foreground transition-colors">
              Projects Hub
            </Link>
            <span>/</span>
            <span className="font-semibold text-emerald-500">Project Simulator Studio</span>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            Catalog Sync: <strong className="text-foreground">{catalogItems.length.toLocaleString()}</strong> SKUs ({catalogSource})
          </span>
        </nav>

        {/* Hero Header */}
        <div className="mb-6 rounded-3xl border border-border/80 bg-gradient-to-br from-emerald-950/30 via-card to-card p-5 sm:p-7 shadow-xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-500 mb-3">
                <Sparkles className="size-3.5" />
                <span>INTERACTIVE HARDWARE SIMULATOR &amp; LIVE BOM BUILDER</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-foreground">
                Build, Simulate &amp; Buy Your Robotics Project
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Pick a starter architecture or build from scratch using{" "}
                <strong className="text-foreground">real Go RoBo catalog parts</strong>. Test sensors, motor drives,
                battery runtime, and pin wiring live — then checkout the exact parts pack in one click.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => openAddPicker()}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-4 py-2.5 text-xs font-bold text-emerald-500 transition-all cursor-pointer"
              >
                <Plus className="size-4" />
                <span>Attach Any Component</span>
              </button>
              <button
                type="button"
                onClick={handleSaveBuild}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-background hover:bg-secondary px-4 py-2.5 text-xs font-semibold text-foreground transition-all cursor-pointer"
              >
                <Bookmark className="size-4 text-amber-400" />
                <span>Save Build</span>
              </button>
            </div>
          </div>

          {/* Preset Selector Tabs */}
          <div className="mt-6 flex flex-wrap gap-2">
            {SIMULATOR_PRESETS.map((preset) => {
              const active = preset.id === selectedPresetId && !hasCustomized
              const currentFamily = preset.id === selectedPresetId
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                    active || currentFamily
                      ? "border-emerald-500 bg-emerald-500/15 text-foreground shadow-sm ring-1 ring-emerald-500/30"
                      : "border-border/80 bg-background/70 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  {PRESET_ICONS[preset.id] || <Cpu className="size-4 text-emerald-400" />}
                  <span>{preset.shortLabel}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Saved Builds Drawer Strip (only shown if user saved builds) */}
        {savedBuilds.length > 0 && (
          <div className="mb-6 rounded-2xl border border-border/80 bg-card/70 p-3.5 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
              <FolderOpen className="size-3.5 text-amber-400" />
              Saved Builds:
            </span>
            {savedBuilds.map((b) => (
              <div
                key={b.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => handleLoadSavedBuild(b)}
                  className="font-semibold text-foreground hover:text-emerald-400 cursor-pointer"
                >
                  {b.title} ({formatINR(b.totalCost)})
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSavedBuild(b.id)}
                  aria-label={`Delete saved build ${b.title}`}
                  className="text-muted-foreground hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Main 12-Column Workbench Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Columns: Simulator Arena + Installed Components Workbench */}
          <div className="lg:col-span-8 space-y-6">
            {/* Project Title Bar & Sim Mode Switcher */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 min-w-0">
                <label htmlFor="sim-project-title" className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                  Project Build Name
                </label>
                <input
                  id="sim-project-title"
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className="mt-0.5 w-full bg-transparent text-base sm:text-lg font-extrabold text-foreground focus:outline-none border-b border-transparent focus:border-emerald-500"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <label htmlFor="sim-mode-select" className="text-[11px] text-muted-foreground font-medium">
                  Sim Engine:
                </label>
                <select
                  id="sim-mode-select"
                  value={simMode}
                  onChange={(e) => setSimMode(e.target.value as SimulationMode)}
                  className="rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none"
                >
                  <option value="rover">Obstacle Rover Physics</option>
                  <option value="drone">Quadcopter Thrust &amp; ESC</option>
                  <option value="garden">Smart Irrigation &amp; OLED</option>
                  <option value="radar">180° Sonar Radar Scope</option>
                  <option value="lock">RFID Solenoid Door Lock</option>
                  <option value="custom">Custom I/O Telemetry</option>
                </select>
              </div>
            </div>

            {/* Interactive Simulation Arena */}
            <SimulationArena
              projectTitle={projectTitle}
              simMode={simMode}
              components={components}
              analysis={analysis}
              env={env}
              onChangeEnv={setEnv}
              onResetEnv={() => setEnv(DEFAULT_SIMULATION_ENV)}
            />

            {/* Quick Add Popular Parts Strip */}
            <div className="rounded-2xl border border-border/80 bg-card/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Wrench className="size-3.5 text-emerald-500" />
                  Quick-Attach Real Catalog Components
                </span>
                <button
                  type="button"
                  onClick={() => openAddPicker()}
                  className="text-xs font-bold text-emerald-500 hover:underline cursor-pointer flex items-center gap-1"
                >
                  <span>Search all {catalogItems.length.toLocaleString()} items</span>
                  <ArrowRight className="size-3" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_ADD_SHORTCUTS.map((sc) => (
                  <button
                    key={sc.label}
                    type="button"
                    onClick={() => handleQuickShortcutAdd(sc)}
                    className="rounded-xl border border-border bg-background hover:border-emerald-500/50 hover:bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-foreground transition-all cursor-pointer"
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Installed Components Workbench Cards */}
            <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-3.5">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-foreground">
                    Installed Project Components ({components.length} Parts · {analysis.totalUnits} Units)
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Swap any board, sensor, motor, or battery for another from the catalogue, or adjust quantities.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {hasCustomized && (
                    <button
                      type="button"
                      onClick={() => {
                        const preset = SIMULATOR_PRESETS.find((p) => p.id === selectedPresetId)
                        if (preset) handleSelectPreset(preset)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background hover:bg-secondary px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <RotateCcw className="size-3.5" />
                      <span>Reset Preset</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openAddPicker()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-black cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    <span>Add Part</span>
                  </button>
                </div>
              </div>

              {components.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Your project bench is empty. Attach components from the Go RoBo store or load a preset above.
                  </p>
                  <button
                    type="button"
                    onClick={() => openAddPicker()}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-black cursor-pointer"
                  >
                    <Plus className="size-4" />
                    <span>Browse &amp; Attach Components</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {components.map((comp) => (
                    <div
                      key={comp.instanceId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/70 p-3.5 hover:border-emerald-500/40 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="size-14 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary/40 p-1.5 flex items-center justify-center">
                          {comp.product.image && !comp.product.image.includes("_placeholder") ? (
                            <img
                              src={comp.product.image}
                              alt={comp.product.name}
                              className="size-full object-contain"
                            />
                          ) : (
                            <Cpu className="size-6 text-emerald-400" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${ROLE_META[comp.role].badgeClass}`}>
                              {comp.roleLabel}
                            </span>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {comp.spec.voltageLabel}
                            </span>
                            {!comp.product.inStock && (
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-400">
                                Out of Stock
                              </span>
                            )}
                          </div>

                          <h3 className="text-xs sm:text-sm font-bold text-foreground line-clamp-2">
                            {comp.product.name}
                          </h3>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {comp.pinHint} · <span className="font-mono">{comp.spec.interfaces.slice(0, 2).join(", ")}</span>
                          </p>
                        </div>
                      </div>

                      {/* Controls: Price, Qty Stepper, Swap, Remove */}
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/40">
                        <div className="text-left sm:text-right mr-1">
                          <div className="font-mono text-sm font-extrabold text-emerald-500">
                            {formatINR(comp.product.price * comp.qty)}
                          </div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {formatINR(comp.product.price)} ea
                          </div>
                        </div>

                        {/* Qty Stepper */}
                        <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(comp.instanceId, -1)}
                            aria-label={`Decrease quantity of ${comp.product.name}`}
                            className="flex size-6 items-center justify-center rounded-lg hover:bg-secondary cursor-pointer"
                          >
                            <Minus className="size-3" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-bold">
                            {comp.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(comp.instanceId, 1)}
                            aria-label={`Increase quantity of ${comp.product.name}`}
                            className="flex size-6 items-center justify-center rounded-lg hover:bg-secondary cursor-pointer"
                          >
                            <Plus className="size-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => openSwapPicker(comp)}
                          className="inline-flex items-center gap-1 rounded-xl border border-border bg-card hover:border-cyan-500/50 hover:bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-bold text-foreground transition-colors cursor-pointer"
                          title="Swap this part for another model from the catalog"
                        >
                          <RefreshCw className="size-3 text-cyan-400" />
                          <span>Swap</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveComponent(comp.instanceId)}
                          aria-label={`Remove ${comp.product.name}`}
                          className="flex size-8 items-center justify-center rounded-xl border border-border/80 text-muted-foreground hover:text-rose-400 hover:border-rose-500/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 4 Columns: Sticky Validator + Project BOM & Buy Now */}
          <div ref={buyCardRef} className="lg:col-span-4 lg:sticky lg:top-20 space-y-5">
            {/* Engineering Health & Electrical Budget */}
            <div className="rounded-3xl border border-border/80 bg-card p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-border/80 pb-3">
                <div className="flex items-center gap-2">
                  <Gauge className="size-4 text-emerald-500" />
                  <h2 className="text-sm font-extrabold text-foreground uppercase tracking-wider">
                    Engineering Health Check
                  </h2>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-extrabold ${
                    analysis.healthScore >= 85
                      ? "bg-emerald-500/15 text-emerald-400"
                      : analysis.healthScore >= 60
                        ? "bg-amber-500/15 text-amber-400"
                        : "bg-rose-500/15 text-rose-400"
                  }`}
                >
                  {analysis.healthScore}%
                </span>
              </div>

              {/* Electrical metrics grid */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-border/70 bg-background/70 p-2.5">
                  <span className="text-[10px] text-muted-foreground block">Peak Current Draw</span>
                  <span className="font-mono font-bold text-foreground">{analysis.peakCurrentMa} mA</span>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/70 p-2.5">
                  <span className="text-[10px] text-muted-foreground block">Est. Power Budget</span>
                  <span className="font-mono font-bold text-amber-400">{analysis.peakPowerWatts} W</span>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/70 p-2.5">
                  <span className="text-[10px] text-muted-foreground block">Total Hardware Mass</span>
                  <span className="font-mono font-bold text-foreground">{analysis.totalWeightGrams} g</span>
                </div>
                <div className="rounded-xl border border-border/70 bg-background/70 p-2.5">
                  <span className="text-[10px] text-muted-foreground block">
                    {simMode === "drone" ? "Thrust / Weight" : "Battery Runtime"}
                  </span>
                  <span className="font-mono font-bold text-emerald-400">
                    {simMode === "drone"
                      ? analysis.thrustToWeightRatio
                        ? `${analysis.thrustToWeightRatio} : 1`
                        : "N/A"
                      : analysis.estimatedRuntimeMins
                        ? `~${analysis.estimatedRuntimeMins} mins`
                        : "External USB/DC"}
                  </span>
                </div>
              </div>

              {/* Diagnostic Issues & 1-Click Auto-Fix */}
              <div className="space-y-2">
                {analysis.diagnostics.map((d) => (
                  <div
                    key={d.id}
                    className={`rounded-2xl border p-3 text-xs space-y-2 ${
                      d.severity === "error"
                        ? "border-rose-500/40 bg-rose-500/10"
                        : d.severity === "warning"
                          ? "border-amber-500/40 bg-amber-500/10"
                          : "border-emerald-500/40 bg-emerald-500/10"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {d.severity === "error" ? (
                        <AlertCircle className="size-4 text-rose-400 shrink-0 mt-0.5" />
                      ) : d.severity === "warning" ? (
                        <AlertTriangle className="size-4 text-amber-400 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="size-4 text-emerald-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-bold text-foreground">{d.title}</div>
                        <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{d.detail}</p>
                      </div>
                    </div>

                    {d.fixAction && (
                      <button
                        type="button"
                        onClick={() => handleApplyDiagnosticFix(d.fixAction!)}
                        className="w-full rounded-xl bg-background hover:bg-secondary border border-border px-3 py-1.5 text-[11px] font-bold text-emerald-500 transition-colors cursor-pointer"
                      >
                        {d.fixAction.label}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Purchase & Checkout BOM Card */}
            <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-b from-emerald-950/20 via-card to-card p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-border/80 pb-3">
                <div className="flex items-center gap-2">
                  <PackageCheck className="size-5 text-emerald-400" />
                  <div>
                    <h2 className="text-sm font-extrabold text-foreground">Project Kit Checkout</h2>
                    <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                      <Zap className="size-3 fill-amber-400 text-amber-400" />
                      {deliveryName}: {deliveryTime.toLowerCase()}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] text-muted-foreground uppercase block">Total BOM</span>
                  <span className="font-mono text-2xl font-black text-emerald-400">
                    {formatINR(analysis.totalCost)}
                  </span>
                </div>
              </div>

              {/* Compact BOM Line Preview */}
              <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1 text-xs">
                {components.map((c) => (
                  <div key={c.instanceId} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={`truncate ${c.product.inStock ? "text-foreground/90" : "line-through text-muted-foreground"}`}>
                      {c.qty}x {c.product.name}
                    </span>
                    <span className="font-mono font-bold text-foreground shrink-0">
                      {formatINR(c.product.price * c.qty)}
                    </span>
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-border/70 bg-background/60 px-3 py-2 text-[11px] text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={separateCart}
                  onChange={(e) => setSeparateCart(e.target.checked)}
                  className="accent-emerald-500 size-3.5"
                />
                <span>Save into a dedicated project cart tab</span>
              </label>

              {/* Buy Now & Add to Cart Buttons */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={inStockComponents.length === 0}
                  onClick={handleBuyNow}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed py-3.5 px-4 text-sm font-black text-black shadow-lg shadow-emerald-500/20 transition-all cursor-pointer active:scale-[0.98]"
                >
                  <ShoppingBag className="size-4" />
                  <span>Buy Project Now · {formatINR(analysis.totalCost)}</span>
                  <ArrowRight className="size-4" />
                </button>

                <button
                  type="button"
                  disabled={inStockComponents.length === 0}
                  onClick={handleAddToCart}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 py-2.5 px-4 text-xs font-bold text-emerald-400 transition-all cursor-pointer"
                >
                  <ShoppingCart className="size-4" />
                  <span>Add All {inStockComponents.length} Components to Cart</span>
                </button>

                <a
                  href={whatsappBomUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-background hover:bg-secondary py-2 px-3 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
                >
                  <span>Verify Build with Engineer on WhatsApp</span>
                  <ExternalLink className="size-3 text-emerald-400" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </main>

      <FloatingCartButton />

      <CatalogPartPickerModal
        isOpen={pickerState.isOpen}
        onClose={() => setPickerState((p) => ({ ...p, isOpen: false }))}
        catalogItems={catalogItems}
        mode={pickerState.mode}
        targetRole={pickerState.targetRole}
        initialSearch={pickerState.initialSearch}
        initialCategory={pickerState.initialCategory}
        title={pickerState.title}
        onSelectProduct={handlePickerSelect}
      />
    </div>
  )
}
