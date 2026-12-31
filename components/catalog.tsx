"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { jumpToId } from "@/components/3d/scroll-to"
import {
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Info,
  LayoutGrid,
  List,
  ListFilter,
  Mail,
  MessageCircle,
  Radio,
  SearchX,
  Sparkles,
  Zap,
} from "lucide-react"
import { rankProductsSemantically, detectConcepts } from "@/lib/semantic-search"
import {
  Badge,
  Button,
  EmptyState,
  FabSpeedDial,
  IconBadge,
  Label,
  PageHeader,
  ProgressBar,
  SearchInput,
  SectionHeader,
  Skeleton,
  Switch,
  Text,
  View,
  ViewModeToggle,
} from "@amazecontinuityprojects/amazeui"
import { ProductCard } from "@/components/product-card"
import { ProductDialog } from "@/components/product-dialog"
import { ResponsiveButton } from "@/components/responsive-button"
import { ThemeSwitcher } from "@/components/theme-switcher"
import { CartButton, FloatingCartButton } from "@/components/cart-button"
import { PromoStrip } from "@/components/promo-strip"
import { GoRoboLogo } from "@/components/gorobo-logo"
import { useCatalog } from "@/components/catalog-context"
import { useDeliveryLocation } from "@/components/location/DeliveryLocationContext"
import { type Product } from "@/lib/products"
import { catalogueSize } from "@/lib/store-facts"
import { MotionHomePage } from "@/components/motion-home/MotionHomePage"
import {
  CONTACT_EMAIL,
  CONTACT_PHONE,
  WHATSAPP_CHANNEL_URL,
  buildComponentRequestUrl,
  buildGeneralInquiryUrl,
} from "@/lib/contact"

import { motion, AnimatePresence } from "framer-motion"
import { featuredOrder } from "@/lib/featured-order"
import { PcbBackground } from "@/components/motion/PcbBackground"
import { SlotCounter } from "@/components/motion/SlotCounter"
import { MagneticButton } from "@/components/motion/MagneticButton"
import { SearchInputFocusWave } from "@/components/motion/SearchInputFocusWave"
import { ShimmerProgressBar } from "@/components/motion/ShimmerProgressBar"
import { AnimatedFab } from "@/components/motion/AnimatedFab"
import { ExplodedHardwareHero } from "@/components/motion/ExplodedHardwareHero"
import { useExpressMode } from "@/components/motion/ExpressModeContext"

const PAGE_SIZE = 12

type SortKey = "featured" | "price-asc" | "price-desc" | "name-asc"

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "name-asc", label: "Name: A to Z" },
]

export const SEMANTIC_CHIPS = [
  { label: "🎯 Obstacle Distance", query: "obstacle distance sensor" },
  { label: "⚡ Drone ESCs", query: "quadcopter speed controller" },
  { label: "🌡️ Temp & Weather", query: "temperature humidity sensor" },
  { label: "📡 WiFi & Bluetooth", query: "wifi bluetooth microcontroller" },
  { label: "🤖 Motor Drivers", query: "high power motor driver" },
  { label: "📷 Camera & Vision", query: "camera module vision" },
  { label: "💧 Soil & Water Pump", query: "soil moisture water pump" },
  { label: "🔋 18650 & LiPo", query: "lipo battery charger bms" },
]

function sortProductList(list: Product[], sort: SortKey): Product[] {
  switch (sort) {
    case "price-asc":
      return [...list].sort((a, b) => a.price - b.price)
    case "price-desc":
      return [...list].sort((a, b) => b.price - a.price)
    case "name-asc":
      return [...list].sort((a, b) => a.name.localeCompare(b.name))
    default:
      return featuredOrder(list)
  }
}

