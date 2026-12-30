"use client"

import { useCallback, useSyncExternalStore } from "react"
import { canPlayVideo } from "@/lib/hero-video"

/** Where the text sits above the picture. The same condition as in experience.module.css. */
export const TALL = "(max-width: 820px), (max-width: 1100px) and (orientation: portrait)"

/** The same for the build story, which fills the screen: a phone held sideways is too low for text above and below the picture. */
export const BUILD_TALL = "(max-width: 820px) and (min-height: 501px), (max-width: 1100px) and (orientation: portrait)"

export function useTall(query = TALL) {
  const subscribe = useCallback((onChange: () => void) => {
    const mq = window.matchMedia(query)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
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
