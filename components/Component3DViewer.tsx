"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react"
import { Box, ChevronLeft, ChevronRight, Lightbulb, LightbulbOff, Pause, Play, RefreshCw, RotateCcw, RotateCw, ShoppingCart, X, ZoomIn, ZoomOut } from "lucide-react"
import { SceneLoader } from "@/components/3d/SceneLoader"
import { useReducedMotion } from "@/components/3d/scene-tier"
import type { Subject, ViewRequest } from "@/components/3d/ComponentScene"
import { useCart } from "@/components/cart-context"
import { creditOf } from "@/lib/free-photos"
import { isDrawing, pictureAlt } from "@/lib/product-picture"
import { productModel, specsOf } from "@/lib/product-view"
import { formatINR, type Product } from "@/lib/products"
import styles from "./component-3d-viewer.module.css"

/** three.js is a big download, so it only comes when a 3D view is opened. */
const ComponentScene = dynamic(() => import("@/components/3d/ComponentScene"), { ssr: false })

const START = { yaw: 0, zoom: 1 }
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

/** Says what the visitor is looking at, so that nobody takes an example for the exact part. */
function kindOf(product: Product, subject: Subject): string {
  if (subject.kind === "file") return "3D model"
  if (subject.kind === "example") return "Example 3D model of this type of part"
  return isDrawing(product.image) ? "Drawing, not a photo" : creditOf(product.image) ? "Example photo on a 3D stand" : "Photo on a 3D stand"
}

function useSubject(product: Product, broken: string[]): Subject {
  return useMemo(() => {
    const model = productModel(product)
    if (model && !broken.includes(model.example ? model.id : model.file)) {
      return model.example ? { kind: "example", id: model.id } : { kind: "file", file: model.file }
    }
    return { kind: "picture", image: product.image, drawing: isDrawing(product.image) }
  }, [product, broken])
}

/** The stage and its buttons. */
export function PartStage({ product, children }: { product: Product; children?: ReactNode }) {
  const [broken, setBroken] = useState<string[]>([])
  const onBroken = useCallback((key: string) => setBroken((b) => [...b, key]), [])
  const subject = useSubject(product, broken)
  const reducedMotion = useReducedMotion()
  const [playing, setPlaying] = useState(true)
  const auto = playing && !reducedMotion
  const [bright, setBright] = useState(false)
  const [noPicture, setNoPicture] = useState<string | null>(null)
  const view = useRef<ViewRequest>({ yaw: 0, zoom: 1, reset: 0 })
  /** The same view for the still picture, on devices that cannot show the scene. */
  const [flat, setFlat] = useState(START)
  const host = useRef<HTMLDivElement>(null)

  const turn = (by: number) => {
    view.current.yaw += by
    setFlat((f) => ({ ...f, yaw: clamp(f.yaw + (by * 180) / Math.PI / 2, -50, 50) }))
  }
  const zoom = (by: number) => {
    view.current.zoom *= by
    setFlat((f) => ({ ...f, zoom: clamp(f.zoom * by, 0.6, 2.2) }))
  }
  const reset = () => {
    view.current.reset++
    setFlat(START)
  }
  const tilt = (e: PointerEvent) => {
    const box = host.current!.getBoundingClientRect()
    host.current!.style.setProperty("--tilt-x", `${clamp(((e.clientX - box.left) / box.width - 0.5) * 26, -13, 13)}deg`)
    host.current!.style.setProperty("--tilt-y", `${clamp((0.5 - (e.clientY - box.top) / box.height) * 18, -9, 9)}deg`)
  }
  const level = () => {
    host.current!.style.removeProperty("--tilt-x")
    host.current!.style.removeProperty("--tilt-y")
  }

  const sceneProps = useMemo(() => ({ subject, view, auto, bright, onBroken }), [subject, view, auto, bright, onBroken])
  const key = subject.kind === "file" ? subject.file : subject.kind === "example" ? subject.id : subject.image
  const drawing = isDrawing(product.image)
  const picture = (
    <div className={styles.flat} data-auto={auto || undefined} style={{ "--yaw": `${flat.yaw}deg`, "--zoom": flat.zoom } as CSSProperties}>
      <div className={styles.card} data-drawing={drawing || undefined}>
        {product.image && noPicture !== product.image
          // eslint-disable-next-line @next/next/no-img-element -- already the size it is shown at
          ? <img src={product.image} alt="" draggable={false} onError={() => setNoPicture(product.image)} />
          : <span className={styles.none}><Box aria-hidden="true" />No photo yet</span>}
      </div>
    </div>
  )

  return (
    <div ref={host} className={styles.stage} data-bright={bright || undefined} onPointerMove={tilt} onPointerLeave={level}>
      <SceneLoader
        scene={ComponentScene} sceneProps={sceneProps} view={key} posterClass={styles.poster} poster={picture}
        still={broken.includes(product.image)} label={`${kindOf(product, subject)}: ${pictureAlt(product)}`}
      />
      {children}
      <p className={styles.kind}>{kindOf(product, subject)}</p>
      <div className={styles.tools} role="group" aria-label="3D view">
        <Tool label="Turn left" onClick={() => turn(-Math.PI / 4)}><RotateCcw /></Tool>
        <Tool label="Turn right" onClick={() => turn(Math.PI / 4)}><RotateCw /></Tool>
        <Tool label="Zoom out" onClick={() => zoom(1 / 1.3)}><ZoomOut /></Tool>
        <Tool label="Zoom in" onClick={() => zoom(1.3)}><ZoomIn /></Tool>
        {!reducedMotion && <Tool label="Turn by itself" pressed={playing} onClick={() => setPlaying(!playing)}>{playing ? <Pause /> : <Play />}</Tool>}
        <Tool label="Bright studio" pressed={bright} onClick={() => setBright(!bright)}>{bright ? <LightbulbOff /> : <Lightbulb />}</Tool>
        <Tool label="Start position" onClick={reset}><RefreshCw /></Tool>
      </div>
    </div>
  )
}