export function Catalog() {
  const router = useRouter()
  const {
    activeCategory,
    setActiveCategory,
    items,
    source,
    searchQuery: query,
    setSearchQuery: setQuery,
    searchRequest,
    completeSearch,
    listRequest,
    completeList,
  } = useCatalog()
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const [sort, setSort] = useState<SortKey>("featured")
  const [view, setView] = useState<"grid" | "list">("grid")
  const [inStockOnly, setInStockOnly] = useState(false)
  const [isSemantic, setIsSemantic] = useState(true)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<Product | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [isSearchFocused, setIsSearchFocused] = useState(false)
  const [categoryScanKey, setCategoryScanKey] = useState(0)
  const { scanTrigger, isExpressPreview } = useExpressMode()
  const { deliveryName, openLocationModal } = useDeliveryLocation()

  useEffect(() => {
    if (searchRequest === null) return

    // Menu searches cover the whole catalog, even after a previous filtered view.
    setInStockOnly(false)
    setSort("featured")
    setIsSemantic(true)
    setPage(1)

    // Wait until the mobile drawer releases its scroll lock and restores focus.
    const frame = requestAnimationFrame(() => {
      document.getElementById("catalog-search")?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        block: "start",
      })
      document.getElementById("catalog-search-input")?.focus({ preventScroll: true })
      completeSearch(searchRequest)
    })
    return () => cancelAnimationFrame(frame)
  }, [searchRequest, completeSearch])

  useEffect(() => {
    if (listRequest === null) return
    // Wait until the mobile drawer releases its scroll lock and restores focus.
    const frame = requestAnimationFrame(() => {
      jumpToId("catalog-results")
      completeList(listRequest)
    })
    return () => cancelAnimationFrame(frame)
  }, [listRequest, completeList])

  useEffect(() => {
    setCategoryScanKey((k) => k + 1)
  }, [activeCategory])

  const itemCategories = useMemo(
    () => Array.from(new Set(items.map((p) => p.category))).sort(),
    [items]
  )

  // Debounce search query to keep typing buttery-smooth without main-thread stalling
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 120)
    return () => clearTimeout(t)
  }, [query])

  const { filtered, matchReasons, activeConceptNames } = useMemo(() => {
    const q = debouncedQuery.trim()
    const reasonMap = new Map<string, string>()

    if (!q) {
      const list = items.filter((p) => {
        const matchesCategory = activeCategory === null || p.category === activeCategory
        const matchesStock = !inStockOnly || p.inStock
        return matchesCategory && matchesStock
      })
      return {
        filtered: sortProductList(list, sort),
        matchReasons: reasonMap,
        activeConceptNames: [],
      }
    }

    if (isSemantic) {
      const ranked = rankProductsSemantically(items, q, {
        categoryFilter: activeCategory,
        inStockOnly,
        limit: 300,
      })
      for (const r of ranked) {
        if (r.matchReason) reasonMap.set(r.item.id, r.matchReason)
      }
      const list = ranked.map((r) => r.item)
      // When sort is 'featured', maintain semantic relevance ordering
      const sorted = sort === "featured" ? list : sortProductList(list, sort)
      const detected = detectConcepts(q).map((c) => c.label)
      return {
        filtered: sorted,
        matchReasons: reasonMap,
        activeConceptNames: detected,
      }
    } else {
      const qLower = q.toLowerCase()
      const list = items.filter((p) => {
        const matchesQuery = p.name.toLowerCase().includes(qLower) || p.category.toLowerCase().includes(qLower)
        const matchesCategory = activeCategory === null || p.category === activeCategory
        const matchesStock = !inStockOnly || p.inStock
        return matchesQuery && matchesCategory && matchesStock
      })
      return {
        filtered: sortProductList(list, sort),
        matchReasons: reasonMap,
        activeConceptNames: [],
      }
    }
  }, [debouncedQuery, isSemantic, activeCategory, inStockOnly, sort, items])

  useEffect(() => {
    setPage(1)
  }, [debouncedQuery, activeCategory, inStockOnly, sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * PAGE_SIZE
  const paged = filtered.slice(start, start + PAGE_SIZE)
  const shownCount = Math.min(start + PAGE_SIZE, filtered.length)

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>()
    for (let i = 0; i < items.length; i++) {
      const cat = items[i].category
      map.set(cat, (map.get(cat) || 0) + 1)
    }
    return map
  }, [items])

  // No totals until the full catalogue has loaded: the built-in list is only a stand-in.
  const totalProducts = catalogueSize(items, source)
  const countFor = (category: string) => (totalProducts === null ? undefined : categoryCounts.get(category) ?? 0)

  const openProduct = useCallback((p: Product) => {
    setSelected(p)
    setDialogOpen(true)
  }, [])

  const resetFilters = () => {
    setQuery("")
    setActiveCategory(null)
    setInStockOnly(false)
    setSort("featured")
  }

  return (
    <div>
      <header className="relative bg-background overflow-hidden border-b border-border/40">
        <PcbBackground />
        <div className="flex flex-col gap-4 px-4 pt-2 pb-4 sm:px-6 sm:mr-8">
          <PageHeader
            icon={<GoRoboLogo className="h-7 w-auto" />}
            title=""
            meta={
              <div className="flex items-center gap-2">
                {(totalProducts !== null || source === "loading") && (
                  <Badge variant="info" size="sm">
                    {totalProducts === null ? "Loading products…" : <SlotCounter value={totalProducts} suffix="products" />}
                  </Badge>
                )}
                <button
                  type="button"
                  onClick={openLocationModal}
                  className="cursor-pointer"
                  title="Set your delivery location"
                >
                  <Badge variant="warning" size="sm" className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400 hover:scale-105 transition-transform">
                    <Zap className="size-3 fill-amber-500 text-amber-500" />
                    {deliveryName}
                  </Badge>
                </button>
                <Badge variant="purple" size="sm" className="hidden sm:inline-flex">
                  {itemCategories.length} categories
                </Badge>
                <span className="hidden text-sm text-muted-foreground sm:inline">
                  Robotics &amp; DIY Electronics
                </span>
              </div>
            }
            actions={
              <div className="flex items-center gap-2">
                <MagneticButton>
                  <ThemeSwitcher />
                </MagneticButton>
                <MagneticButton>
                  <CartButton />
                </MagneticButton>
                <MagneticButton sonar={true}>
                  <ResponsiveButton
                    icon={<Radio className="size-4 shrink-0 text-emerald-500 animate-pulse" aria-hidden="true" />}
                    label="Channel"
                    aria-label="Join the Go RoBo channel for updates and offers"
                    onClick={() => window.open(WHATSAPP_CHANNEL_URL, "_blank", "noopener,noreferrer")}
                    className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                  />
                </MagneticButton>
                <MagneticButton>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Email Go RoBo at ${CONTACT_EMAIL}`}
                    onClick={() => window.open(`mailto:${CONTACT_EMAIL}`)}
                  >
                    <Mail className="size-4" aria-hidden="true" />
                  </Button>
                </MagneticButton>
              </div>
            }
          />

        </div>
      </header>

      {/* High-Impact Motion Home Page & Connected Robotics Stack */}
      <MotionHomePage onOpenProduct={openProduct} />

      <main id="catalog-section" className="relative px-4 pt-6 pb-6 sm:px-6 sm:mr-8 scroll-mt-6">
        <div className="relative z-10">
        <SectionHeader
          title="Browse Components"
          subtitle="Filter, sort and inquire about any part"
        />

        <div className="mt-3">
          <ExplodedHardwareHero />
        </div>

        <div id="catalog-search" className="mt-4 flex scroll-mt-24 flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <ViewModeToggle
              value={view}
              onChange={(k) => setView(k as "grid" | "list")}
              options={[
                { key: "grid", icon: <><LayoutGrid className="size-4" aria-hidden="true" /><span className="sr-only">Grid view</span></>, label: "Grid" },
                { key: "list", icon: <><List className="size-4" aria-hidden="true" /><span className="sr-only">List view</span></>, label: "List" },
              ]}
            />
            <div className="min-w-0 flex-1">
              <SearchInputFocusWave isFocused={isSearchFocused}>
                <SearchInput
                  id="catalog-search-input"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  onBlur={() => setIsSearchFocused(false)}
                  placeholder={
                    isSemantic
                      ? "✨ Search by concept, use-case or part (e.g. 'drone speed controller', 'distance sensor')..."
                      : "Search products by title..."
                  }
                  aria-label="Search products"
                />
              </SearchInputFocusWave>
            </div>
            <button
              type="button"
              onClick={() => setIsSemantic(!isSemantic)}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-all cursor-pointer ${
                isSemantic
                  ? "border-purple-500/40 bg-purple-500/15 text-purple-700 dark:text-purple-300 shadow-xs ring-1 ring-purple-500/30"
                  : "border-border bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
              title={isSemantic ? "Semantic AI Search Active" : "Enable Semantic AI Search"}
            >
              <Sparkles className={`size-3.5 ${isSemantic ? "text-purple-600 dark:text-purple-400 animate-pulse" : "text-muted-foreground"}`} />
              <span className="hidden sm:inline">Semantic AI</span>
            </button>
            <FilterMenu
              open={sortOpen}
              onOpenChange={setSortOpen}
              icon={<ArrowUpDown className="size-4" aria-hidden="true" />}
              label="Sort products"
              active={sort !== "featured"}
            >
            <div className="flex flex-col gap-1.5">
              <Label>Sort by</Label>
              <div className="-mx-1 flex flex-col gap-1 px-1">
                {SORT_OPTIONS.map((option) => (
                  <MenuOption
                    key={option.value}
                    active={sort === option.value}
                    label={option.label}
                    onClick={() => {
                      setSort(option.value)
                      setSortOpen(false)
                    }}
                  />
                ))}
              </div>
            </div>
          </FilterMenu>
          <FilterMenu
            open={filterOpen}
            onOpenChange={setFilterOpen}
            icon={<ListFilter className="size-4" aria-hidden="true" />}
            label="Filter by category"
            active={activeCategory !== null || inStockOnly}
            className="w-80"
          >
            <div className="flex flex-col gap-1.5">
              <Label>Category</Label>
              <div className="-mx-1 flex max-h-64 flex-col gap-1 overflow-y-auto px-1">
                <MenuOption
                  active={activeCategory === null}
                  label="All Categories"
                  count={totalProducts ?? undefined}
                  onClick={() => {
                    setActiveCategory(null)
                    setFilterOpen(false)
                    jumpToId("catalog-results")
                  }}
                />
                {itemCategories.map((category) => (
                  <MenuOption
                    key={category}
                    active={activeCategory === category}
                    label={category}
                    count={countFor(category)}
                    onClick={() => {
                      setActiveCategory(category)
                      setFilterOpen(false)
                      jumpToId("catalog-results")
                    }}
                  />
                ))}
              </div>
              <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
                <Switch checked={inStockOnly} onCheckedChange={setInStockOnly} />
                <Label className="cursor-pointer" onClick={() => setInStockOnly((v) => !v)}>
                  Available only
                </Label>
              </div>
            </div>
          </FilterMenu>
          </div>

          {/* Quick semantic discovery prompts */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            <span className="shrink-0 text-muted-foreground text-[11px] font-medium flex items-center gap-1 mr-0.5">
              <Sparkles className="size-3 text-purple-500" /> Prompts:
            </span>
            {SEMANTIC_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => {
                  setQuery(chip.query)
                  setIsSemantic(true)
                  setPage(1)
                }}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                  query === chip.query
                    ? "border-purple-500 bg-purple-500/20 text-purple-700 dark:text-purple-300 font-semibold"
                    : "border-border/80 bg-background hover:bg-secondary/70 text-muted-foreground hover:text-foreground"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Semantic search match banner */}
          {isSemantic && query.trim().length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3.5 py-2 text-xs text-foreground dark:border-purple-500/35 dark:bg-purple-500/15">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 shrink-0 text-purple-600 dark:text-purple-400 animate-pulse" />
                <span>
                  <strong>Semantic AI Search:</strong> found <strong>{filtered.length}</strong> matching components
                  {activeConceptNames.length > 0 && (
                    <span className="ml-1 text-muted-foreground">
                      (Concept: <strong className="text-foreground">{activeConceptNames.slice(0, 2).join(", ")}</strong>)
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <a
                  href={buildComponentRequestUrl(debouncedQuery.trim() || query.trim())}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={
                    filtered.length === 0
                      ? "inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-emerald-500"
                      : "inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
                  }
                >
                  <MessageCircle className="size-3 shrink-0" aria-hidden="true" />
                  <span>{filtered.length === 0 ? "WhatsApp to source" : "Not here? WhatsApp us"}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="text-xs text-muted-foreground hover:text-foreground underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>

        {query.trim() === "" && (
          <div className="mt-4">
            <PromoStrip />
          </div>
        )}

        <div className="my-5 h-px bg-border" role="separator" />

        {/* Dynamic Market Pricing Notice for Microcontrollers, Motors & Sensors */}
        <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          <Info className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong>Market Pricing Notice:</strong> Component prices for <strong>Microcontrollers</strong>, <strong>Motors</strong>, and <strong>Sensors</strong> might vary dynamically based on semiconductor batch cycles and manufacturer availability.
          </span>
        </div>

        {/* Where every category button leads: the products themselves, just below the bar at the top. */}
        <div id="catalog-results" className="scroll-mt-20">
        {loading ? (
          <SkeletonGrid />
        ) : filtered.length > 0 ? (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <Badge variant="default" size="md">
                Showing {start + 1}&ndash;{shownCount} of {filtered.length}
              </Badge>
              {activeCategory && (
                <Badge variant="info" size="sm">
                  {activeCategory}
                </Badge>
              )}
              <div className="ml-auto w-full max-w-[180px]">
                <ShimmerProgressBar
                  value={shownCount}
                  max={filtered.length}
                />
              </div>
            </div>

            <div className="relative">
              {/* Both sweeps end past the right edge; without this clip the page itself could then be scrolled sideways. */}
              <div className="pointer-events-none absolute inset-x-0 -inset-y-4 z-30 overflow-hidden" aria-hidden="true">
                {/* Category Filter Theme Scanline Wave */}
                <AnimatePresence>
                  {categoryScanKey > 1 && (
                    <motion.div
                      key={`scan-${categoryScanKey}`}
                      initial={{ x: "-100%", opacity: 0.85 }}
                      animate={{ x: "200%", opacity: 0 }}
                      transition={{ duration: 0.9, ease: "easeInOut" }}
                      className="pointer-events-none absolute top-2 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-primary to-transparent shadow-[0_0_16px_var(--theme-accent,rgba(16,185,129,0.8))] z-30"
                      aria-hidden="true"
                    />
                  )}
                </AnimatePresence>

                {/* Full-Catalog Buzz Diagonal Amber Shockwave */}
                <AnimatePresence>
                  {scanTrigger > 0 && (
                    <motion.div
                      key={`shockwave-${scanTrigger}`}
                      initial={{ left: "-40%", opacity: 1 }}
                      animate={{ left: "140%", opacity: 0 }}
                      transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute inset-y-0 w-48 -skew-x-25 bg-gradient-to-r from-transparent via-amber-400/40 to-emerald-400/40 shadow-[0_0_35px_rgba(245,158,11,0.6)] z-40"
                      aria-hidden="true"
                    />
                  )}
                </AnimatePresence>
              </div>

              {view === "grid" ? (
                <motion.div
                  layout
                  className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
                >
                  <AnimatePresence mode="popLayout">
                    {paged.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        view="grid"
                        onView={openProduct}
                        matchReason={matchReasons.get(product.id)}
                      />
                    ))}
                  </AnimatePresence>
                </motion.div>
              ) : (
                <motion.div
                  layout
                  className="flex flex-col gap-3"
                >
                  <AnimatePresence mode="popLayout">
                    {paged.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        view="list"
                        onView={openProduct}
                        matchReason={matchReasons.get(product.id)}
                      />
                    ))}
                  </AnimatePresence>
                </motion.div>
              )}
            </div>

            {totalPages > 1 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onChange={(p) => {
                  setPage(p)
                  jumpToId("catalog-results")
                }}
              />
            )}

            {debouncedQuery.trim().length > 0 && (
              <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3.5 sm:flex-row sm:items-center">
                <div className="min-w-0 text-xs sm:text-sm">
                  <p className="font-semibold text-foreground">
                    Didn&apos;t find the exact component for &ldquo;{debouncedQuery.trim()}&rdquo;?
                  </p>
                  <p className="text-muted-foreground">
                    Chat with our team on WhatsApp &mdash; we&apos;ll source it or arrange a compatible part right away.
                  </p>
                </div>
                <a
                  href={buildComponentRequestUrl(debouncedQuery.trim())}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-500/20 transition-colors hover:bg-emerald-500"
                >
                  <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
                  <span>Request on WhatsApp</span>
                </a>
              </div>
            )}
          </>
        ) : (
          <View className="rounded-lg border border-dashed border-border py-6">
            <EmptyStateBlock
              onReset={resetFilters}
              query={debouncedQuery.trim() || query.trim()}
            />
          </View>
        )}
        </div>

        <div className="my-8 h-px bg-border" role="separator" />

        <nav aria-label="Site pages" className="mb-8 flex flex-wrap items-center justify-start gap-3 md:hidden">
          <Button
            variant="outline"
            size="icon"
            aria-label="About"
            title="About"
            onClick={() => router.push("/about")}
          >
            <Info className="size-5" aria-hidden="true" />
          </Button>
        </nav>

        <View className="flex flex-col items-center gap-1.5 py-4 pb-24 text-center md:pb-4">
          <Text className="text-sm font-medium text-foreground">Go RoBo &mdash; Robotics &amp; DIY Electronics</Text>
          <Text className="text-xs font-semibold text-foreground/75">A Unit of SHREE GROUPS OF COMPANIES</Text>
          <Text className="text-xs text-muted-foreground">
            {CONTACT_PHONE} &middot; {CONTACT_EMAIL}
          </Text>
          <Link href="/photo-credits" className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">Photo credits</Link>
        </View>
        </div>
      </main>

      <FloatingCartButton />

      <AnimatedFab
        actions={[
          {
            icon: <MessageCircle className="size-5 text-emerald-500" />,
            label: "WhatsApp",
            onClick: () => window.open(buildGeneralInquiryUrl(), "_blank", "noopener,noreferrer"),
            colorClass: "hover:bg-emerald-500/15",
          },
          {
            icon: <Radio className="size-5 text-cyan-500" />,
            label: "Join Channel",
            onClick: () => window.open(WHATSAPP_CHANNEL_URL, "_blank", "noopener,noreferrer"),
            colorClass: "hover:bg-cyan-500/15",
          },
          {
            icon: <Mail className="size-5 text-amber-500" />,
            label: "Email",
            onClick: () => window.open(`mailto:${CONTACT_EMAIL}`),
            colorClass: "hover:bg-amber-500/15",
          },
          {
            icon: <ArrowUp className="size-5 text-foreground" />,
            label: "Back to top",
            onClick: () => window.scrollTo({ top: 0, behavior: "smooth" }),
            colorClass: "hover:bg-secondary",
          },
        ]}
      />

      <ProductDialog product={selected} open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  )
}

function FilterMenu({
  open,
  onOpenChange,
  icon,
  label,
  active,
  className,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  icon: React.ReactNode
  label: string
  active: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className="relative">
      <Button
        variant={active ? "primary" : "outline"}
        size="icon-sm"
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      >
        {icon}
      </Button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => onOpenChange(false)} />
          <View
            className={`absolute right-0 top-full z-50 mt-2 w-72 rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-md ${className ?? ""}`}
          >
            {children}
          </View>
        </>
      )}
    </div>
  )
}

function MenuOption({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean
  onClick: () => void
  label: string
  count?: number
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
        active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"
      }`}
    >
      <span className="truncate">{label}</span>
      {count !== undefined && (
        <Badge variant={active ? "success" : "default"} size="sm">
          {count}
        </Badge>
      )}
    </button>
  )
}

