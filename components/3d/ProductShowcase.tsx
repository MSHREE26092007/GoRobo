"use client"

import dynamic from "next/dynamic"
import Image from "next/image"
import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { ArrowRight, RotateCcw, RotateCw } from "lucide-react"
import { useCatalog } from "@/components/catalog-context"
import { resolveShowcaseProduct, SHOWCASE, showcaseModel, showcasePhotos } from "@/lib/homepage-experience"
import { formatINR, type Product } from "@/lib/products"
import { SceneLoader } from "./SceneLoader"
import type { TurnRequest } from "./Product3DViewer"
import styles from "./experience.module.css"

const Product3DViewer = dynamic(() => import("./Product3DViewer"), { ssr: false })

/** Real parts from the catalogue: a 3D model where the shop has one, the product photo where it has not. */
export function ProductShowcase({ onOpenProduct }: { onOpenProduct: (product: Product) => void }) {
  const { items, submitSearch } = useCatalog()
  const [index, setIndex] = useState(0)
  const [turn] = useState<{ current: TurnRequest }>(() => ({ current: { yaw: 0, pitch: 0 } }))
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const entry = SHOWCASE[index]
  const products = useMemo(() => SHOWCASE.map((s) => resolveShowcaseProduct(items, s)), [items])
  const product = products[index]
  /** Photos and models that would not load. */
  const [broken, setBroken] = useState<string[]>([])
  const onBroken = useCallback((file: string) => setBroken((b) => [...b, file]), [])
  const photoOf = (i: number) => showcasePhotos(products[i], SHOWCASE[i])
  const photo = photoOf(index).find((p) => !broken.includes(p.large))
  const model = showcaseModel(product, entry)
  const file = model && !broken.includes(model) ? model : null
  const sceneProps = useMemo(() => file && { file, turn, onBroken }, [file, turn, onBroken])

  const onKeyDown = (e: KeyboardEvent) => {
    const n = SHOWCASE.length
    const next = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: n - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    const i = (next + n) % n
    setIndex(i)
    tabs.current[i]?.focus()
  }

  return (
    <section className={styles.section} aria-labelledby="showcase-title">
      <header className={styles.sectionHead}>
        {/* Not "Best sellers" until the shop's own sales figures say which parts those are. */}
        <h2 id="showcase-title">See the parts up close</h2>
        <p>Pick a part to see it with its current price. Each one opens the matching product in the catalogue.</p>
      </header>

      <div className={styles.showcase}>
        <div role="tablist" aria-label="Product types" aria-orientation="vertical" className={styles.tabs} onKeyDown={onKeyDown}>
          {SHOWCASE.map((s, i) => (
            <button
              key={s.id} ref={(el) => { tabs.current[i] = el }} type="button" role="tab" id={`showcase-tab-${s.id}`}
              aria-selected={i === index} aria-controls="showcase-panel" tabIndex={i === index ? 0 : -1} onClick={() => setIndex(i)}
            >
              <Thumb photos={photoOf(i).map((p) => p.thumb)} broken={broken} onBroken={onBroken} />
              <span>{s.tab}</span>
            </button>
          ))}
        </div>

        <div role="tabpanel" id="showcase-panel" aria-labelledby={`showcase-tab-${entry.id}`} className={styles.panel}>
          <div className={styles.viewer}>
            {photo ? (
              <Image
                key={photo.large} className={styles.productPhoto} src={photo.large} alt={`Photo of ${product?.name ?? entry.title}`}
                fill sizes="(max-width: 820px) 100vw, 50vw" loading="lazy" onError={() => onBroken(photo.large)}
              />
            ) : <p className={styles.noPhoto}>No photo of this product yet.</p>}
            {sceneProps && (
              <>
                <SceneLoader scene={Product3DViewer} sceneProps={sceneProps} view={sceneProps.file} lazy stillWhenReduced posterClass={styles.noPoster} label={`3D model of ${product?.name}`} />
                <div className={styles.turnButtons}>
                  <button type="button" aria-label="Rotate left" onClick={() => { turn.current.yaw -= Math.PI / 4 }}><RotateCcw className="size-4" aria-hidden="true" /></button>
                  <button type="button" aria-label="Rotate right" onClick={() => { turn.current.yaw += Math.PI / 4 }}><RotateCw className="size-4" aria-hidden="true" /></button>
                  <span>Drag to turn it around</span>
                </div>
              </>
            )}
          </div>
          <div className={styles.productInfo}>
            <h3>{entry.title}</h3>
            <p>{entry.summary}</p>
            {product && (
              <dl>
                <dt>In the catalogue</dt>
                <dd>{product.name}</dd>
                <dd className={styles.price}>{formatINR(product.price)}{!product.inStock && <span> Out of stock</span>}</dd>
              </dl>
            )}
            <button type="button" className={styles.primary} onClick={() => (product ? onOpenProduct(product) : submitSearch(entry.search))}>
              Explore Product <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

function Thumb({ photos, broken, onBroken }: { photos: string[]; broken: string[]; onBroken: (src: string) => void }) {
  const src = photos.find((p) => !broken.includes(p))
  return (
    <span className={styles.thumb}>
      {src && <Image src={src} alt="" width={50} height={50} loading="lazy" onError={() => onBroken(src)} />}
    </span>
  )
}
