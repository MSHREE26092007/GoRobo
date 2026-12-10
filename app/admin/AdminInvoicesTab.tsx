"use client"

import { useState, useEffect, useId } from "react"
import {
  FileText,
  Printer,
  Download,
  Plus,
  Trash2,
  Search,
  CheckCircle2,
  Sparkles,
  Building,
  User,
  Phone,
  MapPin,
  Mail,
  IndianRupee,
  Layers,
  ArrowRight,
  RefreshCw,
  Eye,
} from "lucide-react"
import type { Order } from "@/lib/orders-local"
import { InvoiceTemplate, type InvoiceData } from "@/components/InvoiceTemplate"

interface AdminInvoicesTabProps {
  orders: Order[]
  onOpenInvoiceModal: (order: Order | InvoiceData) => void
  onCreateOrder?: (orderInput: any) => Promise<any>
}

function formatINR(n: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n)
}

interface CustomLineItem {
  id: string
  name: string
  quantity: number
  price: number
}

export function AdminInvoicesTab({ orders, onOpenInvoiceModal, onCreateOrder }: AdminInvoicesTabProps) {
  const [activeSubTab, setActiveSubTab] = useState<"existing" | "custom">("existing")
  const [searchOrder, setSearchOrder] = useState("")

  // Custom Invoice Builder state
  const [custName, setCustName] = useState("")
  const [custPhone, setCustPhone] = useState("")
  const [custEmail, setCustEmail] = useState("")
  const [custAddress, setCustAddress] = useState("")
  const [deliveryMode, setDeliveryMode] = useState<"normal" | "buzz" | "bolt">("normal")
  const [customInvoiceNo, setCustomInvoiceNo] = useState(
    () => `INV-GRB-${Date.now().toString(36).toUpperCase()}`
  )

  // Items in custom invoice
  const [lineItems, setLineItems] = useState<CustomLineItem[]>([
    { id: "1", name: "Arduino Uno R3 Compatible Board", quantity: 1, price: 549 },
  ])

  // Catalog item search for adding to invoice
  const [catalogSearch, setCatalogSearch] = useState("")
  const [catalogResults, setCatalogResults] = useState<any[]>([])
  const [searchingCatalog, setSearchingCatalog] = useState(false)
  const [saveAsOrder, setSaveAsOrder] = useState(false)
  const [savingOrder, setSavingOrder] = useState(false)
  const [customSuccessNotice, setCustomSuccessNotice] = useState<string | null>(null)

  const searchOrderInputId = useId()
  const custNameInputId = useId()
  const custPhoneInputId = useId()
  const custEmailInputId = useId()
  const custAddressInputId = useId()
  const deliveryModeSelectId = useId()
  const customInvoiceNoInputId = useId()
  const catalogSearchInputId = useId()

  // Search catalog items when typing in builder
  useEffect(() => {
    if (!catalogSearch.trim() || catalogSearch.length < 2) {
      setCatalogResults([])
      return
    }
    const t = setTimeout(async () => {
      setSearchingCatalog(true)
      try {
        const res = await fetch(`/api/admin/components?limit=8&search=${encodeURIComponent(catalogSearch)}`)
        const data = await res.json()
        if (data.success && Array.isArray(data.items)) {
          setCatalogResults(data.items)
        }
      } catch (err) {
        console.error(err)
      } finally {
        setSearchingCatalog(false)
      }
    }, 250)
    return () => clearTimeout(t)
  }, [catalogSearch])

  const addLineItemFromCatalog = (item: any) => {
    setLineItems((prev) => [
      ...prev,
      {
        id: String(item.id || Date.now()),
        name: item.name,
        quantity: 1,
        price: Number(item.price) || 0,
      },
    ])
    setCatalogSearch("")
    setCatalogResults([])
  }

  const addEmptyLineItem = () => {
    setLineItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        name: "Electronic Component / Sensor",
        quantity: 1,
        price: 100,
      },
    ])
  }

  const updateLineItem = (index: number, field: keyof CustomLineItem, val: any) => {
    setLineItems((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: val }
      return next
    })
  }

  const removeLineItem = (index: number) => {
    setLineItems((prev) => prev.filter((_, i) => i !== index))
  }

  // Financial calculations (matches authoritative checkout subtotal without phantom discounts)
  const subtotal = Math.round(
    lineItems.reduce((acc, it) => acc + Math.round((Number(it.price) || 0) * 100) * (Number(it.quantity) || 1), 0)
  ) / 100
  const discount = 0
  const grandTotal = Math.max(0, subtotal - discount)
  const gstPortion = Math.round((grandTotal * 0.18) / 1.18)

  const handleGenerateCustomInvoice = async () => {
    setCustomSuccessNotice(null)
    if (!custName.trim() || !custPhone.trim()) {
      alert("Please enter customer name and phone number.")
      return
    }
    if (lineItems.length === 0) {
      alert("Please add at least one item to the invoice.")
      return
    }

    const invoiceData: InvoiceData = {
      id: customInvoiceNo,
      created_at: new Date().toISOString(),
      customer_name: custName.trim(),
      phone: custPhone.trim(),
      delivery_mode: deliveryMode,
      items: lineItems.map((it) => ({
        itemId: it.id,
        name: it.name,
        quantity: it.quantity,
        price: it.price,
      })),
      subtotal,
      discount_amount: discount,
      total: grandTotal,
      status: "confirmed",
      address: custAddress.trim() || undefined,
      invoice_number: customInvoiceNo,
      invoice_generated_at: new Date().toISOString(),
      isCustomDraft: true,
    }

    // Optionally save as new order in database (must pass server validation & return saved order)
    if (saveAsOrder && onCreateOrder) {
      setSavingOrder(true)
      try {
        const createdOrder = await onCreateOrder({
          customer_name: custName.trim(),
          phone: custPhone.trim(),
          delivery_mode: deliveryMode,
          items: lineItems.map((it) => ({
            itemId: it.id,
            name: it.name,
            quantity: it.quantity,
            price: it.price,
          })),
          subtotal,
          doorstep_address: custAddress.trim() || null,
          customer_email: custEmail.trim() || null,
          notes: `Custom Invoice: ${customInvoiceNo}`,
        })
        if (!createdOrder || !createdOrder.id) {
          throw new Error("Order could not be persisted on server. Check that every item exists in the catalog.")
        }
        setCustomSuccessNotice(`Order saved (#${createdOrder.tracking_number || createdOrder.id.slice(0, 8).toUpperCase()})!`)
        onOpenInvoiceModal({
          ...createdOrder,
          invoice_number: createdOrder.invoice_number || customInvoiceNo,
          address: createdOrder.doorstep_address || custAddress.trim() || undefined,
          isCustomDraft: false,
        })
        return
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to save order to database."
        alert(`Save as Order failed: ${msg}`)
        return
      } finally {
        setSavingOrder(false)
      }
    }

    onOpenInvoiceModal(invoiceData)
  }

  // Filter existing orders for the order list
  const filteredOrders = orders.filter((o) => {
    if (!searchOrder) return true
    const q = searchOrder.toLowerCase()
    return (
      o.id.toLowerCase().includes(q) ||
      o.customer_name.toLowerCase().includes(q) ||
      o.phone.includes(q)
    )
  })

  return (
    <div className="space-y-6">
      {/* ── Sub Navigation Tabs ── */}
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveSubTab("existing")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
              activeSubTab === "existing"
                ? "bg-cyan-500 text-black shadow-lg shadow-cyan-500/20"
                : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
            }`}
          >
            <FileText className="size-4" />
            <span>Generate from Orders ({orders.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab("custom")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
              activeSubTab === "custom"
                ? "bg-cyan-500 text-black shadow-lg shadow-cyan-500/20"
                : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Plus className="size-4" />
            <span>Custom Invoice Builder</span>
          </button>
        </div>

        <span className="hidden text-xs text-slate-400 sm:inline-block">
          Official GST Compliant Invoices with Print & PDF Support
        </span>
      </div>

      {/* ── TAB 1: Existing Orders Invoices ── */}
      {activeSubTab === "existing" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <label htmlFor={searchOrderInputId} className="sr-only">Search orders for invoice</label>
              <input
                id={searchOrderInputId}
                type="text"
                placeholder="Search by order ID, customer name, phone..."
                value={searchOrder}
                onChange={(e) => setSearchOrder(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/40 py-2 pl-9 pr-4 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <p className="text-xs text-slate-400">
              Showing {filteredOrders.length} orders
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-black/40 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="py-3 pl-4 pr-3">Order ID / Date</th>
                    <th className="px-3 py-3">Customer</th>
                    <th className="px-3 py-3">Delivery</th>
                    <th className="px-3 py-3">Components</th>
                    <th className="px-3 py-3 text-right">Amount</th>
                    <th className="px-3 py-3 text-center">Status</th>
                    <th className="py-3 pl-3 pr-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredOrders.map((ord) => (
                    <tr key={ord.id} className="transition-colors hover:bg-white/[0.03]">
                      <td className="py-3 pl-4 pr-3">
                        <p className="font-mono text-xs font-semibold text-white">
                          #{ord.id.slice(0, 10).toUpperCase()}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {new Date(ord.created_at).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-white">{ord.customer_name}</p>
                        <p className="font-mono text-xs text-slate-400">{ord.phone}</p>
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-block rounded-md bg-white/5 px-2 py-0.5 text-xs font-medium uppercase text-slate-300">
                          {ord.delivery_mode}
                        </span>
                      </td>
                      <td className="px-3 py-3 max-w-xs">
                        <p className="font-mono text-xs text-slate-300">
                          {ord.items ? ord.items.length : 1} items
                        </p>
                        {ord.items && ord.items.length > 0 && (
                          <div className="mt-1 space-y-0.5 text-[11px] text-slate-400">
                            {ord.items.map((it, idx) => (
                              <p key={idx} className="whitespace-normal break-words leading-snug">
                                • {it.name || it.itemId} × {it.quantity}
                              </p>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-sm font-semibold text-emerald-400">
                        {formatINR(ord.subtotal)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className="inline-block rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium capitalize text-slate-300">
                          {ord.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-4 text-center">
                        <button
                          onClick={() => onOpenInvoiceModal(ord)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-400 transition-colors hover:bg-cyan-500 hover:text-black"
                        >
                          <Printer className="size-3.5" />
                          <span>Generate Invoice</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: Custom Invoice Builder ── */}
      {activeSubTab === "custom" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left 2 Cols: Form & Line Items */}
          <div className="space-y-6 lg:col-span-2">
            {/* Customer Details Box */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-sm">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <User className="size-4 text-cyan-400" />
                <span>Customer & Delivery Details</span>
              </h3>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor={custNameInputId} className="block text-xs font-medium text-slate-300">
                    Customer Full Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    id={custNameInputId}
                    type="text"
                    placeholder="e.g. Rahul Sharma"
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor={custPhoneInputId} className="block text-xs font-medium text-slate-300">
                    Phone Number <span className="text-red-400">*</span>
                  </label>
                  <input
                    id={custPhoneInputId}
                    type="tel"
                    placeholder="e.g. 9876543210"
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor={custEmailInputId} className="block text-xs font-medium text-slate-300">
                    Email Address (Optional)
                  </label>
                  <input
                    id={custEmailInputId}
                    type="email"
                    placeholder="e.g. rahul@example.com"
                    value={custEmail}
                    onChange={(e) => setCustEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor={deliveryModeSelectId} className="block text-xs font-medium text-slate-300">
                    Delivery Speed Mode
                  </label>
                  <select
                    id={deliveryModeSelectId}
                    value={deliveryMode}
                    onChange={(e) => setDeliveryMode(e.target.value as any)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  >
                    <option value="normal">Normal Standard Delivery (2-4 Days)</option>
                    <option value="buzz">Buzz Express Delivery (1-2 Days)</option>
                    <option value="bolt">Bolt Hyperlocal Delivery (Same Day)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor={custAddressInputId} className="block text-xs font-medium text-slate-300">
                    Delivery Doorstep Address
                  </label>
                  <textarea
                    id={custAddressInputId}
                    rows={2}
                    placeholder="Flat/House No, Building, Street, Area, City, Pincode"
                    value={custAddress}
                    onChange={(e) => setCustAddress(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor={customInvoiceNoInputId} className="block text-xs font-medium text-slate-300">
                    Invoice Serial Number
                  </label>
                  <input
                    id={customInvoiceNoInputId}
                    type="text"
                    value={customInvoiceNo}
                    onChange={(e) => setCustomInvoiceNo(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-sm text-cyan-400 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Line Items Box */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Layers className="size-4 text-cyan-400" />
                  <span>Invoice Component Items ({lineItems.length})</span>
                </h3>

                <button
                  type="button"
                  onClick={addEmptyLineItem}
                  className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <Plus className="size-3.5" />
                  <span>Add Custom Item</span>
                </button>
              </div>

              {/* Add item from catalog search */}
              <div className="relative mt-4">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <label htmlFor={catalogSearchInputId} className="sr-only">Search catalog to add item</label>
                <input
                  id={catalogSearchInputId}
                  type="text"
                  placeholder="Type to search and add from 6,569+ Go RoBo components..."
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  className="w-full rounded-xl border border-cyan-500/30 bg-black/60 py-2.5 pl-9 pr-4 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                />

                {/* Autocomplete dropdown */}
                {catalogResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border border-white/15 bg-zinc-950 p-2 shadow-2xl">
                    {catalogResults.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => addLineItemFromCatalog(it)}
                        className="flex w-full items-center justify-between rounded-lg p-2 text-left text-xs transition-colors hover:bg-white/10"
                      >
                        <div className="min-w-0 pr-3">
                          <p className="whitespace-normal break-words leading-snug font-medium text-white">{it.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {it.category} • ID: {it.id}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono font-bold text-emerald-400">
                          {formatINR(it.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Line items table */}
              <div className="mt-4 space-y-2">
                {lineItems.map((item, idx) => (
                  <div
                    key={item.id + idx}
                    className="flex flex-col gap-2 rounded-xl border border-white/5 bg-black/40 p-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex-1">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateLineItem(idx, "name", e.target.value)}
                        className="w-full rounded-lg border border-transparent bg-transparent text-sm font-medium text-white focus:border-cyan-500 focus:bg-white/5 focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-slate-400">Qty:</span>
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => updateLineItem(idx, "quantity", Math.max(1, Number(e.target.value)))}
                          className="w-16 rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-center font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="text-xs text-slate-400">Price:</span>
                        <input
                          type="number"
                          min="0"
                          value={item.price}
                          onChange={(e) => updateLineItem(idx, "price", Math.max(0, Number(e.target.value)))}
                          className="w-24 rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-right font-mono text-sm font-semibold text-emerald-400 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>

                      <span className="w-20 text-right font-mono text-xs font-bold text-white">
                        {formatINR(item.price * item.quantity)}
                      </span>

                      <button
                        type="button"
                        onClick={() => removeLineItem(idx)}
                        className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-red-500/20 hover:text-red-400"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Col: Invoice Summary & Action */}
          <div className="space-y-6">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-sm">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <IndianRupee className="size-4 text-emerald-400" />
                <span>Invoice Breakdown</span>
              </h3>

              <div className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between text-slate-300">
                  <span>Gross Subtotal</span>
                  <span className="font-mono text-white">{formatINR(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Promo / Maker Discount (2%)</span>
                  <span className="font-mono text-red-400">-{formatINR(discount)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Included GST (18%)</span>
                  <span className="font-mono text-slate-300">{formatINR(gstPortion)}</span>
                </div>
                <div className="border-t border-white/10 pt-3 flex justify-between font-bold text-base text-white">
                  <span>Net Payable Total</span>
                  <span className="font-mono text-emerald-400">{formatINR(grandTotal)}</span>
                </div>
              </div>

              {/* Save as order toggle */}
              <div className="mt-6 flex items-center justify-between rounded-xl border border-white/10 bg-black/40 p-3">
                <div>
                  <p className="text-xs font-medium text-white">Save as Live Order</p>
                  <p className="text-[11px] text-slate-400">Adds directly to Ongoing Orders tab</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSaveAsOrder(!saveAsOrder)}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    saveAsOrder ? "bg-cyan-500" : "bg-zinc-700"
                  }`}
                >
                  <span
                    className={`inline-block size-3.5 transform rounded-full bg-white transition-transform ${
                      saveAsOrder ? "translate-x-4" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Action Button */}
              <button
                type="button"
                onClick={handleGenerateCustomInvoice}
                disabled={savingOrder}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 py-3 text-sm font-bold text-black transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:opacity-50"
              >
                {savingOrder ? (
                  <>
                    <RefreshCw className="size-4 animate-spin" />
                    <span>Saving Order…</span>
                  </>
                ) : (
                  <>
                    <Printer className="size-4" />
                    <span>Preview & Print Official Invoice</span>
                  </>
                )}
              </button>

              {customSuccessNotice && (
                <p className="mt-3 text-center text-xs text-emerald-400">{customSuccessNotice}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

