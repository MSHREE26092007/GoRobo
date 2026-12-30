"use client"

import React, { useCallback, useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Package,
  Search,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  X,
} from "lucide-react"
import { formatINR } from "@/lib/products"
import { useAuth } from "@/components/auth-context"
import type { ReceivedComponentPhotoRecord } from "@/lib/received-photos-db"

interface OrderLookupItem {
  itemId: string
  name: string
  quantity: number
  price: number
}

interface OrderLookupInfo {
  id: string
  tracking_number: string | null
  customer_name: string
  phone_masked: string
  delivery_mode: string
  status: string
  subtotal: number
  created_at: string
  items: OrderLookupItem[]
  requires_auth?: boolean
  parcel_verified: boolean
  code_issued: boolean
  code_locked: boolean
}

interface StagedPhoto {
  localId: string
  itemId: string
  itemName: string
  imageDataUrl: string
  caption: string
  fileName: string
}

const ALL_KIT_ID = "all-components"
const ALL_KIT_LABEL = "All Received Components (Complete Kit)"
const MAX_UPLOAD_JSON_BYTES = 2_500_000

/** Splits staged photos into size-bounded batches so every request clears Vercel's 4.5 MB limit. */
function chunkPhotosByPayloadLimit(
  photos: StagedPhoto[],
  basePayload: { codeOrOrderId: string; customerNote?: string }
): StagedPhoto[][] {
  const baseBytes = JSON.stringify({ ...basePayload, photos: [] }).length
  const chunks: StagedPhoto[][] = []
  let current: StagedPhoto[] = []
  let currentBytes = baseBytes

  for (const photo of photos) {
    const itemBytes =
      JSON.stringify({
        itemId: photo.itemId,
        itemName: photo.itemName,
        imageDataUrl: photo.imageDataUrl,
        caption: photo.caption.trim() || undefined,
      }).length + 2

    if (current.length > 0 && currentBytes + itemBytes > MAX_UPLOAD_JSON_BYTES) {
      chunks.push(current)
      current = [photo]
      currentBytes = baseBytes + itemBytes
    } else {
      current.push(photo)
      currentBytes += itemBytes
    }
  }
  if (current.length > 0) chunks.push(current)
  return chunks
}

/** Compresses a browser File into a crisp <=1280px JPEG data URL cleanly. */
async function compressImageFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error(`${file.name} is not an image file.`)
  }
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error(`Could not decode ${file.name}`))
      el.src = objectUrl
    })

    const maxDim = 1280
    let targetW = img.width || 1000
    let targetH = img.height || 1000
    if (targetW > maxDim || targetH > maxDim) {
      if (targetW >= targetH) {
        targetH = Math.round((targetH * maxDim) / targetW)
        targetW = maxDim
      } else {
        targetW = Math.round((targetW * maxDim) / targetH)
        targetH = maxDim
      }
    }

    const canvas = document.createElement("canvas")
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Canvas image processing unavailable in this browser.")
    ctx.drawImage(img, 0, 0, targetW, targetH)
    return canvas.toDataURL("image/jpeg", 0.8)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function ParcelConfirmation({ orderId, onVerified }: { orderId: string; onVerified: () => void }) {
  const [code, setCode] = useState("")
  const [photo, setPhoto] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function choosePhoto(file?: File) {
    if (!file) return
    setBusy(true)
    setError("")
    setPhoto("")
    try {
      const jpeg = await compressImageFileToDataUrl(file)
      if (jpeg.length > 1800000) throw new Error()
      setPhoto(jpeg)
    } catch {
      setError("Choose a clear, smaller photo of your parcel.")
    } finally {
      setBusy(false)
    }
  }

  async function confirm(event: React.FormEvent) {
    event.preventDefault()
    if (busy || !photo || code.length !== 8) return
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/orders/parcel-proof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, deliveryCode: code, photo }),
      })
      const data = await response.json()
      if (response.ok) onVerified()
      else setError(data.message || data.error || "Unable to confirm delivery.")
    } catch {
      setError("Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={confirm} className="space-y-4">
      <h2 className="text-lg font-bold text-white">Confirm parcel delivery</h2>
      <p className="text-sm text-white/75">Photograph the parcel with the order label visible. Keep the secret code out of the photo.</p>
      <label className="block text-sm font-semibold">Parcel photo
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
          className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:bg-white file:px-3 file:py-2 file:text-black"
          onChange={event => { void choosePhoto(event.target.files?.[0]); event.target.value = "" }} />
      </label>
      {photo && <img className="max-h-56 rounded-xl object-contain" src={photo} alt="Selected parcel" />}
      <label className="block text-sm font-semibold">Delivery code inside the parcel
        <input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} autoComplete="off"
          value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ""))}
          disabled={busy} placeholder="8 digits"
          className="mt-2 block w-full max-w-xs rounded-xl border border-white/30 bg-black/40 p-3 font-mono text-lg tracking-widest" />
      </label>
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      <button type="submit" disabled={busy || !photo || code.length !== 8}
        className="rounded-xl bg-emerald-400 px-5 py-3 text-sm font-bold text-black disabled:opacity-50">
        {busy ? "Processing..." : "Verify delivery"}
      </button>
    </form>
  )
}

function createStagedPhotoUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes)
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`
}

export function ReceivedPhotosUploader() {
  const searchParams = useSearchParams()
  const initialCode = searchParams.get("code") || searchParams.get("orderId") || ""

  const [lookupInput, setLookupInput] = useState(initialCode)
  const [loadingOrder, setLoadingOrder] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [order, setOrder] = useState<OrderLookupInfo | null>(null)
  const [uploadedPhotos, setUploadedPhotos] = useState<ReceivedComponentPhotoRecord[]>([])

  const [stagedPhotos, setStagedPhotos] = useState<StagedPhoto[]>([])
  const [activeTargetItem, setActiveTargetItem] = useState<{ itemId: string; itemName: string }>({
    itemId: ALL_KIT_ID,
    itemName: ALL_KIT_LABEL,
  })
  const [customerNote, setCustomerNote] = useState("")
  const [processingFiles, setProcessingFiles] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitFeedback, setSubmitFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null)
  const { isAuthenticated, openAuthModal } = useAuth()
  const [previewLightboxUrl, setPreviewLightboxUrl] = useState<string | null>(null)
  const photoSeqRef = useRef(0)
  const orderGenRef = useRef(0)
  const fileOpRef = useRef(0)
  const submitOpRef = useRef(0)
  const activeLookupCodeRef = useRef(initialCode.trim())
  const displayedOrderIdRef = useRef<string | null>(null)

  const lookupInputId = useId()
  const mainFileInputId = useId()
  const noteInputId = useId()

  const loadOrderDetails = useCallback(async (codeToFetch: string) => {
    const clean = codeToFetch.trim()
    if (!clean) {
      setLookupError("Please enter your tracking number (e.g. GRB-1AAC9) or Order ID.")
      return
    }
    activeLookupCodeRef.current = clean
    const gen = ++orderGenRef.current
    fileOpRef.current += 1
    submitOpRef.current += 1
    setProcessingFiles(false)
    setSubmitting(false)
    setLoadingOrder(true)
    setLookupError(null)
    setSubmitFeedback(null)
    try {
      const res = await fetch(`/api/orders/received-photos?code=${encodeURIComponent(clean)}`, {
        credentials: "include",
        cache: "no-store",
      })
      const data = await res.json().catch(() => ({}))
      if (gen !== orderGenRef.current) return
      if (!res.ok || !data.success || !data.order) {
        displayedOrderIdRef.current = null
        setOrder(null)
        setUploadedPhotos([])
        setStagedPhotos([])
        setLookupError(data.error || "Could not find an order matching that tracking code.")
        return
      }
      const nextOrder = data.order as OrderLookupInfo
      const changedOrder = displayedOrderIdRef.current !== nextOrder.id
      displayedOrderIdRef.current = nextOrder.id
      setOrder(nextOrder)
      setUploadedPhotos(Array.isArray(data.photos) ? (data.photos as ReceivedComponentPhotoRecord[]) : [])
      if (changedOrder) {
        setStagedPhotos([])
      }
    } catch {
      if (gen === orderGenRef.current) {
        setLookupError("Network error while looking up your order.")
      }
    } finally {
      if (gen === orderGenRef.current) {
        setLoadingOrder(false)
      }
    }
  }, [])

  useEffect(() => {
    const clean = initialCode.trim()
    if (!clean) return
    setLookupInput(initialCode)
    void loadOrderDetails(clean)
  }, [initialCode, loadOrderDetails])

  useEffect(() => {
    const activeCode = activeLookupCodeRef.current
    if (!activeCode) return
    void loadOrderDetails(activeCode)
  }, [isAuthenticated, loadOrderDetails])

  async function handleFilesChosen(files: FileList | null, targetItem?: { itemId: string; itemName: string }) {
    if (!files || files.length === 0) return
    if (loadingOrder || !order) {
      setSubmitFeedback({
        tone: "err",
        text: "Wait for the order lookup to finish before attaching component photos.",
      })
      return
    }
    const remainingSlots = Math.max(0, 12 - stagedPhotos.length)
    if (remainingSlots === 0) {
      setSubmitFeedback({ tone: "err", text: "Maximum 12 photos per upload batch." })
      return
    }

    const gen = orderGenRef.current
    const opId = ++fileOpRef.current
    const selectedOrderId = order.id
    const chosenTarget = targetItem || activeTargetItem
    setProcessingFiles(true)
    setSubmitFeedback(null)
    try {
      const nextStaged: StagedPhoto[] = []
      const slice = Array.from(files).slice(0, remainingSlots)
      for (const file of slice) {
        const imageDataUrl = await compressImageFileToDataUrl(file)
        if (gen !== orderGenRef.current || displayedOrderIdRef.current !== selectedOrderId) return
        photoSeqRef.current += 1
        const uuid = createStagedPhotoUuid()
        nextStaged.push({
          localId: uuid,
          itemId: chosenTarget.itemId,
          itemName: chosenTarget.itemName,
          imageDataUrl,
          caption: "",
          fileName: file.name,
        })
      }
      if (gen !== orderGenRef.current || displayedOrderIdRef.current !== selectedOrderId) return
      setStagedPhotos((prev) => [...prev, ...nextStaged])
    } catch (err) {
      if (gen === orderGenRef.current && displayedOrderIdRef.current === selectedOrderId) {
        setSubmitFeedback({
          tone: "err",
          text: err instanceof Error ? err.message : "Could not process selected photo.",
        })
      }
    } finally {
      if (opId === fileOpRef.current) {
        setProcessingFiles(false)
      }
    }
  }

  async function handleSubmitPhotos(e: React.FormEvent) {
    e.preventDefault()
    if (!order || stagedPhotos.length === 0) return
    if (order.requires_auth) {
      setSubmitFeedback({
        tone: "err",
        text: "Please sign in with the email or mobile number used for this order before uploading.",
      })
      openAuthModal()
      return
    }
    if (!order.parcel_verified) return

    const gen = orderGenRef.current
    const opId = ++submitOpRef.current
    const codeOrOrderId = order.tracking_number || order.id
    const basePayload = {
      codeOrOrderId,
      customerNote: customerNote.trim() || undefined,
    }
    const batches = chunkPhotosByPayloadLimit([...stagedPhotos], basePayload)
    let uploadedTotal = 0

    setSubmitting(true)
    setSubmitFeedback(null)
    try {
      for (let i = 0; i < batches.length; i++) {
        const subBatch = batches[i]
        const sentIds = new Set(subBatch.map((p) => p.localId))
        const res = await fetch("/api/orders/received-photos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            ...basePayload,
            photos: subBatch.map((p) => ({
              id: p.localId,
              itemId: p.itemId,
              itemName: p.itemName,
              imageDataUrl: p.imageDataUrl,
              caption: p.caption.trim() || undefined,
            })),
          }),
        })
        const data = await res.json().catch(() => ({}))
        if (gen !== orderGenRef.current) return
        if (!res.ok || !data.success) {
          const partialNote =
            uploadedTotal > 0 ? ` (${uploadedTotal} earlier photo(s) uploaded; remaining photos kept below.)` : ""
          setSubmitFeedback({
            tone: "err",
            text: `${data.error || "Could not upload received component photos."}${partialNote}`,
          })
          return
        }
        uploadedTotal += Number(data.uploadedCount ?? subBatch.length)
        if (Array.isArray(data.photos)) {
          const incoming = data.photos as ReceivedComponentPhotoRecord[]
          setUploadedPhotos((prev) => {
            const incomingIds = new Set(incoming.map((p) => p.id))
            return [...incoming, ...prev.filter((p) => !incomingIds.has(p.id))]
          })
        }
        setStagedPhotos((prev) => prev.filter((p) => !sentIds.has(p.localId)))
      }

      setCustomerNote("")
      setSubmitFeedback({
        tone: "ok",
        text: `Uploaded ${uploadedTotal || 1} photo(s) successfully! Go RoBo has received your confirmation.`,
      })
    } catch {
      if (gen === orderGenRef.current) {
        const partialNote =
          uploadedTotal > 0 ? ` (${uploadedTotal} photo(s) saved before the error; remaining photos kept below.)` : ""
        setSubmitFeedback({
          tone: "err",
          text: `Network error while uploading photos.${partialNote}`,
        })
      }
    } finally {
      if (opId === submitOpRef.current) {
        setSubmitting(false)
      }
    }
  }

  const componentOptions = order
    ? [
        { itemId: ALL_KIT_ID, itemName: ALL_KIT_LABEL },
        ...order.items.map((it) => ({ itemId: it.itemId, itemName: it.name })),
      ]
    : [{ itemId: ALL_KIT_ID, itemName: ALL_KIT_LABEL }]

  return (
    <div className="min-h-screen bg-[oklch(0.11_0.02_155)] text-white pb-20">
      <header className="border-b border-white/10 bg-black/30 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <Link
              href={order ? `/track?code=${encodeURIComponent(order.tracking_number || order.id)}` : "/track"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10 transition"
            >
              <ArrowLeft className="size-3.5" />
              Back to Track
            </Link>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <Camera className="size-5 text-emerald-400" />
                Parcel verification
              </h1>
              <p className="text-[11px] text-white/55">
                Confirm your delivery with a parcel photo and your secret code.
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/orders"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"
          >
            <Package className="size-3.5" />
            My Orders
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 space-y-6">
        {/* Order Lookup Card */}
        <section className="rounded-2xl border border-white/10 bg-white/4 p-5 sm:p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void loadOrderDetails(lookupInput)
            }}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label htmlFor={lookupInputId} className="mb-1.5 block text-xs font-semibold text-white/75">
                Enter Your Go RoBo Tracking Number or Order ID
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-white/35" />
                <input
                  id={lookupInputId}
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="e.g. GRB-1AAC9 or GRB-HAR02"
                  className="w-full rounded-xl border border-white/15 bg-black/40 py-2.5 pl-10 pr-4 font-mono text-sm text-white placeholder-white/30 outline-none focus:border-emerald-400"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loadingOrder}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-black hover:bg-emerald-400 disabled:opacity-50 transition cursor-pointer shrink-0"
            >
              {loadingOrder ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
              {loadingOrder ? "Loading Order..." : "Load My Components"}
            </button>
          </form>

          {lookupError && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {lookupError}
            </div>
          )}
        </section>

        {order && (
          <>
            {/* Order Summary + Components Checklist */}
            <section className="rounded-2xl border border-white/10 bg-white/4 p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300">
                      #{order.tracking_number || order.id.slice(0, 8).toUpperCase()}
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold capitalize text-white/85">
                      {order.status.replace(/_/g, " ")}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-white/60">
                      <Truck className="size-3.5 text-emerald-400" />
                      {order.delivery_mode === "buzz" ? "Buzz Express" : "Normal Delivery"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-white/55">
                    Recipient: {order.customer_name} ({order.phone_masked}) · Total without delivery: {formatINR(order.subtotal)}
                  </p>
                </div>

                <div className="text-right text-xs text-white/60">
                  <span className="font-mono font-bold text-emerald-300">{uploadedPhotos.length}</span> photo(s) uploaded
                </div>
              </div>

              {order.parcel_verified && <div>
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/55 flex items-center gap-1.5">
                  <Package className="size-3.5 text-emerald-400" />
                  All Components in Your Delivery ({order.items.length})
                </h2>
                <div className="space-y-2.5">
                  {order.items.map((item, idx) => {
                    const countForItem = uploadedPhotos.filter((p) => p.item_id === item.itemId).length
                    const stagedForItem = stagedPhotos.filter((p) => p.itemId === item.itemId).length
                    return (
                      <div
                        key={idx}
                        className="flex flex-col gap-3 rounded-xl border border-white/10 bg-black/30 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="whitespace-normal break-words text-sm font-medium text-white leading-snug">
                            {item.name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/50">
                            <span className="font-mono">Qty: {item.quantity}</span>
                            <span className="font-mono">SKU: {item.itemId}</span>
                            {countForItem > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                                <CheckCircle2 className="size-3" />
                                {countForItem} photo(s) saved
                              </span>
                            )}
                            {stagedForItem > 0 && (
                              <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                                {stagedForItem} ready to upload
                              </span>
                            )}
                          </div>
                        </div>

                        <label
                          className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-2 text-xs font-semibold text-emerald-300 transition ${
                            loadingOrder || submitting
                              ? "opacity-50 cursor-not-allowed"
                              : "hover:bg-emerald-500/22 cursor-pointer"
                          }`}
                        >
                          <Camera className="size-3.5" />
                          <span>Add Photo</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            capture="environment"
                            multiple
                            disabled={loadingOrder || submitting}
                            className="sr-only"
                            onChange={(e) => {
                              void handleFilesChosen(e.target.files, {
                                itemId: item.itemId,
                                itemName: item.name,
                              })
                              e.target.value = ""
                            }}
                          />
                        </label>
                      </div>
                    )
                  })}
                </div>
              </div>}
            </section>

            {/* Main Upload Form */}
            <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-white/4 to-transparent p-5 sm:p-6">
              {order.requires_auth && (
                <div className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs text-amber-100">
                    <p className="font-semibold text-amber-300">
                      Sign in required to view &amp; upload delivery proof photos
                    </p>
                    <p className="mt-0.5 text-amber-200/80">
                      Sign in with the Google email or mobile number used on this order to protect customer privacy.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAuthModal()}
                    className="shrink-0 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-black hover:bg-amber-300 transition cursor-pointer"
                  >
                    Sign In to Verify Order
                  </button>
                </div>
              )}

              {!order.requires_auth && (order.status !== "delivered" ? (
                <p>Verification opens when your order is marked delivered.</p>
              ) : order.parcel_verified ? (
                <p role="status" className="mb-5 font-semibold text-emerald-300">Delivery code verified and parcel photo saved.</p>
              ) : order.code_locked || !order.code_issued ? (
                <p>{order.code_locked ? "Code locked. Contact GoRobo for a replacement." : "No code has been issued for this order. Contact GoRobo for help."}</p>
              ) : (
                <ParcelConfirmation key={order.id} orderId={order.id} onVerified={() => {
                  setOrder(current => current?.id === order.id ? { ...current, parcel_verified: true } : current)
                }} />
              ))}

              {order.parcel_verified && <form onSubmit={handleSubmitPhotos} className="space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <Sparkles className="size-4 text-emerald-400" />
                      Add component photos (optional)
                    </h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Take a clear photo showing all received boards/modules laid out together, or add photos component-by-component above.
                    </p>
                  </div>

                  <label
                    htmlFor={mainFileInputId}
                    className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-black transition shadow-lg shadow-emerald-500/20 ${
                      loadingOrder || submitting ? "opacity-50 cursor-not-allowed" : "hover:bg-emerald-400 cursor-pointer"
                    }`}
                  >
                    {processingFiles ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                    <span>{processingFiles ? "Preparing Photos..." : "Choose / Take Kit Photos"}</span>
                    <input
                      id={mainFileInputId}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      multiple
                      disabled={loadingOrder || submitting}
                      className="sr-only"
                      onChange={(e) => {
                        setActiveTargetItem({ itemId: ALL_KIT_ID, itemName: ALL_KIT_LABEL })
                        void handleFilesChosen(e.target.files, {
                          itemId: ALL_KIT_ID,
                          itemName: ALL_KIT_LABEL,
                        })
                        e.target.value = ""
                      }}
                    />
                  </label>
                </div>

                {/* Staged Photo Thumbnails */}
                {stagedPhotos.length > 0 && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {stagedPhotos.map((photo) => (
                      <div
                        key={photo.localId}
                        className="rounded-xl border border-white/15 bg-black/45 p-3 space-y-2.5"
                      >
                        <div className="relative aspect-video overflow-hidden rounded-lg bg-black/60">
                          <img
                            src={photo.imageDataUrl}
                            alt={photo.itemName}
                            className="size-full object-contain"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setStagedPhotos((prev) => prev.filter((p) => p.localId !== photo.localId))
                            }
                            aria-label="Remove staged photo"
                            className="absolute right-2 top-2 rounded-lg bg-black/70 p-1.5 text-white/80 hover:bg-rose-500 hover:text-white transition cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>

                        <div>
                          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-white/45">
                            Component Shown
                          </label>
                          <select
                            value={photo.itemId}
                            onChange={(e) => {
                              const picked = componentOptions.find((c) => c.itemId === e.target.value)
                              if (!picked) return
                              setStagedPhotos((prev) =>
                                prev.map((p) =>
                                  p.localId === photo.localId
                                    ? { ...p, itemId: picked.itemId, itemName: picked.itemName }
                                    : p
                                )
                              )
                            }}
                            className="w-full rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-400"
                          >
                            {componentOptions.map((opt) => (
                              <option key={opt.itemId} value={opt.itemId}>
                                {opt.itemName}
                              </option>
                            ))}
                          </select>
                        </div>

                        <input
                          value={photo.caption}
                          onChange={(e) =>
                            setStagedPhotos((prev) =>
                              prev.map((p) =>
                                p.localId === photo.localId ? { ...p, caption: e.target.value } : p
                              )
                            )
                          }
                          placeholder="Optional caption (e.g. Packed & working)"
                          className="w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-white placeholder-white/35 outline-none focus:border-emerald-400"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <label htmlFor={noteInputId} className="mb-1 block text-xs font-medium text-white/70">
                    Delivery / Condition Note (Optional)
                  </label>
                  <textarea
                    id={noteInputId}
                    rows={2}
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder="e.g. Received all components in good condition!"
                    className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white placeholder-white/35 outline-none focus:border-emerald-400"
                  />
                </div>

                {submitFeedback && (
                  <div
                    className={`rounded-xl border px-4 py-3 text-xs ${
                      submitFeedback.tone === "ok"
                        ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
                        : "border-rose-500/35 bg-rose-500/15 text-rose-200"
                    }`}
                  >
                    {submitFeedback.text}
                  </div>
                )}

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="submit"
                    disabled={loadingOrder || processingFiles || submitting || stagedPhotos.length === 0}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-black hover:bg-emerald-400 disabled:opacity-45 transition cursor-pointer"
                  >
                    {submitting ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                    {submitting
                      ? "Uploading Photos..."
                      : `Submit ${stagedPhotos.length || ""} Received Component Photo${
                          stagedPhotos.length === 1 ? "" : "s"
                        }`}
                  </button>
                </div>
              </form>}
            </section>

            {/* Saved Photos Gallery */}
            {uploadedPhotos.length > 0 && (
              <section className="rounded-2xl border border-white/10 bg-white/4 p-5 sm:p-6">
                <h2 className="mb-4 text-sm font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-400" />
                  Submitted Received Component Photos ({uploadedPhotos.length})
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {uploadedPhotos.map((photo) => (
                    <div
                      key={photo.id}
                      className="overflow-hidden rounded-xl border border-white/10 bg-black/40"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewLightboxUrl(photo.image_data_url)}
                        className="block w-full aspect-video bg-black/60 overflow-hidden cursor-zoom-in"
                      >
                        <img
                          src={photo.image_data_url}
                          alt={photo.item_name}
                          className="size-full object-contain hover:scale-105 transition"
                        />
                      </button>
                      <div className="p-3 text-xs space-y-1">
                        <p className="whitespace-normal break-words font-semibold text-white leading-snug">
                          {photo.item_name}
                        </p>
                        {photo.caption && (
                          <p className="text-white/65">{photo.caption}</p>
                        )}
                        {photo.customer_note && (
                          <p className="text-emerald-300/80">Note: {photo.customer_note}</p>
                        )}
                        <p className="font-mono text-[10px] text-white/40">
                          {new Date(photo.created_at).toLocaleString("en-IN")}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {previewLightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setPreviewLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewLightboxUrl(null)}
            aria-label="Close photo preview"
            className="absolute right-4 top-4 rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X className="size-5" />
          </button>
          <img
            src={previewLightboxUrl}
            alt="Received component full view"
            className="max-h-[90vh] max-w-[95vw] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  )
}
