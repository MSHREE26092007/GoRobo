"use client"

import React, { useRef } from "react"
import {
  Download,
  Printer,
  FileText,
  CheckCircle2,
  ShieldCheck,
  Zap,
  Building,
  QrCode,
  Calendar,
  X,
  BadgeCheck,
  Truck,
} from "lucide-react"
import { formatINR } from "@/lib/products"
import { buildOrderInvoicePdfUrl, sanitizeInvoicePdfFilename } from "@/lib/orders-local"
import { GoRoboLogo } from "@/components/gorobo-logo"
import {
  COMPANY_FULL_LEGAL_NAME,
  BRAND_NAME,
  COMPANY_OFFICE_ADDRESS,
  COMPANY_GSTIN,
  COMPANY_CIN,
  COMPANY_STATE_CODE,
  COMPANY_SUPPORT_EMAIL,
  COMPANY_SUPPORT_PHONE,
  COMPANY_WEBSITE,
} from "@/lib/site"

export interface InvoiceItem {
  itemId?: string
  name?: string
  quantity: number
  price?: number
  hsn?: string
}

export interface InvoiceData {
  id: string
  created_at: string
  customer_name: string
  phone: string
  delivery_mode: "normal" | "buzz" | "bolt"
  items: InvoiceItem[]
  subtotal: number
  discount_amount?: number
  delivery_fee?: number
  total?: number
  payment_status?: string | null
  tracking_number?: string | null
  carrier?: string | null
  status: string
  address?: string
  invoice_number?: string | null
  invoice_generated_at?: string | null
  delivered_at?: string | null
  isCustomDraft?: boolean
}

interface InvoiceTemplateProps {
  order: InvoiceData
  onClose?: () => void
  showActions?: boolean
}

