"use client"

import Image from "next/image"
import { useEffect, useMemo, useRef, useState, type FocusEvent } from "react"
import { Pause, Play } from "lucide-react"
import { useCatalog } from "@/components/catalog-context"
import { pickBeltProducts } from "@/lib/homepage-experience"
import { formatINR, type Product } from "@/lib/products"
import styles from "./experience.module.css"

/** Real catalogue products riding a conveyor. Stops under the pointer, on focus, or with the button. */
export function PartsBelt({ onOpenProduct }: { onOpenProduct: (product: Product) => void }) {
  const { items } = useCatalog()
  const [stopped, setStopped] = useState(false)
  const [near, setNear] = useState(false)
  const section = useRef<HTMLElement>(null)
  const [broken, setBroken] = useState<string[]>([])
  const products = useMemo(() => pickBeltProducts(items).filter((p) => !broken.includes(p.id)), [items, broken])
  const enough = products.length >= 6

  // Lazy loading alone would start each photo only once its card is in view, leaving
  // blank cards on the belt. Fetch the whole set as the belt gets close instead.
  useEffect(() => {
    const el = section.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      setNear(true)
      io.disconnect()
    }, { rootMargin: "100% 0px" })
    io.observe(el)
    return () => io.disconnect()
  }, [enough])

  if (!enough) return null

  // The belt cannot be scrolled, so a product reached with Tab is brought into view
  // by winding the belt to it.
  const reveal = (e: FocusEvent<HTMLElement>) => {
    const item = e.target.closest("li")
    const list = item?.parentElement
    const belt = list?.parentElement?.getAnimations()[0]
    if (!item || !list || !belt || !e.target.matches(":focus-visible")) return
    const view = e.currentTarget.getBoundingClientRect()
    const box = item.getBoundingClientRect()
    if (box.left >= view.left && box.right <= view.right) return
    const duration = Number(belt.effect?.getComputedTiming().duration)
    const wound = Math.max(0, box.left - list.getBoundingClientRect().left - 24) / list.offsetWidth
    belt.currentTime = wound * duration
  }

  // The second run repeats the first so the loop has no seam. It is hidden from assistive tech.
  const run = (copy: boolean) => (
    <ul aria-hidden={copy || undefined}>
      {products.map((p) => (
        <li key={p.id}>
          <button type="button" tabIndex={copy ? -1 : undefined} onClick={() => onOpenProduct(p)}>
            <span className={styles.beltPhoto}>
              <Image src={p.image} alt="" fill sizes="96px" loading={near ? "eager" : "lazy"} onError={() => setBroken((b) => [...b, p.id])} />
            </span>
            <span className={styles.beltText}><span>{p.name}</span><strong>{formatINR(p.price)}</strong></span>
          </button>
        </li>
      ))}
    </ul>
  )

  return (
    <section ref={section} className={styles.belt} onFocus={reveal} aria-label="Parts from the catalogue" data-stopped={stopped || undefined}>
      <div className={styles.beltTrack}>{run(false)}{run(true)}</div>
      <div className={styles.beltRollers} aria-hidden="true" />
      <button type="button" className={styles.beltPause} aria-label={stopped ? "Start the parts belt" : "Stop the parts belt"} onClick={() => setStopped(!stopped)}>
        {stopped ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
      </button>
    </section>
  )
}
