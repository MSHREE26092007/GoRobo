"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Package,
  Receipt,
  User,
  ShieldCheck,
  Zap,
  TrendingUp,
  Clock,
  Download,
  PhoneCall,
  ExternalLink,
  ChevronRight,
  ArrowRight,
  LogOut,
  Mail,
  Calendar,
  Phone,
  AlertCircle,
} from "lucide-react"
import { useAuth } from "@/components/auth-context"
import { CallButton } from "@/components/CallButton"
import { GoogleLogoIcon } from "@/components/GoogleSignInButton"
import {
  buildOrderInvoicePdfUrl,
  getLocalOrders,
  Order,
  phonesMatchCanonically,
  sanitizeInvoicePdfFilename,
} from "@/lib/orders-local"
import { formatINR } from "@/lib/products"

export default function DashboardOverviewPage() {
  const router = useRouter()
  const { user, isAuthenticated, isLoading, openAuthModal, signInWithGoogle, signOut } = useAuth()
  const [orders, setOrders] = useState<Order[]>([])
  const [authError, setAuthError] = useState<string | null>(null)

  const handleGoogleSignIn = async () => {
    setAuthError(null)
    const result = await signInWithGoogle()
    if (result?.error) {
      setAuthError(result.error)
    }
  }

  useEffect(() => {
    if (isLoading) return

    let active = true
    const controller = new AbortController()

    async function loadOrders() {
      const userEmail = (user?.email || "").toLowerCase()
      const userId = user?.uid

      const isUserOrder = (o: Order) => {
        if (!user) return true // guest sees current guest-scoped device orders only
        if (userId && o.user_id === userId) return true
        if (userEmail && (o.customer_email || "").toLowerCase() === userEmail) return true
        if (user.phone && phonesMatchCanonically(user.phone, o.phone)) return true
        return false
      }

      // 1. Always replace displayed orders for the active identity (clearing prior user's view even if empty)
      const local = getLocalOrders().filter(isUserOrder)
      setOrders(local)

      if (!user) return

      // 2. Fetch latest server orders (scoped to logged-in user)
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
            const orderMap = new Map<string, Order>()
            serverFiltered.forEach((o: Order) => orderMap.set(o.id, o))
            local.forEach((o) => orderMap.set(o.id, o))
            const merged = Array.from(orderMap.values()).sort(
              (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
            )
            setOrders(merged)
          }
        }
      } catch {
        // Ignore abort/offline fallback; local state already matches active scope
      }
    }

    loadOrders()
    return () => {
      active = false
      controller.abort()
    }
  }, [user, isLoading])

  // Protected Route Check
  if (isLoading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          <p className="text-sm text-muted-foreground">Verifying Go RoBo Session...</p>
        </div>
      </div>
    )
  }

  if (!isAuthenticated && orders.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-600">
          <ShieldCheck className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
          Customer Dashboard
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sign in with your mobile number or Google account to access your orders, automated tax invoices, and hardware support desk.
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
            <Package className="h-4 w-4" />
            <span>Browse Products Catalog</span>
          </Link>
        </div>
      </div>
    )
  }

  const totalSpent = orders.reduce((sum, o) => sum + (o.subtotal || 0), 0)
  const deliveredCount = orders.filter((o) => o.status === "delivered").length

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Welcome Banner & Profile Card */}
      <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6 rounded-3xl border border-border/80 bg-gradient-to-br from-card via-card to-blue-500/5 p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-4">
          {user?.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={user.name || "User"}
              className="h-16 w-16 rounded-2xl border-2 border-blue-500/30 object-cover shadow-sm"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-600 border border-blue-500/20 font-bold text-xl">
              <User className="h-8 w-8" />
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-foreground">
                {user?.name || "Local Maker Session"}
              </h1>
              <span className="rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                {user ? "Cloud Account" : "Local Device"}
              </span>
            </div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
              <Mail className="h-3.5 w-3.5" />
              <span>{user?.email || "Orders stored on this device"}</span>
              {user?.uid && (
                <>
                  <span>&bull;</span>
                  <span className="font-mono">UID: {user.uid.slice(0, 14)}...</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <CallButton variant="primary" />
          {user ? (
            <button
              onClick={() => signOut()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              onClick={openAuthModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/40 bg-blue-500/10 px-3.5 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 transition-colors cursor-pointer"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Orders Placed</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
              <Package className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-foreground">{orders.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">{deliveredCount} delivered successfully</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Lifetime Component Spend</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-foreground">{formatINR(totalSpent)}</p>
          <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">Flat 2% promo savings applied</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Official Invoices Available</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-foreground">{orders.length} Ready</p>
          <Link
            href="/dashboard/orders"
            className="mt-1 inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
          >
            <span>View Orders &amp; Invoices</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Navigation Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        <Link
          href="/dashboard/orders"
          className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 hover:border-blue-500/50 hover:bg-muted/40 transition-all"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Package className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-bold text-foreground">Orders &amp; Invoices Hub</h3>
              <p className="text-xs text-muted-foreground">Download official PDF bills for college &amp; company reimbursements.</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-foreground transition-transform group-hover:translate-x-1" />
        </Link>

        <Link
          href="/dashboard/billing"
          className="group flex items-center justify-between rounded-2xl border border-border bg-card p-5 hover:border-emerald-500/50 hover:bg-muted/40 transition-all"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
              <Receipt className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-bold text-foreground">Billing &amp; Tax Overview</h3>
              <p className="text-xs text-muted-foreground">Manage billing details, payment vouchers, and export monthly ledger reports.</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-foreground transition-transform group-hover:translate-x-1" />
        </Link>
      </div>

      {/* Recent Orders Preview */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-foreground">Recent Order Invoices</h2>
          <Link
            href="/dashboard/orders"
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
          >
            <span>View All Orders</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {orders.length > 0 ? (
          <div className="divide-y divide-border/60 rounded-2xl border border-border bg-card overflow-hidden">
            {orders.slice(0, 3).map((o) => (
              <div key={o.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-foreground">
                      #{o.tracking_number || o.id.slice(0, 8).toUpperCase()}
                    </span>
                    {o.delivery_mode === "buzz" && (
                      <span className="rounded bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                        ⚡ Buzz Express
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground mt-0.5">
                    {o.items?.length || 1} component items &bull; Placed on{" "}
                    {new Date(o.created_at).toLocaleDateString("en-IN")}
                  </p>
                </div>

                <div className="flex items-center gap-3 sm:text-right">
                  <div>
                    <span className="block font-bold text-foreground">{formatINR(o.subtotal)}</span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium capitalize">
                      {o.status || "Confirmed"}
                    </span>
                  </div>

                  <a
                    href={buildOrderInvoicePdfUrl({
                      id: o.id,
                      customerName: o.customer_name,
                      deliveryMode: o.delivery_mode,
                      amount: o.subtotal,
                      status: o.status,
                    })}
                    download={sanitizeInvoicePdfFilename(o.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 font-medium text-foreground hover:bg-muted transition-colors"
                  >
                    <Download className="h-3.5 w-3.5 text-blue-500" />
                    <span>Download Bill</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-card p-8 text-center">
            <Package className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
            <p className="text-sm font-semibold text-foreground">No orders placed yet</p>
            <p className="text-xs text-muted-foreground mt-1">Browse our electronics catalog and place your first order!</p>
            <Link
              href="/"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-500 transition-colors"
            >
              <span>Explore Products</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
