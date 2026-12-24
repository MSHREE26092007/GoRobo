"use client"

import dynamic from "next/dynamic"
import { useMemo, useRef, useState, type KeyboardEvent } from "react"
import { ArrowRight, RotateCcw, RotateCw } from "lucide-react"
import { useCatalog } from "@/components/catalog-context"
import { posterUrl, resolveShowcaseProduct, SHOWCASE } from "@/lib/homepage-experience"
import { formatINR, type Product } from "@/lib/products"
import { SceneLoader } from "./SceneLoader"
import type { TurnRequest } from "./Product3DViewer"
import styles from "./experience.module.css"

const Product3DViewer = dynamic(() => import("./Product3DViewer"), { ssr: false })

export function ProductShowcase({ onOpenProduct }: { onOpenProduct: (product: Product) => void }) {
  const { items, submitSearch } = useCatalog()
  const [index, setIndex] = useState(0)
  const [turn] = useState<{ current: TurnRequest }>(() => ({ current: { yaw: 0, pitch: 0 } }))
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const entry = SHOWCASE[index]
  const products = useMemo(() => SHOWCASE.map((s) => resolveShowcaseProduct(items, s)), [items])
  const product = products[index]
  const sceneProps = useMemo(() => ({ model: entry.model, turn }), [entry.model, turn])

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
        <h2 id="showcase-title">Turn the parts over in your hands</h2>
        <p>Drag to rotate. Every model opens the matching product in the catalogue.</p>
      </header>

      <div className={styles.showcase}>
        <div role="tablist" aria-label="Product types" aria-orientation="vertical" className={styles.tabs} onKeyDown={onKeyDown}>
          {SHOWCASE.map((s, i) => (
            <button
              key={s.id} ref={(el) => { tabs.current[i] = el }} type="button" role="tab" id={`showcase-tab-${s.id}`}
              aria-selected={i === index} aria-controls="showcase-panel" tabIndex={i === index ? 0 : -1} onClick={() => setIndex(i)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small pre-sized local thumbnail */}
              <img src={posterUrl(`thumb-${s.id}`)} alt="" width={50} height={50} loading="lazy" decoding="async" />
              <span>{s.tab}</span>
            </button>
          ))}
        </div>

        <div role="tabpanel" id="showcase-panel" aria-labelledby={`showcase-tab-${entry.id}`} className={styles.panel}>
          <div className={styles.viewer}>
            <SceneLoader
              scene={Product3DViewer} sceneProps={sceneProps} posterClass={styles.posterProduct}
              posterStyle={{ backgroundImage: `url(${posterUrl(`product-${entry.id}`)})` }} label={`3D model: ${entry.title}`}
            />
            <div className={styles.turnButtons} data-needs-scene>
              <button type="button" aria-label="Rotate left" onClick={() => { turn.current.yaw -= Math.PI / 4 }}><RotateCcw className="size-4" aria-hidden="true" /></button>
              <button type="button" aria-label="Rotate right" onClick={() => { turn.current.yaw += Math.PI / 4 }}><RotateCw className="size-4" aria-hidden="true" /></button>
            </div>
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
            <small>3D models are illustrations. The product you receive may look different.</small>
          </div>
        </div>
      </div>
    </section>
  )
}