function CategoryChip({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean
  onClick: () => void
  label: string
  count: number
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:bg-secondary"
      }`}
    >
      {label}
      <Badge variant={active ? "success" : "default"} size="sm">
        {count}
      </Badge>
    </button>
  )
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <Skeleton className="aspect-square w-full rounded-md" />
          <Skeleton className="h-4 w-16 rounded" />
          <Skeleton className="h-4 w-full rounded" />
          <Skeleton className="h-6 w-24 rounded" />
          <Skeleton className="h-8 w-full rounded-md" />
        </div>
      ))}
    </div>
  )
}

function EmptyStateBlock({ onReset, query }: { onReset: () => void; query: string }) {
  const trimmed = query.trim()
  return (
    <EmptyState
      icon={
        <IconBadge color="pink" size="md">
          <SearchX className="size-6" aria-hidden="true" />
        </IconBadge>
      }
      title="No products found"
      description={
        trimmed
          ? `We couldn't find "${trimmed}" in our current online catalog — message us on WhatsApp and we'll arrange it for you!`
          : "Try a different search term or category."
      }
      action={
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <a
            href={buildComponentRequestUrl(trimmed)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-500/20 transition-colors hover:bg-emerald-500"
          >
            <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {trimmed ? `Request "${trimmed}" on WhatsApp` : "Request a component on WhatsApp"}
            </span>
          </a>
          <Button variant="outline" size="sm" onClick={onReset}>
            Reset filters
          </Button>
        </div>
      }
    />
  )
}

function Pagination({
  currentPage,
  totalPages,
  onChange,
}: {
  currentPage: number
  totalPages: number
  onChange: (page: number) => void
}) {
  const pages = getPageList(currentPage, totalPages)

  return (
    <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-1.5">
      <Button
        variant="outline"
        size="icon-sm"
        onClick={() => onChange(currentPage - 1)}
        disabled={currentPage === 1}
        aria-label="Previous page"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
      </Button>

      {pages.map((p, i) =>
        p === "..." ? (
          <span key={`gap-${i}`} className="px-1 text-sm text-muted-foreground">
            &hellip;
          </span>
        ) : (
          <Button
            key={p}
            variant={p === currentPage ? "primary" : "outline"}
            size="icon-sm"
            onClick={() => onChange(p)}
            aria-current={p === currentPage ? "page" : undefined}
            className="tabular-nums"
          >
            {p}
          </Button>
        ),
      )}

      <Button
        variant="outline"
        size="icon-sm"
        onClick={() => onChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        aria-label="Next page"
      >
        <ChevronRight className="size-4" aria-hidden="true" />
      </Button>
    </nav>
  )
}

function getPageList(current: number, total: number): (number | "...")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

  const pages: (number | "...")[] = [1]
  const left = Math.max(2, current - 1)
  const right = Math.min(total - 1, current + 1)

  if (left > 2) pages.push("...")
  for (let i = left; i <= right; i++) pages.push(i)
  if (right < total - 1) pages.push("...")
  pages.push(total)

  return pages
}
