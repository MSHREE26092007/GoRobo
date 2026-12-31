"use client"

import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react"
import { Camera, Check, RefreshCw, Trash2 } from "lucide-react"
import { isFreePhoto } from "@/lib/free-photos"
import { isDrawing, isUploaded, ownPicture } from "@/lib/product-picture"
import { shrinkPhoto } from "@/lib/shrink-photo"

type Part = { id: string; name: string; category: string; image?: string }

const button = "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50"
const plain = `${button} border-white/15 text-slate-200 hover:bg-white/10`
const main = `${button} border-cyan-500 bg-cyan-500 text-black hover:bg-cyan-400`

export type PhotoFieldHandle = {
  /** Saves a photo that is chosen but not saved yet. False if it could not be saved: the field then says why. */
  saveChosen: () => Promise<boolean>
}

/** Adds, replaces or removes the photo of one part. The window's own save button must call `saveChosen` first, or a chosen photo is lost. */
export function ProductPhotoField({ part, onChange, ref }: { part: Part; onChange: (image: string) => void; ref?: Ref<PhotoFieldHandle> }) {
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const status = useId()
  const [chosen, setChosen] = useState<{ photo: Blob; preview: string } | null>(null)
  const [busy, setBusy] = useState<"open" | "save" | "remove" | null>(null)
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null)
  const shown = ownPicture(part)

  useEffect(() => () => { if (chosen) URL.revokeObjectURL(chosen.preview) }, [chosen])

  const run = async (what: NonNullable<typeof busy>, work: () => Promise<void>) => {
    setBusy(what)
    setMessage(null)
    try {
      await work()
      return true
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Something went wrong. Try again.", bad: true })
      return false
    } finally {
      setBusy(null)
    }
  }

  const change = async (method: "POST" | "DELETE", body?: Blob) => {
    const res = await fetch(`/api/admin/components/photo?id=${encodeURIComponent(part.id)}`, { method, body, credentials: "include" })
      .catch(() => { throw new Error("The connection was lost, so this may or may not be saved. Try again, or reload the page to check.") })
    const answer = await res.json().catch(() => null)
    if (!res.ok || !answer?.success) throw new Error(answer?.error || "The photo could not be changed. Try again.")
    setChosen(null)
    onChange(answer.image)
  }

  const open = (file?: File) => file && run("open", async () => {
    const photo = await shrinkPhoto(file)
    setChosen({ photo, preview: URL.createObjectURL(photo) })
  })
  const save = async () => !chosen || run("save", async () => {
    await change("POST", chosen.photo)
    setMessage({ text: "Photo saved. Customers see it within about a minute." })
  })
  useImperativeHandle(ref, () => ({
    saveChosen: async () => {
      if (busy) setMessage({ text: "The photo is not ready yet. Wait a moment, then save again.", bad: true })
      else if (await save()) return true
      // On a phone the save button is a scroll away from this message.
      box.current?.scrollIntoView({ block: "center" })
      return false
    },
  }))
  const remove = () => run("remove", async () => {
    await change("DELETE")
    setMessage({ text: "Photo removed. The earlier picture is back." })
  })

  return (
    <div ref={box} role="group" aria-label="Photo" aria-describedby={status} className="rounded-xl border border-white/10 bg-white/5 p-3">
      <div className="flex items-start gap-3">
        <div className="size-28 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/40">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={chosen?.preview ?? shown} alt={chosen ? "The photo you chose" : isDrawing(shown) ? "Drawing of this type of part" : isFreePhoto(shown) ? "Example photo of this type of part" : `Photo of ${part.name}`} className="size-full object-contain" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs text-slate-300">
            {chosen ? "Is the part clear in this photo?" : isDrawing(shown) ? "Customers see a drawing. Add a real photo." : isFreePhoto(shown) ? "Customers see a free example photo. Your own photo is better." : "Customers see this photo."}
          </p>
          <div className="flex flex-wrap gap-2">
            {chosen ? (
              <>
                <button type="button" className={main} disabled={!!busy} onClick={save}>
                  {busy === "save" ? <RefreshCw className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} {busy === "save" ? "Saving photo" : "Save photo"}
                </button>
                <button type="button" className={plain} disabled={!!busy} onClick={() => setChosen(null)}>Do not use</button>
              </>
            ) : (
              <>
                <button type="button" className={plain} disabled={!!busy} onClick={() => input.current?.click()}>
                  {busy === "open" ? <RefreshCw className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />} {isDrawing(shown) || isFreePhoto(shown) ? "Add photo" : "Replace photo"}
                </button>
                {isUploaded(shown) && (
                  <button type="button" className={plain} disabled={!!busy} onClick={remove}>
                    {busy === "remove" ? <RefreshCw className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />} Remove photo
                  </button>
                )}
              </>
            )}
          </div>
          <input
            ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Choose a photo"
            onChange={(e) => { open(e.target.files?.[0]); e.target.value = "" }}
          />
          <p className="text-[11px] text-slate-400">Use only photos you took yourself, or have written permission to use.</p>
        </div>
      </div>
      <p id={status} role="status" className={`text-xs ${message ? "mt-2" : ""} ${message?.bad ? "text-red-400" : "text-emerald-400"}`}>{message?.text}</p>
    </div>
  )
}
