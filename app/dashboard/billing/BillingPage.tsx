"use client"

import { redirect } from "next/navigation"
import { useOrderHistory } from "@/components/use-order-history"
import Link from "next/link"
import {
  Receipt,
  ArrowLeft,
  Building,
  ShieldCheck,
  Download,
} from "lucide-react"
import { useAuth } from "@/components/auth-context"
import { CallButton } from "@/components/CallButton"
import { formatINR } from "@/lib/products"
import { INVOICE_NOTE } from "@/lib/store-facts"
import { SavedAddressesManager } from "@/components/SavedAddressesManager"

export default function BillingPage() {
  const { isAuthenticated, isLoading } = useAuth()
  const { orders, loadingOrders, notice } = useOrderHistory()
  if (isLoading || loadingOrders) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!isAuthenticated) redirect("/login?next=/dashboard/billing")

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {notice}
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
            <span>Billing &amp; Addresses</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Manage your saved delivery addresses and download your invoices.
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
              <span>Invoices for a College or Company</span>
            </h2>
            <p className="text-xs text-muted-foreground mb-4">
              Your invoices below use the name, phone and delivery address from your order. To show the name of your lab or institution, use it as the recipient when you save an address above.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <CallButton variant="outline" topic="Invoice for a college or company" />
            </div>
          </div>

          {/* Quick Invoice Downloads List */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
            <h2 className="text-base font-bold text-foreground mb-1 flex items-center gap-2 font-mono">
              <Download className="h-4 w-4 text-emerald-600" />
              <span>Available Order Invoices</span>
            </h2>
            <p className="text-xs text-muted-foreground mb-4">
              Download PDF invoices for your records.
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
                No orders placed yet. Orders placed online will show their invoices here.
              </div>
            )}
          </div>
        </div>

        {/* Right Column: About the invoices & Fast Help */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wider mb-3 flex items-center gap-2 font-mono">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span>About Our Invoices</span>
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {INVOICE_NOTE}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5">
            <h3 className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider mb-2 font-mono">
              Buying for a college lab?
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Need a quotation for a list of parts? Contact our support desk.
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
