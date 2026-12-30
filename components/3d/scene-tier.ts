"use client"

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react"
import { isModestGpu, isSoftwareGpu } from "@/lib/scene-pacing"

/**
 * How much 3D this visitor gets.
 * - "pending": server render and first paint. Posters only.
 * - "off": no usable WebGL2. Posters only.
 * - "low": phones, built-in graphics and modest machines. No shadow maps, lower resolution.
 * - "high": everything.
 */
export type SceneTier = "pending" | "off" | "low" | "high"
export type LiveTier = "low" | "high"

let cached: SceneTier | null = null

function detect(): SceneTier {
  // ?scene=off|low|high forces a tier, for QA on any machine.
  const forced = new URLSearchParams(window.location.search).get("scene")
  if (forced === "off" || forced === "low" || forced === "high") return forced

  const nav = navigator as Navigator & { deviceMemory?: number }
  let modestGpu = false
  try {
    const canvas = document.createElement("canvas")
    // Refuses software rendering, which would run at a few frames per second.
    const gl = canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true })
    if (!gl) return "off"
    const info = gl.getExtension("WEBGL_debug_renderer_info")
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "")
    if (isSoftwareGpu(renderer)) return "off"
    modestGpu = isModestGpu(renderer)
    gl.getExtension("WEBGL_lose_context")?.loseContext()
  } catch {
    return "off"
  }
  const small = window.matchMedia("(max-width: 820px), (pointer: coarse)").matches
  const modest = (nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4
  return small || modest || modestGpu ? "low" : "high"
}

/** Little memory, or a visitor who asked the browser to save data: only have the scenes near the viewport up. */
export function isFrugal() {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }
  return !!nav.connection?.saveData || (nav.deviceMemory ?? 8) <= 2
}

const noop = () => () => {}

export function useSceneTier(): SceneTier {
  return useSyncExternalStore(noop, () => (cached ??= detect()), () => "pending")
}

function subscribeMotion(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
  mq.addEventListener("change", onChange)
  return () => mq.removeEventListener("change", onChange)
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  )
}

/** Keep story playback separate from the larger area used for preloading scenes. */
export function useInView(target: RefObject<HTMLElement | null>) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!target.current) return
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.intersectionRatio >= 0.5)
    }, { threshold: 0.5 })
    observer.observe(target.current)
    return () => observer.disconnect()
  }, [target])
  return visible
}

/** Longest to hold the scenes back for a page whose photos are slow to arrive. */
const LOAD_LIMIT = 2000

/** True once the page itself has loaded and the browser has a moment to spare for 3D. */
export function useSettled() {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (settled) return
    let idle: number | undefined
    const go = () => {
      window.removeEventListener("load", go)
      clearTimeout(limit)
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(() => setSettled(true), { timeout: 1000 })
      else setSettled(true)
    }
    const limit = setTimeout(go, document.readyState === "complete" ? 0 : LOAD_LIMIT)
    window.addEventListener("load", go)
    return () => {
      window.removeEventListener("load", go)
      clearTimeout(limit)
      if (idle !== undefined) window.cancelIdleCallback(idle)
    }
  }, [settled])
  return settled
}
