"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import {
  Package,
  ArrowLeft,
  Search,
  Filter,
  Download,
  Receipt,
  FileCheck,
  ShieldCheck,
  Zap,
  ShoppingBag,
  Phone,
  AlertCircle,
} from "lucide-react"
import { useAuth } from "@/components/auth-context"
import { OrderCard } from "@/components/OrderCard"
import { getLocalOrders, Order, phonesMatchCanonically } from "@/lib/orders-local"
import { InvoiceData } from "@/components/InvoiceTemplate"
import { CallButton } from "@/components/CallButton"
import { GoogleLogoIcon } from "@/components/GoogleSignInButton"

export default function OrdersHistoryPage() {
  const { user, isAuthenticated, isLoading, openAuthModal, signInWithGoogle } = useAuth()
  const [orders, setOrders] = useState<InvoiceData[]>([])
  const [authError, setAuthError] = useState<string | null>(null)

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("auth_error")
    if (!param) return
    const map: Record<string, string> = {
      google_not_configured:
        "Google Sign-In is waiting for your Google Client ID & Secret in Admin (/admin -> Alerts & Google Auth).",
      oauth_denied: "Google sign-in was cancelled.",
      google_exchange_failed: "Google verification failed. Please check your Authorized Redirect URI and try again.",
      invalid_oauth_state: "Sign-in session expired. Please try Continue with Google again.",
      state_mismatch: "Sign-in security state mismatch. Please try again.",
      missing_code: "Google did not return an authorization code. Please try again.",
      email_account_conflict:
        "This email is already linked to another account. Please sign in with your original account first.",
    }
    const msg = Object.hasOwn(map, param)
      ? map[param]
      : "Google sign-in could not be completed. Please try again."
    Promise.resolve().then(() => setAuthError(msg))
  }, [])

  const handleGoogleSignIn = async () => {
    setAuthError(null)
    const result = await signInWithGoogle()
    if (result?.error) {
      setAuthError(result.error)
    }
  }
  const [searchQuery, setSearchQuery] = useState("")
  const [filterMode, setFilterMode] = useState<"all" | "buzz" | "delivered" | "processing">("all")

  useEffect(() => {
    if (isLoading) return

    let active = true
    const controller = new AbortController()

    async function loadOrders() {
      const userEmail = (user?.email || "").toLowerCase()
      const userId = user?.uid

      const isUserOrder = (o: {
        user_id?: string | null
        customer_email?: string | null
        phone?: string | null
      }) => {
        if (!user) return true // guest sees current guest-scoped device orders only
        if (userId && o.user_id === userId) return true
        if (userEmail && (o.customer_email || "").toLowerCase() === userEmail) return true
        if (user.phone && phonesMatchCanonically(user.phone, o.phone)) return true
        return false
      }

      // 1. Always replace displayed orders for the active identity
      const rawOrders = getLocalOrders().filter(isUserOrder)
      const currentOrders: InvoiceData[] = rawOrders.map((o) => ({
        id: o.id,
        created_at: o.created_at,
        customer_name: o.customer_name || user?.name || "Customer",
        phone: o.phone || "+91 91504 74495",
        delivery_mode: o.delivery_mode || "normal",
        items: o.items || [],
        subtotal: o.subtotal || 0,
        status: o.status || "pending",
        tracking_number: o.tracking_number,
        carrier: o.carrier,
      }))
      setOrders(currentOrders)

      if (!user) return

      // 2. Refresh from server orders API (scoped to logged-in user) to capture cloud updates
      try {
        const queryParams = new URLSearchParams()
        if (user.uid) queryParams.set("userId", user.uid)
        if (user.phone) queryParams.set("phone", user.phone)
        if (user.email) queryParams.set("email", user.email)
        const url = queryParams.toString() ? `/api/orders?${queryParams.toString()}` : "/api/orders"

        const timer = setTimeout(() => controller.abort(), 6000)
        const res = await fetch(url, { signal: controller.signal })
        clearTimeout(timer)
        if (!active) return

        if (res.ok) {
          const data = await res.json()
          if (!active) return
          if (data.success && Array.isArray(data.orders)) {
            const serverFiltered = data.orders.filter(isUserOrder)
            const serverMapped: InvoiceData[] = serverFiltered.map((o: Order) => ({
              id: o.id,
              created_at: o.created_at,
              customer_name: o.customer_name || user?.name || "Customer",
              phone: o.phone || "+91 91504 74495",
              delivery_mode: o.delivery_mode || "normal",
              items: o.items || [],
              subtotal: o.subtotal || 0,
              status: o.status || "pending",
              tracking_number: o.tracking_number,
              carrier: o.carrier,
            }))
            const orderMap = new Map<string, InvoiceData>()
            serverMapped.forEach((o) => orderMap.set(o.id, o))
            currentOrders.forEach((o) => orderMap.set(o.id, o))
            const merged = Array.from(orderMap.values()).sort(
              (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
            )
            setOrders(merged)
          }
        }
      } catch {
        // Ignore abort/offline fallback; local state already reflects current identity
      }
    }

    loadOrders()
    return () => {
      active = false
      controller.abort()
    }
  }, [user, isLoading])

  // Protected Route Check: Allow viewing local orders on this device even if not logged in to Google
  if (isLoading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
      </div>
    )
  }

  if (!isAuthenticated && orders.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-600">
          <Receipt className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
          Order Invoices &amp; History
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sign in with your mobile number or Google account, or explore the catalog to place an order.
        </p>

        {authError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-left text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        <div className="mt-8 flex flex-col gap-3">
          <button
            onClick={handleGoogleSignIn}
            className="flex items-center justify-center gap-3 rounded-xl border border-border bg-white text-neutral-900 px-6 py-3 text-sm font-bold shadow-md hover:bg-neutral-100 transition-all cursor-pointer"
          >
            <GoogleLogoIcon className="h-5 w-5" />
            <span>Continue with Google</span>
          </button>
          <button
            onClick={openAuthModal}
            className="flex items-center justify-center gap-2.5 rounded-xl border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground shadow-sm hover:bg-muted transition-all cursor-pointer"
          >
            <Phone className="h-4 w-4" />
            <span>Sign in with Mobile (SMS OTP)</span>
          </button>
          <Link
            href="/"
            className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-500 transition-all"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Browse Products Catalog</span>
          </Link>
        </div>
      </div>
    )
  }

  // Filter orders
  const filteredOrders = orders.filter((order) => {
    const matchesSearch =
      order.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      order.items.some((it) => (it.name || it.itemId || "").toLowerCase().includes(searchQuery.toLowerCase()))

    if (!matchesSearch) return false

    if (filterMode === "buzz") return order.delivery_mode === "buzz"
    if (filterMode === "delivered") return order.status === "delivered"
    if (filterMode === "processing") return order.status === "processing" || order.status === "confirmed"

    return true
  })

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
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
            <span>Order History &amp; Invoice Center</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Download certified invoices, review line item breakdowns, and track shipments.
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
            placeholder="Search by order ID or component name..."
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

      {/* Orders List */}
      {filteredOrders.length > 0 ? (
        <div className="space-y-4">
          {filteredOrders.map((order) => (
            <OrderCard key={order.id} order={order} />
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
