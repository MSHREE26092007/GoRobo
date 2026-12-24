"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { ArrowDown, ArrowRight } from "lucide-react"
import { SceneLoader } from "./SceneLoader"
import { scrollToId } from "./scroll-to"
import styles from "./experience.module.css"

const FinaleScene = dynamic(() => import("./FinaleScene"), { ssr: false })
const NO_PROPS = {}

/** Closing scene. Sits directly above the catalogue, so "Shop" leads straight into it. */
export function FinalCallToAction() {
  return (
    <section className={`${styles.experience} ${styles.finale}`} aria-labelledby="finale-title">
      <SceneLoader
        scene={FinaleScene} sceneProps={NO_PROPS} posterClass={styles.posterFinale} stillWhenReduced
        label="Two robot arms, a rover and a drone in a dark laboratory"
      />
      <div className={styles.finaleShade} aria-hidden="true" />
      <div className={styles.finaleBody}>
        <h2 id="finale-title">Imagine. Build. Automate.</h2>
        <p>Everything you need to bring your next robotics innovation to life.</p>
        <div className={styles.actions}>
          <a href="#catalog-section" className={styles.primary} onClick={(e) => { if (scrollToId("catalog-section")) e.preventDefault() }}>
            Shop Components <ArrowDown className="size-4" aria-hidden="true" />
          </a>
          <Link href="/projects" className={styles.secondary}>Build Your Project <ArrowRight className="size-4" aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  )
}
