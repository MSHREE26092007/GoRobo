"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useMemo, useRef, useState } from "react"
import { ArrowRight, X } from "lucide-react"
import { useCatalog } from "@/components/catalog-context"
import { LAB_ZONES, resolveZoneCategory } from "@/lib/homepage-experience"
import { SceneLoader } from "./SceneLoader"
import { scrollToId } from "./scroll-to"
import type { ZoneId } from "./VirtualLabScene"
import styles from "./experience.module.css"

const VirtualLabScene = dynamic(() => import("./VirtualLabScene"), { ssr: false })

export function VirtualLab() {
  const { items, setActiveCategory, setSearchQuery } = useCatalog()
  const [selected, setSelected] = useState<ZoneId | null>(null)
  const labels = useRef<(HTMLElement | null)[]>([])
  const sceneProps = useMemo(() => ({ selected, onSelect: setSelected, labels }), [selected])
  const categories = useMemo(() => LAB_ZONES.map((z) => resolveZoneCategory(items, z)), [items])

  const browse = (category: string) => {
    setSearchQuery("")
    setActiveCategory(category)
    scrollToId("catalog-section")
  }

  return (
    <section className={styles.section} aria-labelledby="lab-title">
      <header className={styles.sectionHead}>
        <h2 id="lab-title">Walk through the lab</h2>
        <p>Five workstations, each leading to its own parts and a project you can simulate. Pick one to step closer.</p>
      </header>

      <div className={styles.lab}>
        <SceneLoader
          scene={VirtualLabScene} sceneProps={sceneProps} posterClass={styles.posterLab}
          label="Miniature robotics laboratory with a robot arm, a drone pad, a monitored pump station, an electronics bench, a conveyor belt and mobile robots driving between them"
        />
        {/* Pointer shortcuts that track the 3D zones. The list below is the accessible equivalent. */}
        <div className={styles.labLabels} aria-hidden="true">
          {LAB_ZONES.map((z, i) => (
            <button key={z.id} type="button" tabIndex={-1} ref={(el) => { labels.current[i] = el }} data-selected={selected === z.id || undefined} onClick={() => setSelected(z.id)}>
              {z.title}
            </button>
          ))}
        </div>
        {selected && (
          <button type="button" className={styles.labBack} onClick={() => setSelected(null)}><X className="size-4" aria-hidden="true" /> Whole lab</button>
        )}
      </div>

      <ul className={styles.zones}>
        {LAB_ZONES.map((z, i) => {
          const found = categories[i]
          return (
            <li key={z.id} data-selected={selected === z.id || undefined}>
              <h3><button type="button" aria-pressed={selected === z.id} onClick={() => setSelected(selected === z.id ? null : z.id)}>{z.title}</button></h3>
              <p>{z.summary}</p>
              {found && (
                <button type="button" className={styles.zoneLink} onClick={() => browse(found.category)}>
                  Browse {found.category} <span>{found.count.toLocaleString("en-IN")}</span>
                </button>
              )}
              <Link href={`/simulator?preset=${z.preset}`} className={styles.zoneLink}>{z.presetLabel} <ArrowRight className="size-3.5" aria-hidden="true" /></Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
