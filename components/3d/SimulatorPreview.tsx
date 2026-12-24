"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useMemo, useState } from "react"
import { ArrowRight } from "lucide-react"
import { SIMULATOR_PRESETS } from "@/lib/project-simulator"
import { SceneLoader } from "./SceneLoader"
import type { PreviewKind } from "./SimulatorPreviewScene"
import styles from "./experience.module.css"

const SimulatorPreviewScene = dynamic(() => import("./SimulatorPreviewScene"), { ssr: false })

/** 3D stand-in for each existing simulator preset. The simulator itself is untouched. */
const PREVIEW: Record<string, PreviewKind> = {
  "autonomous-rover": "rover",
  "fpv-drone": "drone",
  "smart-garden": "esp32",
  "ultrasonic-radar": "ultrasonic",
  "rfid-door-lock": "arduino-uno",
}
const PRESETS = SIMULATOR_PRESETS.filter((p) => p.id in PREVIEW)

export function SimulatorPreview() {
  const [id, setId] = useState(PRESETS[0].id)
  const preset = PRESETS.find((p) => p.id === id) ?? PRESETS[0]
  const sceneProps = useMemo(() => ({ kind: PREVIEW[id] }), [id])

  return (
    <section className={styles.section} aria-labelledby="simulator-title">
      <div className={styles.simulator}>
        <div className={styles.simulatorView}>
          <SceneLoader scene={SimulatorPreviewScene} sceneProps={sceneProps} posterClass={styles.posterSimulator} label={`Animated preview: ${preset.title}`} />
        </div>
        <div className={styles.simulatorInfo}>
          <h2 id="simulator-title">Test it before you buy it</h2>
          <p>The Project Simulator runs your build in the browser: choose components, check the wiring and pinout, generate the firmware, then order the parts.</p>
          <fieldset>
            <legend>Start from a project</legend>
            {PRESETS.map((p) => (
              <label key={p.id}>
                <input type="radio" name="simulator-preset" value={p.id} checked={p.id === id} onChange={() => setId(p.id)} />
                <span>{p.shortLabel}<small>{p.difficulty}, {p.buildTime.toLowerCase()}</small></span>
              </label>
            ))}
          </fieldset>
          <div className={styles.actions}>
            <Link href={`/simulator?preset=${preset.id}`} className={styles.primary}>Open in the simulator <ArrowRight className="size-4" aria-hidden="true" /></Link>
            <Link href="/simulator?preset=custom-sandbox" className={styles.secondary}>Start from scratch</Link>
          </div>
        </div>
      </div>
    </section>
  )
}
