"use client"

import dynamic from "next/dynamic"
import type { ReactNode } from "react"
import { SceneLoader } from "./SceneLoader"
import styles from "./experience.module.css"

const LiftScene = dynamic(() => import("./LiftScene"), { ssr: false })
const LEFT = { side: "left" } as const
const RIGHT = { side: "right" } as const

/**
 * Working parts lifts in the margins beside narrow content. They stay in view
 * while the content scrolls, sit behind it, and never appear on small screens.
 */
export function SideLifts({ children }: { children: ReactNode }) {
  return (
    <div className={styles.lifts}>
      <div className={styles.liftStage} aria-hidden="true">
        <div className={styles.lift}><SceneLoader scene={LiftScene} sceneProps={LEFT} posterClass={styles.posterLiftLeft} label="" /></div>
        <div className={styles.lift}><SceneLoader scene={LiftScene} sceneProps={RIGHT} posterClass={styles.posterLiftRight} label="" /></div>
      </div>
      {children}
    </div>
  )
}
