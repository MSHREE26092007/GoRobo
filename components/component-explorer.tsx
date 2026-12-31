"use client"

import { useDeferredValue, useMemo, useState, useSyncExternalStore } from "react"
import { Box, Search } from "lucide-react"
import { PartFacts, PartStage } from "@/components/Component3DViewer"
import { useCatalog } from "@/components/catalog-context"
import { useViewer3D } from "@/components/viewer-3d-context"
import { isDrawing } from "@/lib/product-picture"
import { findParts, productModel, type PartFilter } from "@/lib/product-view"
import { formatINR, type Product } from "@/lib/products"
import styles from "./component-explorer.module.css"

const PAGE = 24
const SHOW: [NonNullable<PartFilter["show"]>, string][] = [["all", "All parts"], ["photos", "With a photo"], ["models", "3D models"]]

const WIDE = "(min-width: 1024px)"
/** Room for the stage beside the list. On smaller screens it opens over the page. */
const useWide = () => useSyncExternalStore(
  (changed) => {
    const query = window.matchMedia(WIDE)
    query.addEventListener("change", changed)
    return () => query.removeEventListener("change", changed)
  },
  () => window.matchMedia(WIDE).matches,
  () => false,
)

/** Every part of the catalogue, to pick one and look at it in 3D. */
export function ComponentExplorer() {
  const { items, source } = useCatalog()
  const openViewer = useViewer3D()
  const wide = useWide()
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("")
  const [show, setShow] = useState<NonNullable<PartFilter["show"]>>("all")
  const [limit, setLimit] = useState(PAGE)
  const [picked, setPicked] = useState<string | null>(null)
  const wanted = useDeferredValue(search)

  const categories = useMemo(() => [...new Set(items.map((p) => p.category))].sort((a, b) => a.localeCompare(b)), [items])
  const parts = useMemo(() => findParts(items, { search: wanted, category, show }), [items, wanted, category, show])
  const first = useMemo(() => findParts(items, {})[0], [items])
  const shown = parts.slice(0, limit)
  const current = items.find((p) => p.id === picked) ?? first

  const filter = (change: () => void) => {
    change()
    setLimit(PAGE)
  }
  const pick = (product: Product) => {
    setPicked(product.id)
    if (!wide) openViewer(product, parts)
  }

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <h1>3D View</h1>
        <p>Pick a part, then drag to turn it and pinch or scroll to zoom. Parts with a 3D model file show the model. All others stand on a 3D card with their picture.</p>
      </header>

      <div className={styles.filters}>
        <label className={styles.search}>
          <Search aria-hidden="true" />
          <span className="sr-only">Search parts</span>
          <input type="search" value={search} placeholder="Search parts, such as ESP32" onChange={(e) => filter(() => setSearch(e.target.value))} />
        </label>
        <select aria-label="Category" value={category} onChange={(e) => filter(() => setCategory(e.target.value))}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        <div className={styles.show} role="group" aria-label="Which parts to show">
          {SHOW.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={show === value} onClick={() => filter(() => setShow(value))}>{label}</button>
          ))}
        </div>
      </div>

      <div className={styles.columns}>
        {wide && current && (
          <section className={styles.viewer} aria-label={`3D view of ${current.name}`}>
            <div className={styles.stage}><PartStage key={current.id} product={current} /></div>
            <PartFacts product={current} />
          </section>
        )}
        <section aria-label="Parts">
          <p className={styles.count} role="status">
            {source === "loading" ? "Loading the catalogue…" : `${parts.length.toLocaleString("en-IN")} ${parts.length === 1 ? "part" : "parts"}`}
          </p>
          {parts.length === 0 && source !== "loading" && <p className={styles.nothing}>No part matches. Try fewer words, or choose &ldquo;All parts&rdquo;.</p>}
          <ul className={styles.list}>
            {shown.map((p) => (
              <li key={p.id}>
                <button type="button" aria-pressed={wide ? p.id === current?.id : undefined} onClick={() => pick(p)}>
                  <span className={styles.picture} data-drawing={isDrawing(p.image) || undefined}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- small ready-made files */}
                    {p.image ? <img src={p.image} alt="" loading="lazy" /> : <Box aria-hidden="true" />}
                    {productModel(p) && <span className={styles.tag}>3D model</span>}
                  </span>
                  <span className={styles.name}>{p.name}</span>
                  <span className={styles.price}>{formatINR(p.price)}</span>
                </button>
              </li>
            ))}
          </ul>
          {parts.length > limit && <button type="button" className={styles.more} onClick={() => setLimit(limit + PAGE)}>Show more parts</button>}
        </section>
      </div>
    </main>
  )
}