function Tool({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>{children}</button>
}

/** Only what the catalogue says about the part. */
export function PartFacts({ product, titleId }: { product: Product; titleId?: string }) {
  const { items, addItem } = useCart()
  const inCart = items.find((i) => i.productId === product.id)?.qty ?? 0
  const specs = specsOf(product.name)
  const credit = productModel(product) ? null : creditOf(product.image)
  return (
    <div className={styles.facts}>
      <p className={styles.category}>{product.category}</p>
      <h2 id={titleId}>{product.name}</h2>
      {specs.length > 0 && <ul className={styles.specs} aria-label="Figures in the name">{specs.map((s) => <li key={s}>{s}</li>)}</ul>}
      <p className={styles.price}>{formatINR(product.price)}<span data-out={!product.inStock || undefined}>{product.inStock ? "Available" : "Unavailable"}</span></p>
      {product.description && <p className={styles.about}>{product.description}</p>}
      <button type="button" className={styles.buy} disabled={!product.inStock} onClick={() => addItem(product, 1)}>
        <ShoppingCart aria-hidden="true" />{product.inStock ? "Add to Cart" : "Unavailable"}
      </button>
      <p className={styles.inCart} role="status">{inCart > 0 && <>{inCart} in your cart. <Link href="/cart">Open cart</Link></>}</p>
      {credit && (
        <p className={styles.credit}>
          Example photo of this type of part. The one you get can look a little different.{" "}
          <a href={credit.source} target="_blank" rel="noopener noreferrer">Photo</a> by {credit.by},{" "}
          {credit.licenseUrl ? <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{credit.license}</a> : credit.license}, changed: cut out and resized.
        </p>
      )}
    </div>
  )
}

type ViewerProps = { product: Product; among: Product[]; onShow: (product: Product) => void; onClose: () => void }

/** The 3D view of one part, over the page. */
export default function Component3DViewer({ product, among, onShow, onClose }: ViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const at = among.findIndex((p) => p.id === product.id)
  const go = (by: number) => onShow(among[(at + by + among.length) % among.length])

  useLayoutEffect(() => {
    const el = dialog.current!
    const page = document.documentElement
    const before = page.style.overflow
    el.showModal() // keeps the focus inside, and gives it back to the button when it closes
    page.style.overflow = "hidden"
    // Escape closes this window only. React listens on the document, too late to keep the key from a window below.
    const keep = (e: KeyboardEvent) => e.stopPropagation()
    el.addEventListener("keydown", keep)
    return () => {
      el.removeEventListener("keydown", keep)
      page.style.overflow = before
      el.close()
    }
  }, [])

  return (
    <dialog
      ref={dialog} className={styles.dialog} aria-labelledby="viewer-3d-title"
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === dialog.current) onClose() }}
    >
      <div className={styles.window}>
        <PartStage product={product}>
          <button type="button" className={styles.close} aria-label="Close 3D view" onClick={onClose}><X aria-hidden="true" /></button>
          {among.length > 1 && at >= 0 && (
            <>
              <button type="button" className={styles.previous} aria-label="Previous part" onClick={() => go(-1)}><ChevronLeft aria-hidden="true" /></button>
              <button type="button" className={styles.next} aria-label="Next part" onClick={() => go(1)}><ChevronRight aria-hidden="true" /></button>
            </>
          )}
        </PartStage>
        <PartFacts product={product} titleId="viewer-3d-title" />
      </div>
    </dialog>
  )
}