export function InvoiceTemplate({ order, onClose, showActions = true }: InvoiceTemplateProps) {
  const invoiceRef = useRef<HTMLDivElement>(null)
  const [downloadingCustom, setDownloadingCustom] = React.useState(false)

  const isDelivered = order.status === "delivered"
  const isCustomInvoice = Boolean(order.isCustomDraft || order.id.startsWith("INV-"))
  const trackingCode = order.tracking_number || order.id.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase()
  const invoiceNo = order.invoice_number || `INV-${trackingCode}-${new Date().getFullYear()}`

  const items = order.items && order.items.length > 0 ? order.items : [
    { name: "Robotics Electronics Component Kit", quantity: 1, price: order.subtotal || 1200, hsn: "8542.31" },
  ]

  const computedItemsSubtotal = items.reduce((sum, it) => sum + (it.price || 0) * it.quantity, 0)
  const subtotal = typeof order.subtotal === "number" && order.subtotal >= 0 ? order.subtotal : computedItemsSubtotal
  const promoDiscount = Math.max(0, Number(order.discount_amount || 0))
  const deliveryFee = Math.max(0, Number(order.delivery_fee || 0))
  const grandTotal = typeof order.total === "number" && order.total >= 0
    ? order.total
    : Math.max(0, subtotal - promoDiscount + deliveryFee)
  const gstPortion = Math.round((grandTotal * 0.18) / 1.18) // 18% GST portion

  const orderDate = new Date(order.created_at).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })

  const deliveredDate = order.delivered_at
    ? new Date(order.delivered_at).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : orderDate

  const invoicePdfUrl = buildOrderInvoicePdfUrl({
    id: order.id,
    customerName: order.customer_name,
    deliveryMode: order.delivery_mode,
    amount: grandTotal,
    status: order.status,
  })
  const invoicePdfFilename = sanitizeInvoicePdfFilename(order.tracking_number || order.id.slice(0, 16))

  const handlePrint = () => {
    window.print()
  }

  const handleCustomPdfDownload = async () => {
    setDownloadingCustom(true)
    try {
      const res = await fetch("/api/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...order,
          subtotal,
          discount_amount: promoDiscount,
          delivery_fee: deliveryFee,
          total: grandTotal,
        }),
      })
      if (!res.ok) {
        window.print()
        return
      }
      const blob = await res.blob()
      const objectUrl = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = objectUrl
      a.download = invoicePdfFilename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(objectUrl)
    } catch {
      window.print()
    } finally {
      setDownloadingCustom(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl rounded-2xl border border-border bg-card p-6 sm:p-8 text-foreground shadow-xl">
      {/* Top action controls */}
      {showActions && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4 print:hidden">
          <div className="flex items-center gap-2">
            <span className={`flex h-2.5 w-2.5 rounded-full ${isDelivered ? "bg-emerald-500 animate-pulse" : "bg-blue-500"}`} />
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {isDelivered ? "Official Tax Invoice (Delivered & Verified)" : "Official Tax Invoice Preview"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
            >
              <Printer className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Print Bill</span>
            </button>

            {isCustomInvoice ? (
              <button
                type="button"
                onClick={handleCustomPdfDownload}
                disabled={downloadingCustom}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{downloadingCustom ? "Generating PDF..." : "Download PDF Invoice"}</span>
              </button>
            ) : (
              <a
                href={invoicePdfUrl}
                download={invoicePdfFilename}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white shadow-md shadow-blue-500/20 hover:bg-blue-500 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PDF Invoice</span>
              </a>
            )}

            {onClose && (
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Close Preview"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Auto-generated delivery notice banner */}
      {isDelivered && (
        <div className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/30 p-3.5 text-emerald-800 dark:text-emerald-300 flex items-center justify-between text-xs print:hidden">
          <div className="flex items-center gap-2">
            <BadgeCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <p className="font-bold">Auto-Generated Certified Tax Invoice</p>
              <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                Generated upon delivery verification on {deliveredDate}. Valid for 100% academic reimbursement, hackathon lab funding &amp; GST ITC.
              </p>
            </div>
          </div>
          <span className="font-mono font-bold bg-emerald-100 dark:bg-emerald-900/60 px-2.5 py-1 rounded-md text-[11px]">
            {invoiceNo}
          </span>
        </div>
      )}

      {/* Printable Invoice Sheet */}
      <div ref={invoiceRef} className="space-y-6 bg-white p-6 sm:p-10 text-slate-900 rounded-xl shadow-sm border border-slate-200">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b border-slate-200 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <GoRoboLogo className="h-7 w-auto text-blue-600" />
              <div>
                <span className="text-xl font-black tracking-tight text-slate-900 block leading-tight">
                  {BRAND_NAME}
                </span>
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  {COMPANY_FULL_LEGAL_NAME}
                </span>
              </div>
            </div>
            <p className="text-xs font-medium text-slate-600 max-w-sm mt-1">
              Reg. Office: {COMPANY_OFFICE_ADDRESS}<br />
              <span className="font-semibold">GSTIN:</span> {COMPANY_GSTIN} &bull; <span className="font-semibold">CIN:</span> {COMPANY_CIN}<br />
              State: {COMPANY_STATE_CODE} &bull; Email: {COMPANY_SUPPORT_EMAIL}<br />
              Helpline: {COMPANY_SUPPORT_PHONE} &bull; Web: {COMPANY_WEBSITE}
            </p>
          </div>

          <div className="sm:text-right">
            <div className={`inline-block rounded-lg px-3 py-1 text-xs font-bold uppercase tracking-wider mb-2 border ${
              isDelivered
                ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                : "bg-blue-50 text-blue-700 border-blue-200"
            }`}>
              {isDelivered ? "Tax Invoice (Delivered)" : "Tax Invoice / Bill"}
            </div>
            <p className="text-xs text-slate-500">Invoice No: <span className="font-mono font-bold text-slate-900">{invoiceNo}</span></p>
            <p className="text-xs text-slate-500">Order ID: <span className="font-mono font-semibold text-slate-700">{order.id}</span></p>
            <p className="text-xs text-slate-500">Order Date: <span className="font-medium text-slate-800">{orderDate}</span></p>
            {isDelivered && (
              <p className="text-xs text-emerald-700 font-semibold">Delivered: <span className="font-bold">{deliveredDate}</span></p>
            )}
          </div>
        </div>

        {/* Customer & Delivery Mode Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 border border-slate-200 text-xs">
          <div>
            <span className="font-bold text-slate-500 uppercase tracking-wider block mb-1">Billed To (Customer):</span>
            <p className="text-sm font-bold text-slate-900">{order.customer_name || "Valued Maker"}</p>
            <p className="text-slate-600">Phone: {order.phone}</p>
            {order.address && <p className="text-slate-600">{order.address}</p>}
            <p className="text-slate-600">Place of Supply: State Code 33 (Tamil Nadu, India)</p>
          </div>

          <div className="sm:text-right flex flex-col justify-between">
            <div>
              <span className="font-bold text-slate-500 uppercase tracking-wider block mb-1">Shipping &amp; Logistics:</span>
              <div className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                {order.delivery_mode === "buzz" ? (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-amber-800 font-semibold">
                    <Zap className="h-3 w-3 text-amber-600 fill-amber-500" />
                    <span>⚡ Buzz Delivery (Chennai 2-4h Express)</span>
                  </span>
                ) : (
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-slate-800 font-semibold">
                    Standard Courier (1-3 Days)
                  </span>
                )}
              </div>
            </div>

            <div className="mt-2 text-slate-600">
              <span>Status: </span>
              <span className={`font-semibold ${isDelivered ? "text-emerald-700 font-bold" : "text-blue-700"}`}>
                {isDelivered ? "Delivered & Verified" : (order.status.toUpperCase() || "PROCESSING")}
              </span>
              <p className="font-mono text-[11px] text-slate-500">
                AWB/Tracking: {trackingCode} {order.carrier ? `(${order.carrier})` : ""}
              </p>
            </div>
          </div>
        </div>

        {/* Items Table with HSN */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-300 bg-slate-100/70 text-slate-700">
                <th className="py-2.5 px-3 font-bold w-10">#</th>
                <th className="py-2.5 px-3 font-bold w-20">HSN</th>
                <th className="py-2.5 px-3 font-bold">Item Description</th>
                <th className="py-2.5 px-3 font-bold text-center">Qty</th>
                <th className="py-2.5 px-3 font-bold text-right">Unit Price</th>
                <th className="py-2.5 px-3 font-bold text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((item, idx) => {
                const itemPrice = item.price || 0
                const itemTotal = itemPrice * item.quantity
                const hsn = item.hsn || (item.itemId?.includes("esp") || item.itemId?.includes("uno") ? "8542.31" : "8501.10")
                return (
                  <tr key={idx} className={idx % 2 === 1 ? "bg-slate-50/50" : ""}>
                    <td className="py-3 px-3 text-slate-500">{idx + 1}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600">{hsn}</td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-slate-900">{item.name || item.itemId || "Electronic Component"}</p>
                      <p className="text-[10px] text-slate-500">Pre-Tested &bull; Quality Checked</p>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-800">{item.quantity}</td>
                    <td className="py-3 px-3 text-right text-slate-700">{formatINR(itemPrice)}</td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900">{formatINR(itemTotal)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Financial Calculation Breakdown */}
        <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-t-2 border-slate-200 pt-4 text-xs">
          <div className="space-y-2 max-w-sm">
            <div className="rounded-lg border border-slate-200 p-3 bg-slate-50 text-[11px] text-slate-600">
              <p className="font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                <span>Go RoBo Quality Guarantee &amp; Policy:</span>
              </p>
              <ul className="list-disc pl-4 space-y-0.5">
                <li>7-day replacement warranty for functionally defective components.</li>
                <li>Components undergo automated pinout &amp; voltage tests before dispatch.</li>
                <li>Certified computer-generated tax invoice for college &amp; business reimbursements.</li>
              </ul>
            </div>
          </div>

          <div className="w-full sm:w-72 space-y-1.5">
            <div className="flex justify-between text-slate-600">
              <span>Order Subtotal:</span>
              <span className="font-semibold text-slate-900">{formatINR(subtotal)}</span>
            </div>
            {promoDiscount > 0 ? (
              <div className="flex justify-between text-emerald-700">
                <span>Discount Applied:</span>
                <span className="font-semibold">- {formatINR(promoDiscount)}</span>
              </div>
            ) : (
              <div className="flex justify-between text-slate-600">
                <span>Shipping &amp; Handling:</span>
                <span className="font-semibold text-slate-900">
                  {deliveryFee > 0 ? formatINR(deliveryFee) : "FREE"}
                </span>
              </div>
            )}
            <div className="flex justify-between text-slate-500 text-[11px]">
              <span>Applicable GST @ 18% (Included):</span>
              <span className="font-mono">{formatINR(gstPortion)}</span>
            </div>
            <div className="border-t border-slate-300 pt-2 flex justify-between text-sm font-black text-slate-950">
              <span>Grand Total:</span>
              <span className="text-blue-700">{formatINR(grandTotal)}</span>
            </div>
            <p className="text-[10px] text-slate-500 text-right">All prices in INR (Indian Rupee)</p>
          </div>
        </div>

        {/* Digital Signature & Verification Footer */}
        <div className="flex flex-col sm:flex-row justify-between items-end border-t border-slate-200 pt-6 text-[11px] text-slate-500">
          <div>
            <p className="font-bold text-slate-700">{COMPANY_FULL_LEGAL_NAME} &bull; {BRAND_NAME}</p>
            <p>Verification Token: <span className="font-mono font-semibold">{invoiceNo}-VERIFIED</span></p>
            <p>This is a computer-certified electronic Tax Invoice. No physical signature required.</p>
          </div>

          <div className="mt-4 sm:mt-0 text-center sm:text-right">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-emerald-800 font-bold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>{isDelivered ? "Delivered & Digitally Certified" : "Digitally Certified & Authorized"}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
