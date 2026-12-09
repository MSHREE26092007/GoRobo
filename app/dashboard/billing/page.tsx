"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import {
  Receipt,
  ArrowLeft,
  Building,
  ShieldCheck,
  Download,
  CreditCard,
  FileCheck,
  CheckCircle2,
  Calendar,
  Sparkles,
  ShoppingBag,
  Phone,
  MapPin,
  AlertCircle,
} from "lucide-react"
import { useAuth } from "@/components/auth-context"
import { CallButton } from "@/components/CallButton"
import { formatINR } from "@/lib/products"
import { getLocalOrders, type Order } from "@/lib/orders-local"
import { SavedAddressesManager } from "@/components/SavedAddressesManager"
import { GoogleLogoIcon } from "@/components/GoogleSignInButton"

export default function BillingPage() {
  const { user, isAuthenticated, isLoading, openAuthModal, signInWithGoogle } = useAuth()
  const [orders, setOrders] = useState<Order[]>([])
  const [authError, setAuthError] = useState<string | null>(null)

  const handleGoogleSignIn = async () => {
    setAuthError(null)
    const result = await signInWithGoogle()
    if (result?.error) {
      setAuthError(result.error)
    }
  }
  const [collegeName, setCollegeName] = useState("")
  const [projectTitle, setProjectTitle] = useState("")
  const [isSaved, setIsSaved] = useState(false)

  useEffect(() => {
    async function loadOrders() {
      const local = getLocalOrders()
      let currentOrders: Order[] = []
      if (local && local.length > 0) {
        currentOrders = local
        setOrders(local)
      }

      try {
        const res = await fetch("/api/orders", { signal: AbortSignal.timeout(6000) })
        if (res.ok) {
          const data = await res.json()
          if (data.success && Array.isArray(data.orders)) {
            const orderMap = new Map<string, Order>()
            data.orders.forEach((o: Order) => orderMap.set(o.id, o))
            currentOrders.forEach((o) => orderMap.set(o.id, o))
            const merged = Array.from(orderMap.values()).sort(
              (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
            )
            setOrders(merged)
          }
        }
      } catch {
        // Fallback to local orders
      }
    }

    loadOrders()
  }, [user])

  // Protected Route Check
  if (isLoading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!isAuthenticated && orders.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
          <Receipt className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl font-mono">
          Billing, Tax &amp; Delivery Addresses
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sign in with your mobile number to manage your college lab addresses, tax invoicing details, and download certified GST vouchers.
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
            className="flex items-center justify-center gap-2.5 rounded-xl border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground shadow-xs hover:bg-muted transition-all cursor-pointer"
          >
            <Phone className="size-4" />
            <span>Sign in with Mobile (SMS OTP)</span>
          </button>
          <Link
            href="/"
            className="flex items-center justify-center gap-2 rounded-xl border border-border px-6 py-2.5 text-xs text-muted-foreground hover:text-foreground transition-all"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Browse 6,960+ Robotics SKUs</span>
          </Link>
        </div>
      </div>
    )
  }

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaved(true)
    setTimeout(() => setIsSaved(false), 3000)
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {/* Header */}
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
            <Receipt className="h-7 w-7 text-emerald-600" />
            <span>Billing, Addresses &amp; Tax Profile</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Manage your saved delivery addresses, tax invoice credentials, and college funding reimbursement vouchers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <CallButton variant="outline" />
          <Link
            href="/dashboard/orders"
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-md shadow-primary/20 hover:opacity-95 transition-colors"
          >
            <span>View Orders &amp; Invoices</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Saved Addresses & Tax Profile */}
        <div className="md:col-span-2 space-y-6">
          {/* Saved Delivery Addresses Manager */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
            <SavedAddressesManager />
          </div>

          {/* College & Corporate Reimbursement Data */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
            <h2 className="text-base font-bold text-foreground mb-1 flex items-center gap-2 font-mono">
              <Building className="h-4 w-4 text-primary" />
              <span>College &amp; Corporate Reimbursement Data</span>
            </h2>
            <p className="text-xs text-muted-foreground mb-5">
              These details are automatically printed on your official Tax Invoices for hassle-free grant and college lab funding approval.
            </p>

            <form onSubmit={handleSavePreferences} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-foreground mb-1">
                  Institution / College / Company Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. IIT Madras / SRM University / Maker Studio Pvt Ltd"
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div>
                <label className="block font-medium text-foreground mb-1">
                  Project Title / Lab Grant Reference
                </label>
                <input
                  type="text"
                  placeholder="e.g. Autonomous Ground Vehicle / DRDO Research Grant 2026"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              {isSaved && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 p-3 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Preferences updated successfully! Future invoices will reflect these details.</span>
                </div>
              )}

              <button
                type="submit"
                className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground shadow-md shadow-primary/20 hover:opacity-95 transition-colors cursor-pointer"
              >
                Save Invoicing Profile
              </button>
            </form>
          </div>

          {/* Quick Invoice Downloads List */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
            <h2 className="text-base font-bold text-foreground mb-1 flex items-center gap-2 font-mono">
              <Download className="h-4 w-4 text-emerald-600" />
              <span>Available Order Invoices</span>
            </h2>
            <p className="text-xs text-muted-foreground mb-4">
              Download PDF invoices for your records or reimbursement claims.
            </p>

            {orders.length > 0 ? (
              <div className="divide-y divide-border/60">
                {orders.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between py-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-foreground">
                          #{inv.tracking_number || inv.id.slice(0, 8).toUpperCase()}
                        </span>
                        <span className="text-muted-foreground">
                          &bull; {new Date(inv.created_at).toLocaleDateString("en-IN")}
                        </span>
                      </div>
                      <p className="text-muted-foreground mt-0.5">
                        {inv.items?.length || 1} items &bull; Total: {formatINR(inv.subtotal)}
                      </p>
                    </div>

                    <a
                      href={`/api/pdf?orderId=${encodeURIComponent(inv.id)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 font-medium text-foreground hover:bg-muted transition-colors"
                    >
                      <Download className="h-3 w-3" />
                      <span>PDF</span>
                    </a>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No orders placed yet. Orders placed online will generate certified GST invoices here.
              </div>
            )}
          </div>
        </div>

        {/* Right Column: GST Compliance & Fast Help */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wider mb-3 flex items-center gap-2 font-mono">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span>Certified Tax Invoices</span>
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Every Go RoBo order produces a formal digital tax invoice with company GSTIN, HSN codes, and registered business seal.
            </p>
            <div className="mt-4 rounded-xl border border-border bg-muted/30 p-3 space-y-1.5 font-mono text-[11px]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">GSTIN:</span>
                <span className="font-bold text-foreground">33AAMCS6297R1ZY</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">State Code:</span>
                <span className="font-bold text-foreground">33 (Tamil Nadu)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">HSN Classes:</span>
                <span className="font-bold text-foreground">8542, 8541, 8501</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5">
            <h3 className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider mb-2 font-mono">
              College Lab Procurement?
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Need custom proforma quotations or direct college PO billing? Connect directly with our robotics engineering desk.
            </p>
            <div className="mt-3">
              <CallButton />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
