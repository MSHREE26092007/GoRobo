"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowRight, Pause, Play } from "lucide-react"
import { BUILD_FILM, BUILD_PLAYBACK_RATE, FilmHead, stepAt } from "@/lib/build-film"
import { SEQUENCE_STEPS } from "@/lib/homepage-experience"
import { useInView, useReducedMotion, useSettled } from "./scene-tier"
import { BUILD_TALL, TALL, useDeviceAllowsVideo, useTall } from "./video-support"
import styles from "./experience.module.css"

/**
 * A film of a rover being built. It plays in a loop, and scrolling through the
 * section moves it along or back. Visitors who get no film see one still image
 * and all the steps at once.
 */
export function AutomationSequence() {
  const section = useRef<HTMLElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const head = useRef<FilmHead | null>(null)
  const reduced = useReducedMotion()
  const settled = useSettled()
  const allowed = useDeviceAllowsVideo()
  const tall = useTall(BUILD_TALL)
  const { src } = tall ? BUILD_FILM.tall : BUILD_FILM.wide
  const [current, setCurrent] = useState(0)
  const [playing, setPlaying] = useState(true)
  /** Keyboard focus is on a caption's link, which must not slip away. */
  const [reading, setReading] = useState(false)
  /** On the way here, so worth fetching the film. Stays true, so it is fetched once. */
  const [near, setNear] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const onScreen = useInView(stage)
  /** The file whose picture is up, so that turning a phone brings the still back until the other one plays. */
  const [drawn, setDrawn] = useState("")
  const [failed, setFailed] = useState("")
  /** The second shown last. The other cut takes over from there when a phone or tablet is turned. */
  const place = useRef(0)
  const still = reduced || !allowed || failed === src
  const live = settled && near && !still

  const show = useCallback((time: number) => {
    place.current = time
    setCurrent(stepAt(time))
    bar.current?.style.setProperty("transform", `scaleY(${Math.min(time / BUILD_FILM.finish, 1)})`)
  }, [])

  const play = useCallback((el: HTMLVideoElement) => {
    // Phones refuse to start a video by itself in battery saver. The button then offers it, and scrolling still works.
    el.defaultPlaybackRate = BUILD_PLAYBACK_RATE
    el.playbackRate = BUILD_PLAYBACK_RATE
    el.play().catch((e: DOMException) => { if (e.name === "NotAllowedError") setPlaying(false) })
  }, [])

  useEffect(() => {
    const el = section.current
    if (!el) return
    const soon = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true) }, { rootMargin: "100% 0px" })
    // The section starts right below the title, so being close says little. Scrolling does.
    const watch = () => soon.observe(el)
    if (window.scrollY > 0) watch()
    else window.addEventListener("scroll", watch, { passive: true, once: true })
    return () => {
      soon.disconnect()
      window.removeEventListener("scroll", watch)
    }
  }, [])

  useEffect(() => {
    const el = video.current
    const box = section.current
    if (!el || !box || !onScreen) return
    const film = (head.current = new FilmHead(BUILD_FILM.finish))
    /** How far through the section the visitor is, from 0 to 1. */
    const share = () => {
      const { top, height } = box.getBoundingClientRect()
      return Math.min(Math.max(-top / (height - window.innerHeight), 0), 1)
    }
    let last = share()
    let frame = 0
    let then = 0
    /** Where this scroll sent the film last. The caption waits for that picture; `onTimeUpdate` shows the final one. */
    let asked: number | null = null
    const follow = (time: number) => {
      const at = film.tick(Math.min(Math.max(time - then, 0) / 1000, 0.1))
      then = time
      if (at !== null) {
        // One jump at a time: asking for more than the device can decode shows nothing at all.
        const ready = !el.seeking
        if (ready && asked !== null) show(asked) // its picture is up now
        if (ready || !film.scrubbing) el.currentTime = asked = at
      }
      frame = film.scrubbing ? requestAnimationFrame(follow) : 0
      if (!frame && film.playing) play(el)
    }
    const onScroll = () => {
      const now = share()
      film.scroll(now - last, el.currentTime)
      last = now
      if (!film.scrubbing || frame) return
      el.pause()
      asked = null
      then = performance.now()
      frame = requestAnimationFrame(follow)
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      cancelAnimationFrame(frame)
      head.current = null
    }
  }, [live, src, onScreen, show, play])

  useEffect(() => {
    const el = video.current
    if (!el) return
    const runs = playing && !reading
    if (head.current) head.current.playing = runs
    if (!runs || !onScreen) el.pause()
    else if (!head.current?.scrubbing) play(el)
  }, [playing, reading, onScreen, live, src, play])

  return (
    <section ref={section} className={still ? styles.sequenceStill : styles.sequence} aria-labelledby="sequence-title">
      <div ref={stage} className={styles.sequenceStage}>
        <div role="img" aria-label={BUILD_FILM.label} className={styles.buildFilm}>
          <picture>
            <source media={still ? TALL : BUILD_TALL} srcSet={still ? BUILD_FILM.tall.still : BUILD_FILM.tall.poster} />
            <img src={still ? BUILD_FILM.wide.still : BUILD_FILM.wide.poster} alt="" loading="lazy" />
          </picture>
          {live && (
            <video
              key={src} ref={video} src={src} muted loop playsInline preload="auto" disablePictureInPicture tabIndex={-1} aria-hidden="true"
              data-drawn={drawn === src || undefined} onLoadedMetadata={(e) => { if (place.current) e.currentTarget.currentTime = place.current }}
              onLoadedData={() => setDrawn(src)} onError={() => setFailed(src)}
              onTimeUpdate={(e) => { if (!head.current?.scrubbing) show(e.currentTarget.currentTime) }}
            />
          )}
        </div>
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
            {live && (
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
