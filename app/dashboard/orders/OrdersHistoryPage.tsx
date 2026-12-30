"use client"

import { useState } from "react"
import { useOrderHistory } from "@/components/use-order-history"
import Link from "next/link"
import { redirect, useRouter } from "next/navigation"
import {
  Package,
  ArrowLeft,
  Search,
  Zap,
  ShoppingBag,
} from "lucide-react"
import { useAuth } from "@/components/auth-context"
import { OrderCard } from "@/components/OrderCard"
import { CallButton } from "@/components/CallButton"

export default function OrdersHistoryPage() {
  const router = useRouter()
  const { isAuthenticated, isLoading, openAuthModal } = useAuth()
  const { orders, loadingOrders, notice } = useOrderHistory()
  const [searchQuery, setSearchQuery] = useState("")
  const [filterMode, setFilterMode] = useState<"all" | "buzz" | "delivered" | "processing">("all")

  if (isLoading || loadingOrders) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
      </div>
    )
  }

  if (!isAuthenticated) redirect("/login?next=/dashboard/orders")

  const query = searchQuery.trim().toLowerCase()
  const filteredOrders = orders.filter((order) => {
    const matchesSearch =
      order.id.toLowerCase().includes(query) ||
      order.tracking_number?.toLowerCase().includes(query) ||
      order.items.some((it) => (it.name || it.itemId || "").toLowerCase().includes(query))

    if (!matchesSearch) return false

    if (filterMode === "buzz") return order.delivery_mode === "buzz"
    if (filterMode === "delivered") return order.status === "delivered"
    if (filterMode === "processing") return order.status === "processing" || order.status === "confirmed"

    return true
  })

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {notice}
      {/* Back button & Title */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Dashboard</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground flex items-center gap-2.5">
            <Package className="h-7 w-7 text-blue-600" />
            <span>My Orders</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Download invoices, review line item breakdowns, and track shipments.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <CallButton variant="outline" />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-500 transition-colors"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Shop Components</span>
          </Link>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="mb-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by order ID, tracking code or part..."
            className="w-full rounded-xl border border-border bg-card pl-10 pr-4 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setFilterMode("all")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
              filterMode === "all"
                ? "bg-blue-600 text-white shadow-sm"
                : "border border-border bg-card text-muted-foreground hover:bg-muted"
            }`}
          >
            All Orders ({orders.length})
          </button>
          <button
            onClick={() => setFilterMode("buzz")}
            className={`flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
              filterMode === "buzz"
                ? "bg-amber-600 text-white shadow-sm"
                : "border border-border bg-card text-muted-foreground hover:bg-muted"
            }`}
          >
            <Zap className="h-3 w-3" />
            <span>⚡ Buzz Only</span>
          </button>
          <button
            onClick={() => setFilterMode("delivered")}
            className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
              filterMode === "delivered"
                ? "bg-emerald-600 text-white shadow-sm"
                : "border border-border bg-card text-muted-foreground hover:bg-muted"
            }`}
          >
            Delivered
          </button>
        </div>
      </div>

      <p className="mb-4 text-sm text-muted-foreground">
        Ordered with just a phone number?{" "}
        <button onClick={openAuthModal} className="font-semibold text-blue-600 underline">
          Sign in with the checkout number
        </button>
      </p>
      {orders.length === 0 ? (
        !notice && <p className="py-8 text-center text-muted-foreground">No orders yet for this account.</p>
      ) : filteredOrders.length > 0 ? (
        <div className="space-y-4">
          {filteredOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              onTrack={(code) => router.push("/track?code=" + encodeURIComponent(code))}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <Package className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-foreground">No orders matching your criteria</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Try adjusting your search query or clear the filter to view all past orders.
          </p>
          <button
            onClick={() => {
              setSearchQuery("")
              setFilterMode("all")
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
          >
            Reset Filters
          </button>
        </div>
      )}
    </div>
  )
}
