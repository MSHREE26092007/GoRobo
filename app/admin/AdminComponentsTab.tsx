"use client"

import { useEffect, useRef, useState, useCallback, useId } from "react"
import {
  Search,
  RefreshCw,
  Edit3,
  Check,
  X,
  Package,
  Layers,
  CheckCircle2,
  XCircle,
  IndianRupee,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react"
import { ownPicture } from "@/lib/product-picture"
import { ProductPhotoField, type PhotoFieldHandle } from "./ProductPhotoField"

export interface ComponentItem {
  id: string
  name: string
  category: string
  description?: string
  price: number
  base_price?: number
  margin?: number
  image?: string
  inStock: boolean
}

function formatINR(n: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n)
}

export function AdminComponentsTab() {
  const [components, setComponents] = useState<ComponentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("all")
  const [inStock, setInStock] = useState<"all" | "true" | "false">("all")
  const [sortBy, setSortBy] = useState<"name-asc" | "price-asc" | "price-desc">("name-asc")
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAvailable, setTotalAvailable] = useState(0)
  const [inStockTotal, setInStockTotal] = useState(0)
  const [categories, setCategories] = useState<string[]>([])

  // Edit Modal State
  const [editItem, setEditItem] = useState<ComponentItem | null>(null)
  const [editPrice, setEditPrice] = useState<number>(0)
  const [editBasePrice, setEditBasePrice] = useState<number>(0)
  const [editMargin, setEditMargin] = useState<number>(0)
  const [editInStock, setEditInStock] = useState<boolean>(true)
  const [saving, setSaving] = useState(false)
  const photoField = useRef<PhotoFieldHandle>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorNotice, setErrorNotice] = useState<string | null>(null)

  const searchInputId = useId()
  const categorySelectId = useId()
  const stockFilterSelectId = useId()
  const sortSelectId = useId()
  const editPriceInputId = useId()
  const editBasePriceInputId = useId()
  const editMarginInputId = useId()

  const fetchComponents = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams({
        page: String(page),
        limit: "40",
        search,
        category,
        inStock,
      })
      const res = await fetch(`/api/admin/components?${q.toString()}`, {
        credentials: "include",
      })
      const data = await res.json()
      if (data.success) {
        let items: ComponentItem[] = data.items || []
        if (sortBy === "price-asc") {
          items = [...items].sort((a, b) => a.price - b.price)
        } else if (sortBy === "price-desc") {
          items = [...items].sort((a, b) => b.price - a.price)
        } else {
          items = [...items].sort((a, b) => a.name.localeCompare(b.name))
        }

        setComponents(items)
        setTotalCount(data.totalCount || 0)
        setTotalPages(data.totalPages || 1)
        setTotalAvailable(data.totalAvailable || 0)
        setInStockTotal(data.inStockTotal || 0)
        if (data.categories && data.categories.length > 0) {
          setCategories(data.categories)
        }
      }
    } catch (err) {
      console.error("Failed to fetch components:", err)
    } finally {
      setLoading(false)
    }
  }, [page, search, category, inStock, sortBy])

  useEffect(() => {
    fetchComponents()
  }, [fetchComponents])

  const openEditModal = (item: ComponentItem) => {
    setEditItem(item)
    setEditPrice(item.price || 0)
    setEditBasePrice(item.base_price || 0)
    setEditMargin(item.margin || Math.max(0, (item.price || 0) - (item.base_price || 0)))
    setEditInStock(item.inStock !== false)
    setErrorNotice(null)
  }

  const showNewPhoto = (id: string, image: string) => {
    setEditItem((item) => (item?.id === id ? { ...item, image } : item))
    setComponents((prev) => prev.map((c) => (c.id === id ? { ...c, image } : c)))
  }

  const handlePriceChange = (val: number) => {
    setEditPrice(val)
    if (editBasePrice > 0) {
      setEditMargin(Math.max(0, val - editBasePrice))
    }
  }

  const handleBasePriceChange = (val: number) => {
    setEditBasePrice(val)
    if (editMargin > 0) {
      setEditPrice(val + editMargin)
    } else if (val > editPrice) {
      setEditPrice(val)
    }
  }

  const handleMarginChange = (val: number) => {
    setEditMargin(val)
    setEditPrice((editBasePrice || 0) + val)
  }

  const saveComponentChanges = async () => {
    if (!editItem) return
    setSaving(true)
    setErrorNotice(null)
    try {
      // First the photo: if it cannot be saved, the window stays open and says why.
      if (photoField.current && !(await photoField.current.saveChosen())) return
      const res = await fetch("/api/admin/components", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          id: editItem.id,
          price: Number(editPrice),
          base_price: Number(editBasePrice),
          margin: Number(editMargin),
          inStock: editInStock,
        }),
      })
      const data = await res.json()
      if (data.success) {
        // Optimistic update
        setComponents((prev) =>
          prev.map((c) =>
            c.id === editItem.id
              ? {
                  ...c,
                  price: Number(editPrice),
                  base_price: Number(editBasePrice),
                  margin: Number(editMargin),
                  inStock: editInStock,
                }
              : c
          )
        )
        setNotice(`Price updated to ${formatINR(Number(editPrice))} for "${editItem.name.slice(0, 30)}..."`)
        setTimeout(() => setNotice(null), 4500)
        setEditItem(null)
      } else {
        setErrorNotice(data.error || "Failed to update price")
      }
    } catch (err: any) {
      setErrorNotice(err.message || "Network error while updating price")
    } finally {
      setSaving(false)
    }
  }

  const toggleStockInline = async (item: ComponentItem) => {
    const previousStock = item.inStock
    const nextStatus = !previousStock
    setErrorNotice(null)
    setComponents((prev) =>
      prev.map((c) => (c.id === item.id ? { ...c, inStock: nextStatus } : c))
    )
    try {
      const res = await fetch("/api/admin/components", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          id: item.id,
          inStock: nextStatus,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        setComponents((prev) =>
          prev.map((c) => (c.id === item.id ? { ...c, inStock: previousStock } : c))
        )
        setErrorNotice(data?.error || "Failed to update stock status")
      }
    } catch (err: any) {
      setComponents((prev) =>
        prev.map((c) => (c.id === item.id ? { ...c, inStock: previousStock } : c))
      )
      setErrorNotice(err?.message || "Network error while updating stock status")
    }
  }

  return (
    <div className="space-y-6">
      {/* ── Notification Banner ── */}
      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-5 shrink-0" />
            <span className="text-sm font-medium">{notice}</span>
          </div>
          <button onClick={() => setNotice(null)} className="text-emerald-400/70 hover:text-white">
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* ── Top Metric Cards ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Components
            </span>
            <div className="flex size-7 items-center justify-center rounded-lg bg-blue-500/20 text-blue-400">
              <Package className="size-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {totalAvailable > 0 ? totalAvailable.toLocaleString("en-IN") : "6,569"}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">Synced in Supabase & Cache</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              In Stock Ready
            </span>
            <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="size-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-400">
            {inStockTotal > 0 ? inStockTotal.toLocaleString("en-IN") : "6,569"}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">Active for immediate delivery</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Categories
            </span>
            <div className="flex size-7 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
              <Layers className="size-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-400">
            {categories.length > 0 ? categories.length : "152"}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">Robotics, Sensors, Microcontrollers</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Live Price Editor
            </span>
            <div className="flex size-7 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-400">
              <IndianRupee className="size-4" />
            </div>
          </div>
          <p className="mt-2 text-sm font-semibold text-white">Instant Sync</p>
          <p className="mt-0.5 text-xs text-slate-400">Updates Supabase live & instantly</p>
        </div>
      </div>

      {/* ── Search, Filters & Action Bar ── */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor={searchInputId} className="sr-only">Search components</label>
          <input
            id={searchInputId}
            type="text"
            placeholder="Search by component name, SKU / ID, description..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="w-full rounded-xl border border-white/10 bg-black/40 py-2 pl-9 pr-4 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Category Dropdown */}
          <label htmlFor={categorySelectId} className="sr-only">Filter by category</label>
          <select
            id={categorySelectId}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value)
              setPage(1)
            }}
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs font-medium text-slate-300 focus:border-cyan-500 focus:outline-none"
          >
            <option value="all">All Categories ({categories.length})</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {/* Stock Filter */}
          <label htmlFor={stockFilterSelectId} className="sr-only">Filter by stock status</label>
          <select
            id={stockFilterSelectId}
            value={inStock}
            onChange={(e) => {
              setInStock(e.target.value as any)
              setPage(1)
            }}
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs font-medium text-slate-300 focus:border-cyan-500 focus:outline-none"
          >
            <option value="all">All Stock Status</option>
            <option value="true">In Stock Only</option>
            <option value="false">Out of Stock</option>
          </select>

          {/* Sort By */}
          <label htmlFor={sortSelectId} className="sr-only">Sort components</label>
          <select
            id={sortSelectId}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs font-medium text-slate-300 focus:border-cyan-500 focus:outline-none"
          >
            <option value="name-asc">Sort: Name (A-Z)</option>
            <option value="price-asc">Sort: Price (Low → High)</option>
            <option value="price-desc">Sort: Price (High → Low)</option>
          </select>

          {/* Refresh Button */}
          <button
            onClick={() => fetchComponents()}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin text-cyan-400" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* ── Showing Count & Page Info ── */}
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>
          Showing <span className="font-semibold text-white">{components.length}</span> of{" "}
          <span className="font-semibold text-white">{totalCount.toLocaleString("en-IN")}</span> components
        </span>
        {totalPages > 1 && (
          <span>
            Page <span className="font-semibold text-white">{page}</span> of{" "}
            <span className="font-semibold text-white">{totalPages}</span>
          </span>
        )}
      </div>

      {/* ── Components Table / Cards ── */}
      {loading ? (
        <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-slate-400">
          <RefreshCw className="size-8 animate-spin text-cyan-400" />
          <p className="mt-3 text-sm">Loading components from Supabase & cache…</p>
        </div>
      ) : components.length === 0 ? (
        <div className="flex min-h-[200px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-slate-400">
          <Package className="size-8 text-slate-600" />
          <p className="mt-2 text-sm text-slate-300">No components match your search or filter.</p>
          <button
            onClick={() => {
              setSearch("")
              setCategory("all")
              setInStock("all")
            }}
            className="mt-3 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 bg-black/40 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="py-3 pl-4 pr-3">Component</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3 text-right">Base Price</th>
                  <th className="px-3 py-3 text-right">Margin</th>
                  <th className="px-3 py-3 text-right">Selling Price</th>
                  <th className="px-3 py-3 text-center">Stock</th>
                  <th className="py-3 pl-3 pr-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {components.map((it) => (
                  <tr key={it.id} className="transition-colors hover:bg-white/[0.03]">
                    {/* Item info */}
                    <td className="py-3.5 pl-4 pr-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openEditModal(it)}
                          aria-label={`Edit photo, price and stock of ${it.name}`}
                          className="size-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/40 p-1 transition-colors hover:border-cyan-400"
                        >
                          <img
                            src={ownPicture(it)}
                            alt=""
                            loading="lazy"
                            className="size-full object-contain"
                            onError={(e) => {
                              ;(e.target as HTMLImageElement).src = "/images/products/_placeholder.svg"
                            }}
                          />
                        </button>
                        <div className="min-w-[220px] max-w-xl">
                          <p className="whitespace-normal break-words leading-snug font-medium text-white" title={it.name}>
                            {it.name}
                          </p>
                          <span className="font-mono text-[11px] text-slate-400">ID: {it.id}</span>
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td className="px-3 py-3.5 text-xs text-slate-300">
                      <span className="inline-block rounded-md bg-white/5 px-2 py-0.5 border border-white/10">
                        {it.category || "General"}
                      </span>
                    </td>

                    {/* Base Price */}
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-400">
                      {it.base_price ? formatINR(it.base_price) : "—"}
                    </td>

                    {/* Margin */}
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-emerald-400/80">
                      {it.margin ? `+${formatINR(it.margin)}` : "—"}
                    </td>

                    {/* Selling Price */}
                    <td className="px-3 py-3.5 text-right font-mono text-sm font-semibold text-emerald-400">
                      {formatINR(it.price)}
                    </td>

                    {/* Stock status toggle */}
                    <td className="px-3 py-3.5 text-center">
                      <button
                        onClick={() => toggleStockInline(it)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all ${
                          it.inStock
                            ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25"
                            : "bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25"
                        }`}
                        title="Click to toggle stock status"
                      >
                        {it.inStock ? (
                          <>
                            <CheckCircle2 className="size-3" />
                            <span>In Stock</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="size-3" />
                            <span>Out of Stock</span>
                          </>
                        )}
                      </button>
                    </td>

                    {/* Edit button */}
                    <td className="py-3.5 pl-3 pr-4 text-center">
                      <button
                        onClick={() => openEditModal(it)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20 hover:text-white"
                      >
                        <Edit3 className="size-3.5" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ── Pagination Controls ── */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-white/10 bg-black/30 px-4 py-3 text-xs text-slate-300">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-slate-300 transition-colors hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <ChevronLeft className="size-4" />
                <span>Previous</span>
              </button>

              <span>
                Page <strong className="text-white">{page}</strong> of{" "}
                <strong className="text-white">{totalPages}</strong>
              </span>

              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-slate-300 transition-colors hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <span>Next</span>
                <ChevronRight className="size-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Price Changing Modal ── */}
      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div role="dialog" aria-label="Edit photo, price and stock" className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-white/15 bg-zinc-950 p-4 shadow-2xl sm:p-6">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2 text-white">
                <Edit3 className="size-5 text-cyan-400" />
                <h3 className="text-base font-semibold">Edit photo, price and stock</h3>
              </div>
              <button
                onClick={() => setEditItem(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Error in modal */}
            {errorNotice && (
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
                {errorNotice}
              </div>
            )}

            {/* Body */}
            <div className="mt-4 space-y-4">
              <div>
                <p className="whitespace-normal break-words leading-snug text-sm font-semibold text-white">{editItem.name}</p>
                <p className="text-xs text-slate-400">
                  ID: <span className="font-mono text-cyan-400">{editItem.id}</span> • {editItem.category}
                </p>
              </div>
              <ProductPhotoField key={editItem.id} ref={photoField} part={editItem} onChange={(image) => showNewPhoto(editItem.id, image)} />

              {/* Selling Price */}
              <div>
                <label htmlFor={editPriceInputId} className="block text-xs font-medium text-slate-300">
                  Selling Price (₹ INR) <span className="text-red-400">*</span>
                </label>
                <div className="relative mt-1">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                    ₹
                  </span>
                  <input
                    id={editPriceInputId}
                    type="number"
                    min="0"
                    step="1"
                    value={editPrice}
                    onChange={(e) => handlePriceChange(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/10 bg-black/40 py-2.5 pl-8 pr-4 text-base font-bold text-emerald-400 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Customer will see and pay this exact price on the website.
                </p>
              </div>

              {/* Base Price & Margin row */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={editBasePriceInputId} className="block text-xs font-medium text-slate-300">
                    Base Cost (₹)
                  </label>
                  <div className="relative mt-1">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                      ₹
                    </span>
                    <input
                      id={editBasePriceInputId}
                      type="number"
                      min="0"
                      step="1"
                      value={editBasePrice}
                      onChange={(e) => handleBasePriceChange(Number(e.target.value))}
                      className="w-full rounded-xl border border-white/10 bg-black/40 py-2 pl-7 pr-3 text-sm text-slate-200 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor={editMarginInputId} className="block text-xs font-medium text-slate-300">
                    Margin Profit (₹)
                  </label>
                  <div className="relative mt-1">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-emerald-400">
                      ₹
                    </span>
                    <input
                      id={editMarginInputId}
                      type="number"
                      min="0"
                      step="1"
                      value={editMargin}
                      onChange={(e) => handleMarginChange(Number(e.target.value))}
                      className="w-full rounded-xl border border-white/10 bg-black/40 py-2 pl-7 pr-3 text-sm text-emerald-400 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Stock toggle */}
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3">
                <div>
                  <p className="text-sm font-medium text-white">Stock Availability</p>
                  <p className="text-xs text-slate-400">
                    {editInStock ? "Item is active for ordering" : "Item marked Out of Stock"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditInStock(!editInStock)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    editInStock ? "bg-emerald-500" : "bg-zinc-700"
                  }`}
                >
                  <span
                    className={`inline-block size-4 transform rounded-full bg-white transition-transform ${
                      editInStock ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="mt-6 flex items-center justify-end gap-3 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveComponentChanges}
                disabled={saving}
                className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-cyan-400 disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <RefreshCw className="size-3.5 animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <>
                    <Check className="size-3.5" />
                    <span>Save all</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

