"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import { Check, Cpu, Plus, Search, Sparkles, X } from "lucide-react"
import { formatINR, type Product } from "@/lib/products"
import { rankProductsSemantically } from "@/lib/semantic-search"
import {
  ROLE_META,
  type SlotRole,
  inferComponentSpec,
  normalizeCatalogText,
} from "@/lib/project-simulator"

interface CatalogPartPickerModalProps {
  isOpen: boolean
  onClose: () => void
  catalogItems: Product[]
  mode: "swap" | "add"
  targetRole?: SlotRole
  initialSearch?: string
  initialCategory?: string | null
  title: string
  onSelectProduct: (product: Product) => void
}

export function CatalogPartPickerModal({
  isOpen,
  onClose,
  catalogItems,
  mode,
  targetRole,
  initialSearch = "",
  initialCategory = null,
  title,
  onSelectProduct,
}: CatalogPartPickerModalProps) {
  const [query, setQuery] = useState(initialSearch)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCategory)
  const [inStockOnly, setInStockOnly] = useState(true)
  const dialogRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!isOpen) return
    setQuery(initialSearch)
    setSelectedCategory(initialCategory)
  }, [isOpen, initialSearch, initialCategory])

  useEffect(() => {
    if (!isOpen) return
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusTimer = setTimeout(() => {
      searchInputRef.current?.focus()
    }, 0)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => {
      clearTimeout(focusTimer)
      window.removeEventListener("keydown", onKeyDown)
      previousFocusRef.current?.focus?.()
    }
  }, [isOpen, onClose])

  const categories = useMemo(
    () => Array.from(new Set(catalogItems.map((p) => p.category))).sort(),
    [catalogItems]
  )

  const filteredProducts = useMemo(() => {
    const q = query.trim()

    if (q.length >= 2) {
      const semanticHits = rankProductsSemantically(catalogItems, q, {
        categoryFilter: selectedCategory,
        inStockOnly,
        limit: 40,
      }).map((r) => r.item)

      if (semanticHits.length > 0) return semanticHits

      const normQ = normalizeCatalogText(q)
      return catalogItems
        .filter((p) => {
          if (selectedCategory && p.category !== selectedCategory) return false
          if (inStockOnly && !p.inStock) return false
          return (
            normalizeCatalogText(p.name).includes(normQ) ||
            p.category.toLowerCase().includes(q.toLowerCase())
          )
        })
        .slice(0, 40)
    }

    // Default suggestions when search is blank — filter by category or role hints
    const list = catalogItems.filter((p) => {
      if (inStockOnly && !p.inStock) return false
      if (selectedCategory) return p.category === selectedCategory
      if (!targetRole) return true
      const cat = p.category.toLowerCase()
      if (targetRole === "brain") return cat.includes("arduino") || cat.includes("esp") || cat.includes("stm32") || cat.includes("drone")
      if (targetRole === "sensor") return cat.includes("sensor")
      if (targetRole === "driver") return cat.includes("driver") || cat.includes("relay") || cat.includes("drone")
      if (targetRole === "actuator") return cat.includes("motor") || cat.includes("drone") || cat.includes("arms")
      if (targetRole === "power") return cat.includes("power") || cat.includes("combo")
      if (targetRole === "chassis") return cat.includes("kit") || cat.includes("drone") || cat.includes("motor")
      if (targetRole === "display") return cat.includes("display") || cat.includes("led") || cat.includes("sensor")
      if (targetRole === "wiring") return cat.includes("accesories") || cat.includes("combo") || cat.includes("resistor")
      return true
    })

    return list.slice(0, 48)
  }, [catalogItems, query, selectedCategory, inStockOnly, targetRole])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-3xl border border-border bg-card shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 bg-secondary/30">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-emerald-400" />
              <h2 className="text-base sm:text-lg font-extrabold text-foreground">{title}</h2>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Picking directly from {catalogItems.length.toLocaleString()} verified Go RoBo store components with live INR checkout pricing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close component picker"
            className="flex size-8 items-center justify-center rounded-xl border border-border bg-background hover:bg-secondary cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="p-4 border-b border-border/80 space-y-3 bg-background/60">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="size-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search components (e.g. ESP32, HC-SR04, LiPo, L298N, OLED, Servo)..."
                className="w-full rounded-xl border border-border bg-background pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <select
              value={selectedCategory ?? ""}
              onChange={(e) => setSelectedCategory(e.target.value || null)}
              aria-label="Filter component category"
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            >
              <option value="">All Store Categories ({catalogItems.length})</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="accent-emerald-500 size-3.5"
              />
              <span>In stock only</span>
            </label>
          </div>

          {targetRole && (
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span>Role filter:</span>
              <span className={`rounded-full border px-2 py-0.5 font-semibold ${ROLE_META[targetRole].badgeClass}`}>
                {ROLE_META[targetRole].label}
              </span>
              {selectedCategory && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className="text-emerald-400 hover:underline cursor-pointer"
                >
                  Show all categories
                </button>
              )}
            </div>
          )}
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredProducts.length === 0 ? (
            <div className="col-span-full py-12 text-center text-sm text-muted-foreground">
              No matching components found. Try clearing category filter or searching a broader term like &ldquo;motor&rdquo;, &ldquo;sensor&rdquo;, or &ldquo;esp32&rdquo;.
            </div>
          ) : (
            filteredProducts.map((product) => {
              const spec = inferComponentSpec(product, targetRole)
              return (
                <div
                  key={product.id}
                  className="flex items-center gap-3 rounded-2xl border border-border/80 bg-background/80 p-3 hover:border-emerald-500/50 transition-all"
                >
                  <div className="size-14 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary/40 p-1.5 flex items-center justify-center">
                    {product.image && !product.image.includes("_placeholder") ? (
                      <img
                        src={product.image}
                        alt={product.name}
                        className="size-full object-contain"
                        loading="lazy"
                      />
                    ) : (
                      <Cpu className="size-6 text-muted-foreground" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground truncate max-w-[140px]">
                        {product.category}
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          product.inStock ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {product.inStock ? "In Stock" : "Out of Stock"}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-foreground line-clamp-2" title={product.name}>
                      {product.name}
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-extrabold text-emerald-400">
                        {formatINR(product.price)}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground truncate">
                        {spec.voltageLabel}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!product.inStock}
                    onClick={() => {
                      onSelectProduct(product)
                      onClose()
                    }}
                    className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-2 text-xs font-bold text-black transition-all cursor-pointer"
                  >
                    {mode === "swap" ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                    <span>{mode === "swap" ? "Use" : "Add"}</span>
                  </button>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
