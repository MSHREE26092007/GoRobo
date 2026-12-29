"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Pause, Play } from "lucide-react"
import { canPlayVideo, HERO_VIDEO } from "@/lib/hero-video"
import { useReducedMotion, useSettled } from "./scene-tier"
import styles from "./experience.module.css"

/** Where the text sits above the picture. The same condition as in experience.module.css. */
const TALL = "(max-width: 820px), (max-width: 1100px) and (orientation: portrait)"

function subscribeTall(onChange: () => void) {
  const mq = window.matchMedia(TALL)
  mq.addEventListener("change", onChange)
  return () => mq.removeEventListener("change", onChange)
}

let allowed: boolean | undefined

/** Decided once, or a phone that loses signal would drop a video it already has. */
function deviceAllows() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } }
  return (allowed ??= canPlayVideo({
    memory: nav.deviceMemory, cores: nav.hardwareConcurrency, saveData: nav.connection?.saveData, connection: nav.connection?.effectiveType,
  }))
}

/**
 * A silent, looping video over a still image. The still is part of the page and
 * shows at once; the video is only fetched when the page itself has loaded, and
 * only on devices that play it well. Anything that goes wrong leaves the still.
 */
export function HeroVideo() {
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const reducedMotion = useReducedMotion()
  const settled = useSettled()
  const tall = useSyncExternalStore(subscribeTall, () => window.matchMedia(TALL).matches, () => false)
  const { src } = tall ? HERO_VIDEO.tall : HERO_VIDEO.wide
  const [playing, setPlaying] = useState(true)
  const [onScreen, setOnScreen] = useState(false)
  /** The file whose picture is up, so that turning a phone brings the still back until the other one plays. */
  const [drawn, setDrawn] = useState("")
  const [failed, setFailed] = useState("")
  const live = settled && failed !== src && !reducedMotion && deviceAllows()

  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    const el = video.current
    if (!el) return
    if (!playing || !onScreen) {
      el.pause()
      return
    }
    // Phones refuse to start a video by itself in battery saver. The button then offers it.
    el.play().catch((e: DOMException) => { if (e.name === "NotAllowedError") setPlaying(false) })
  }, [playing, onScreen, live, src])

  return (
    <>
      <div ref={box} role="img" aria-label={HERO_VIDEO.label} className={styles.heroVideo}>
        <picture>
          <source media={TALL} srcSet={HERO_VIDEO.tall.poster} />
          <img src={HERO_VIDEO.wide.poster} alt="" fetchPriority="high" />
        </picture>
        {live && (
          <video
            key={src} ref={video} src={src} muted loop playsInline preload="none" disablePictureInPicture tabIndex={-1} aria-hidden="true"
            data-drawn={drawn === src || undefined} onPlaying={() => setDrawn(src)} onError={() => setFailed(src)}
          />
        )}
      </div>
      {HERO_VIDEO.placeholder && <p className={styles.placeholderMark}>Placeholder video. Real footage goes here.</p>}
      {live && (
        <button type="button" className={styles.heroPause} aria-label={playing ? "Pause the video" : "Play the video"} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
        </button>
      )}
    </>
  )
}
