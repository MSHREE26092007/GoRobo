"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { ArrowRight, Pause, Play } from "lucide-react"
import { SEQUENCE_STEPS } from "@/lib/homepage-experience"
import { Playhead } from "@/lib/sequence-playhead"
import { SceneLoader } from "./SceneLoader"
import { useReducedMotion, useSceneTier, useSettled } from "./scene-tier"
import { initialSequence, type SequenceState } from "./sequence-state"
import styles from "./experience.module.css"

const SequenceScene = dynamic(() => import("./SequenceScene"), { ssr: false })

/** A rover builds itself in a loop. Scrolling through the section moves the build along. */
export function AutomationSequence() {
  const section = useRef<HTMLElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [state] = useState<{ current: SequenceState }>(() => ({ current: initialSequence() }))
  const [sceneProps] = useState(() => ({ state }))
  const [head] = useState<{ current: Playhead }>(() => ({ current: new Playhead() }))
  const [current, setCurrent] = useState(0)
  const [playing, setPlaying] = useState(true)
  /** Keyboard focus is on a caption's link, which must not slip away. */
  const [reading, setReading] = useState(false)
  const tier = useSceneTier()
  const reduced = useReducedMotion()
  const settled = useSettled()
  const [broken, setBroken] = useState(false)
  const still = tier === "off" || reduced || broken

  useEffect(() => {
    const el = section.current
    if (!el || still || tier === "pending" || !settled) return
    let release: (() => void) | undefined
    let cancelled = false
    import("./sequence-timeline").then(({ bindSequence }) => {
      if (cancelled) return
      release = bindSequence(el, state.current, head.current, (index, progress) => {
        setCurrent(index)
        bar.current?.style.setProperty("transform", `scaleY(${progress})`)
      })
    }).catch(() => {
      // Without the timeline, show every step at once instead of a long empty scroll.
      if (!cancelled) setBroken(true)
    })
    return () => {
      cancelled = true
      release?.()
    }
  }, [still, tier, state, head, settled])

  useEffect(() => { head.current.playing = playing && !reading }, [head, playing, reading])

  return (
    <section ref={section} className={still ? styles.sequenceStill : styles.sequence} aria-labelledby="sequence-title">
      <div className={styles.sequenceStage}>
        <SceneLoader
          scene={SequenceScene} sceneProps={sceneProps} posterClass={styles.posterSequence} stillWhenReduced still={broken}
          label="A four-wheel robot rover being assembled from separate parts by a robot arm"
        />
        <div className={styles.sequenceShade} aria-hidden="true" />
        <div className={styles.sequenceBody}>
          <h2 id="sequence-title" className={styles.sequenceTitle}>From parts to a working robot</h2>
          <div className={styles.steps}>
            <div className={styles.track} aria-hidden="true"><div ref={bar} /></div>
            <ol onFocus={(e) => setReading(e.target.matches(":focus-visible"))} onBlur={() => setReading(false)}>
              {SEQUENCE_STEPS.map((s, i) => (
                <li key={s.title} data-active={still || i === current || undefined}>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                  {i === SEQUENCE_STEPS.length - 1 && (
                    <Link href="/simulator?preset=autonomous-rover" className={styles.inlineLink} tabIndex={still || i === current ? 0 : -1}>
                      Build this rover in the simulator <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  )}
                </li>
              ))}
            </ol>
            {!still && (
              <button type="button" className={styles.sequencePause} aria-label={playing ? "Pause the build" : "Play the build"} onClick={() => setPlaying(!playing)}>
                {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
