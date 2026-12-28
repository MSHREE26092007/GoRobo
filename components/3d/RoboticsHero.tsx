"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { ArrowDown, ArrowRight, BrainCircuit, ListPlus, Mic, Scan } from "lucide-react"
import { useVoiceAgent } from "@/components/voice/VoiceAgentContext"
import { SceneLoader } from "./SceneLoader"
import { scrollToId } from "./scroll-to"
import styles from "./experience.module.css"

const RoboticsScene = dynamic(() => import("./RoboticsScene"), { ssr: false })
const NO_PROPS = {}

export function RoboticsHero() {
  const { openVoiceAgent } = useVoiceAgent()
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <SceneLoader
        scene={RoboticsScene} sceneProps={NO_PROPS} posterClass={styles.posterHero} afterLoad stillWhenReduced
        label="A robot arm in a dark laboratory, surrounded by floating circuit boards, sensors and motors"
      />
      <div className={styles.heroShade} aria-hidden="true" />
      <div className={styles.heroBody}>
        <h1 id="hero-title" className={styles.heroTitle}>Engineering the future of robotics</h1>
        <p className={styles.heroLead}>Explore components. Build intelligent systems. Turn your ideas into reality.</p>
        <div className={styles.actions}>
          <a href="#catalog-section" className={styles.primary} onClick={(e) => { if (scrollToId("catalog-section")) e.preventDefault() }}>
            Explore Components <ArrowDown className="size-4" aria-hidden="true" />
          </a>
          <Link href="/simulator" className={styles.secondary}>
            Start Building <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        <ul className={styles.shortcuts} aria-label="More tools">
          <li>
            <Link href="/send-list"><ListPlus className="size-4" aria-hidden="true" /> Send whole list</Link>
          </li>
          <li>
            <button type="button" onClick={() => openVoiceAgent()}><Mic className="size-4" aria-hidden="true" /> Talk to the voice agent</button>
          </li>
          <li>
            <a href="#cinematic-showcase" onClick={(e) => { if (scrollToId("cinematic-showcase")) e.preventDefault() }}><Scan className="size-4" aria-hidden="true" /> Scan a part</a>
          </li>
          <li>
            <Link href="/estimate"><BrainCircuit className="size-4" aria-hidden="true" /> Estimate a project</Link>
          </li>
        </ul>
      </div>
    </section>
  )
}
