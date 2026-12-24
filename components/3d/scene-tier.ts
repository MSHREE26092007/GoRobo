"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import { isModestGpu, isSoftwareGpu } from "@/lib/scene-pacing"

/**
 * How much 3D this visitor gets.
 * - "pending": server render and first paint. Posters only.
 * - "off": no usable WebGL2, or the visitor asked to save data. Posters only.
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

  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }
  if (nav.connection?.saveData) return "off"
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

/**
 * True once the visitor has scrolled at all. Anything below the fold waits for
 * this, so someone who never scrolls never downloads or renders it.
 */
export function useHasScrolled() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    if (scrolled) return
    const check = () => { if (window.scrollY > 8) setScrolled(true) }
    const frame = requestAnimationFrame(check) // restored scroll position
    window.addEventListener("scroll", check, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", check)
    }
  }, [scrolled])
  return scrolled
}
