"use client"

import { useEffect, useState } from "react"
import { Camera, CheckCircle2, RefreshCw, Trash2, X } from "lucide-react"
import type { ReceivedComponentPhotoRecord } from "@/lib/received-photos-db"

/** Admin Gallery tab for reviewing customer-uploaded photos of received components. */
export function AdminReceivedPhotosTab() {
  const [photos, setPhotos] = useState<ReceivedComponentPhotoRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  const loadPhotos = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/orders/received-photos?all=1", {
        credentials: "include",
        cache: "no-store",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !Array.isArray(data.photos)) {
        setError(data?.error || `Failed to load received photos (HTTP ${res.status}).`)
        return
      }
      setPhotos(data.photos as ReceivedComponentPhotoRecord[])
    } catch (err) {
      console.error("[AdminReceivedPhotosTab] Failed to load:", err)
      setError("Network error while loading received component photos.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    setError(null)
    fetch("/api/orders/received-photos?all=1", { credentials: "include", cache: "no-store" })
      .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) }))
      .then(({ ok, status, data }) => {
        if (!active) return
        if (ok && Array.isArray(data?.photos)) {
          setPhotos(data.photos as ReceivedComponentPhotoRecord[])
        } else {
          setError(data?.error || `Failed to load received photos (HTTP ${status}).`)
        }
      })
      .catch(() => {
        if (active) setError("Network error while loading received component photos.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this uploaded customer photo?")) return
    setActionError(null)
    try {
      const res = await fetch(`/api/orders/received-photos?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setActionError(data?.error || `Failed to delete photo (HTTP ${res.status}).`)
        return
      }
      setPhotos((prev) => prev.filter((p) => p.id !== id))
    } catch (err) {
      console.error("[AdminReceivedPhotosTab] Delete failed:", err)
      setActionError("Network error while deleting photo. Please try again.")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2" style={{ fontFamily: "DM Sans, sans-serif" }}>
            <Camera className="size-5 text-emerald-400" />
            Customer Received Component Photos ({photos.length})
          </h2>
          <p className="mt-1 text-xs text-white/55">
            Photos submitted by customers at <code className="text-emerald-300">/received-photos</code> verifying all delivered components.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadPhotos()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-medium text-white/80 hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Gallery
        </button>
      </div>

      {actionError && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss delete error"
            className="text-rose-200/70 hover:text-white"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/8 bg-white/2 py-16 text-white/40">
          <RefreshCw className="mb-3 size-7 animate-spin" />
          <p className="text-sm">Loading uploaded photos from Neon Postgres...</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 py-12 px-6 text-center text-rose-200">
          <p className="text-sm font-semibold">{error}</p>
          <button
            type="button"
            onClick={() => void loadPhotos()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/20 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500/30 transition cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
            Retry
          </button>
        </div>
      ) : photos.length === 0 ? (
        <div className="rounded-2xl border border-white/8 bg-white/3 py-14 text-center text-white/50">
          <Camera className="mx-auto mb-2 size-8 opacity-40" />
          <p className="text-sm">No customer delivery verification photos uploaded yet.</p>
          <p className="mt-1 text-xs text-white/40">
            Customers see the upload prompt automatically on their delivered order page and at <code>/received-photos</code>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo) => (
            <div key={photo.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/4">
              <button
                type="button"
                onClick={() => setLightboxUrl(photo.image_data_url)}
                className="block w-full aspect-video bg-black/50 overflow-hidden cursor-zoom-in"
              >
                <img
                  src={photo.image_data_url}
                  alt={photo.item_name}
                  className="size-full object-contain hover:scale-105 transition"
                />
              </button>
              <div className="p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                    <CheckCircle2 className="size-3.5" />
                    {photo.customer_name}
                  </span>
                  {photo.tracking_number && (
                    <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px] text-white/80">
                      #{photo.tracking_number}
                    </span>
                  )}
                </div>

                <p className="whitespace-normal break-words font-medium text-white leading-snug">
                  {photo.item_name}
                </p>

                {photo.caption && (
                  <p className="text-white/65">Caption: {photo.caption}</p>
                )}
                {photo.customer_note && (
                  <p className="text-emerald-200/80">Note: {photo.customer_note}</p>
                )}

                <div className="flex items-center justify-between pt-1 border-t border-white/8 text-[10px] text-white/40">
                  <span className="font-mono">{new Date(photo.created_at).toLocaleString("en-IN")}</span>
                  <button
                    type="button"
                    onClick={() => void handleDelete(photo.id)}
                    aria-label="Delete photo"
                    className="rounded p-1 text-white/40 hover:bg-rose-500/20 hover:text-rose-300 transition cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close preview"
            className="absolute right-4 top-4 rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X className="size-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Customer received component verification"
            className="max-h-[90vh] max-w-[95vw] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  )
}
