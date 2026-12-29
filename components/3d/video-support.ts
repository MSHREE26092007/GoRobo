"use client"

import { useSyncExternalStore } from "react"
import { canPlayVideo } from "@/lib/hero-video"

/** Where the text sits above the picture. The same condition as in experience.module.css. */
export const TALL = "(max-width: 820px), (max-width: 1100px) and (orientation: portrait)"

function subscribeTall(onChange: () => void) {
  const mq = window.matchMedia(TALL)
  mq.addEventListener("change", onChange)
  return () => mq.removeEventListener("change", onChange)
}

export function useTall() {
  return useSyncExternalStore(subscribeTall, () => window.matchMedia(TALL).matches, () => false)
}

let allowed: boolean | undefined

/** Decided once, or a phone that loses signal would drop a video it already has. */
function deviceAllows() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } }
  return (allowed ??= canPlayVideo({
    memory: nav.deviceMemory, cores: nav.hardwareConcurrency, saveData: nav.connection?.saveData, connection: nav.connection?.effectiveType,
  }))
}

const never = () => () => {}

/** Whether this device plays video well. True on the server, which cannot know. */
export function useDeviceAllowsVideo() {
  return useSyncExternalStore(never, deviceAllows, () => true)
}
