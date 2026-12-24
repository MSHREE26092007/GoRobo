"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { ArrowRight, Pause, Play } from "lucide-react"
import { useCatalog } from "@/components/catalog-context"
import { MISSIONS, posterUrl, resolveZoneCategory } from "@/lib/homepage-experience"
import { SceneLoader } from "./SceneLoader"
import { useReducedMotion } from "./scene-tier"
import { scrollToId } from "./scroll-to"
import styles from "./experience.module.css"

const MissionsScene = dynamic(() => import("./MissionsScene"), { ssr: false })

/** Four machines at work. Moves on by itself until someone picks a mission or pauses. */
export function Missions() {
  const { items, setActiveCategory, setSearchQuery } = useCatalog()
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [visible, setVisible] = useState(false)
  const section = useRef<HTMLElement>(null)
  const reduced = useReducedMotion()
  const mission = MISSIONS[index]
  const sceneProps = useMemo(() => ({ mission: mission.id }), [mission.id])
  const found = useMemo(() => resolveZoneCategory(items, mission), [items, mission])

  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.45 })
    seen.observe(section.current!)
    return () => seen.disconnect()
  }, [])

  const pick = (i: number) => {
    setIndex(i)
    setPlaying(false)
  }
  const auto = playing && !reduced

  return (
    <section ref={section} className={styles.missions} aria-labelledby="missions-title" data-running={(auto && visible) || undefined}>
      <SceneLoader
        scene={MissionsScene} sceneProps={sceneProps} view={mission.id} posterClass={styles.posterMissions}
        posterStyle={{ "--poster": `url(${posterUrl(`mission-${mission.id}`)})` } as CSSProperties} label={mission.label}
      />
      {/* Covers the change of location. */}
      <div key={mission.id} className={styles.missionCut} aria-hidden="true" />
      <div className={styles.missionShade} aria-hidden="true" />

      <div className={styles.missionBody}>
        <h2 id="missions-title">Machines on a mission</h2>
        <div className={styles.missionText}>
          <h3>{mission.title}</h3>
          <p>{mission.body}</p>
          <div className={styles.actions}>
            {found && (
              <button type="button" className={styles.primary} onClick={() => { setSearchQuery(""); setActiveCategory(found.category); scrollToId("catalog-section") }}>
                Browse {found.category}
              </button>
            )}
            <Link href={`/simulator?preset=${mission.preset}`} className={styles.secondary}>{mission.presetLabel} <ArrowRight className="size-4" aria-hidden="true" /></Link>
          </div>
        </div>
        <div className={styles.missionPicker}>
          <div role="group" aria-label="Missions" className={styles.missionTabs}>
            {MISSIONS.map((m, i) => (
              <button key={m.id} type="button" aria-pressed={i === index} onClick={() => pick(i)}>
                <span className={styles.missionTime} aria-hidden="true">
                  {i === index && auto && <span onAnimationEnd={() => setIndex((index + 1) % MISSIONS.length)} />}
                </span>
                {m.tab}
              </button>
            ))}
          </div>
          {!reduced && (
            <button type="button" className={styles.missionPause} aria-label={playing ? "Stop changing missions automatically" : "Change missions automatically"} onClick={() => setPlaying(!playing)}>
              {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
