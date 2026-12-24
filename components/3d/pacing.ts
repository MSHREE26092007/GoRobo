"use client"

import { useSyncExternalStore } from "react"
import { FrameGovernor, QUALITY, STILLS } from "@/lib/scene-pacing"

/** One governor for the page: what one scene learns about the device holds for the next. */
const KEY = "gorobo-3d-quality"
const listeners = new Set<() => void>()
let governor: FrameGovernor | null = null

/** ?scene=low|high shows exactly that tier, for QA, so quality stays put. */
const pinned = () => /[?&]scene=(low|high)\b/.test(window.location.search)

function get() {
  if (governor) return governor
  let saved = 0
  try {
    saved = Number(sessionStorage.getItem(KEY)) || 0
  } catch {} // storage blocked
  // Time in a hidden tab says nothing about speed.
  document.addEventListener("visibilitychange", () => governor?.rest())
  return (governor = new FrameGovernor(pinned() ? 0 : Math.min(Math.max(saved, 0), STILLS)))
}

/** Called once per drawn frame by whichever scenes are on screen. */
export function countFrame(now: number) {
  if (pinned() || !get().frame(now)) return
  try {
    sessionStorage.setItem(KEY, String(get().level))
  } catch {}
  listeners.forEach((f) => f())
}

/** Call when drawing resumes, so the pause is not taken for a slow frame. */
export const restFrames = () => get().rest()

export const quality = () => QUALITY[Math.min(get().level, QUALITY.length - 1)]

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  return () => { listeners.delete(onChange) }
}

/** 0 is full quality; STILLS means this device shows still images. */
export const useQualityLevel = () => useSyncExternalStore(subscribe, () => get().level, () => 0)

// ── Starting scenes ─────────────────────────────────────────────────────────

/** How long the page must stand still before a scene may start. */
const PAUSE = 140
/** Start the next scene even if this one never reports back. */
const PATIENCE = 5000

type Waiting = { el: Element; start: () => void }
const queue = new Set<Waiting>()
let running: Waiting | null = null
let runningSince = 0
let lastScroll = -Infinity
let timer: ReturnType<typeof setTimeout> | undefined

const onScroll = () => { lastScroll = performance.now() }

function distance(el: Element) {
  const r = el.getBoundingClientRect()
  return Math.max(0, r.top - window.innerHeight, -r.bottom)
}

function look() {
  timer = undefined
  if (running && performance.now() - runningSince > PATIENCE) running = null
  if (!queue.size) {
    window.removeEventListener("scroll", onScroll)
    return
  }
  if (!running && performance.now() - lastScroll >= PAUSE) {
    // Nearest first, so what is on screen never waits for what is not.
    const next = [...queue].map((w) => ({ w, d: distance(w.el) })).sort((a, b) => a.d - b.d)[0].w
    queue.delete(next)
    running = next
    runningSince = performance.now()
    get().rest()
    next.start()
  }
  timer = setTimeout(look, 60)
}

/**
 * Starting a scene takes real work: a drawing context, models, textures. Scenes
 * wait here until the visitor stops scrolling and then start one at a time.
 * Call `done` when the scene is up or no longer needed.
 */
export function queueScene(el: Element, start: () => void) {
  const waiting: Waiting = { el, start }
  if (!queue.size) {
    window.addEventListener("scroll", onScroll, { passive: true })
    // Scrolls went unseen while the queue was empty, and one may be under way.
    lastScroll = performance.now()
  }
  queue.add(waiting)
  timer ??= setTimeout(look, 0)
  return function done() {
    queue.delete(waiting)
    if (running === waiting) {
      running = null
      get().rest()
    }
  }
}
