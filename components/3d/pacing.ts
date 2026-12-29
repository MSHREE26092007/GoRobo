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
  // Starting a scene slows the others down for a moment, which says nothing about the device.
  if (pinned() || running || !get().frame(now)) return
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

/** A scene starts as soon as the page has stood still for this long. */
const PAUSE = 140
/** Someone who keeps scrolling gets the next scene after this long anyway, or they would only see still images. */
const KEEPS_SCROLLING = 450
/** Start the next scene even if this one never reports back. */
const PATIENCE = 5000

type Waiting = { el: Element; start: () => void }
const queue = new Set<Waiting>()
let running: Waiting | null = null
let runningSince = 0
let freeSince = 0
let lastScroll = -Infinity
let timer: ReturnType<typeof setTimeout> | undefined

const onScroll = () => { lastScroll = performance.now() }

function distance(el: Element) {
  const r = el.getBoundingClientRect()
  return Math.max(0, r.top - window.innerHeight, -r.bottom)
}

function look() {
  timer = undefined
  const now = performance.now()
  if (running && now - runningSince > PATIENCE) {
    running = null
    freeSince = now
    get().rest()
  }
  if (!queue.size && !running) {
    window.removeEventListener("scroll", onScroll)
    return
  }
  // Phones take the drawing contexts of hidden tabs away, so wait until this one is back.
  if (queue.size && !running && !document.hidden && (now - lastScroll >= PAUSE || now - freeSince >= KEEPS_SCROLLING)) {
    // Nearest first, so what is on screen never waits for what is not.
    const next = [...queue].map((w) => ({ w, d: distance(w.el) })).sort((a, b) => a.d - b.d)[0].w
    queue.delete(next)
    running = next
    runningSince = now
    next.start()
  }
  timer = setTimeout(look, 60)
}

/**
 * Starting a scene takes real work: a drawing context, models, textures. Scenes
 * wait here and start one at a time, between scrolls where possible.
 * Call `done` when the scene is up or no longer needed.
 */
export function queueScene(el: Element, start: () => void) {
  const waiting: Waiting = { el, start }
  if (timer === undefined) {
    window.addEventListener("scroll", onScroll, { passive: true })
    // Scrolls went unseen while the queue was empty, and one may be under way.
    lastScroll = freeSince = performance.now()
  }
  queue.add(waiting)
  timer ??= setTimeout(look, 0)
  return function done() {
    queue.delete(waiting)
    if (running === waiting) {
      running = null
      freeSince = performance.now()
      get().rest()
    }
  }
}
