"use client"

import { Component, useCallback, useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from "react"
import { quality, queueScene, useQualityLevel } from "./pacing"
import { useHasScrolled, useReducedMotion, useSceneTier, type LiveTier } from "./scene-tier"
import { STILLS } from "@/lib/scene-pacing"
import styles from "./experience.module.css"

export type SceneProps = {
  tier: LiveTier
  /** False while off screen: the render loop stops. */
  active: boolean
  reducedMotion: boolean
  onReady: () => void
  onFail: () => void
}

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

type SceneLoaderProps<P extends object> = {
  /** A next/dynamic component with ssr disabled, so three.js stays out of the main bundle. */
  scene: ComponentType<SceneProps & P>
  sceneProps: P
  /** CSS class that paints the still image shown before, or instead of, the live scene. */
  posterClass: string
  posterStyle?: CSSProperties
  /** Text alternative for the scene. */
  label: string
  /** Keep the still image for visitors who prefer reduced motion. */
  stillWhenReduced?: boolean
  /** Keep the still image whatever the visitor's settings. */
  still?: boolean
  /** Names what the scene shows. A new value brings the still image back until that is drawn. */
  view?: string
  /** Above the fold: start once the page has loaded instead of on first scroll. */
  afterLoad?: boolean
  className?: string
}

/**
 * Shows a still image, then swaps in a live scene when it is close to the
 * viewport and the visitor has stopped scrolling. It stays up while they read
 * around it and unmounts far off screen, which frees its WebGL context.
 * Any failure (no WebGL, chunk error, lost context) just leaves the still image.
 */
export function SceneLoader<P extends object>({
  scene: Scene, sceneProps, posterClass, posterStyle, label, stillWhenReduced = false, still = false, view = "", afterLoad = false, className = "",
}: SceneLoaderProps<P>) {
  const host = useRef<HTMLDivElement>(null)
  const tier = useSceneTier()
  const reducedMotion = useReducedMotion()
  const [near, setNear] = useState(false)
  const [active, setActive] = useState(false)
  const [drawn, setDrawn] = useState<string | null>(null)
  const ready = drawn === view
  const [failed, setFailed] = useState(false)
  const [settled, setSettled] = useState(false)
  const scrolled = useHasScrolled()
  const level = useQualityLevel()
  /** Set when the scene's turn comes, and kept for as long as it is up. */
  const [granted, setGranted] = useState<LiveTier | null>(null)
  const finish = useRef<() => void>(undefined)

  useEffect(() => {
    if (settled || !afterLoad) return
    let idle: number | undefined
    const go = () => {
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(() => setSettled(true), { timeout: 1500 })
      else setSettled(true)
    }
    if (document.readyState === "complete") go()
    else window.addEventListener("load", go, { once: true })
    return () => {
      window.removeEventListener("load", go)
      if (idle !== undefined) window.cancelIdleCallback(idle)
    }
  }, [settled, afterLoad])

  useEffect(() => {
    const el = host.current
    if (!el) return
    const mount = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true) }, { rootMargin: "70% 0px" })
    // Kept well past the point where it starts, so scrolling back and forth does not start it again.
    const keep = new IntersectionObserver(([e]) => { if (!e.isIntersecting) setNear(false) }, { rootMargin: tier === "high" ? "220% 0px" : "130% 0px" })
    const run = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { rootMargin: "4% 0px" })
    mount.observe(el)
    keep.observe(el)
    run.observe(el)
    return () => {
      mount.disconnect()
      keep.disconnect()
      run.disconnect()
    }
  }, [tier])

  const onReady = useCallback(() => {
    setDrawn(view)
    finish.current?.()
  }, [view])
  const onFail = useCallback(() => {
    setFailed(true)
    finish.current?.()
  }, [])

  const wanted = level < STILLS && (tier === "low" || tier === "high") && (afterLoad ? settled : scrolled) && near && !failed && !still && !(stillWhenReduced && reducedMotion)
  const live = wanted && granted !== null
  useEffect(() => {
    if (!wanted || !host.current) return
    const done = queueScene(host.current, () => setGranted(tier === "high" && quality().rich ? "high" : "low"))
    finish.current = done
    return () => {
      done()
      setGranted(null)
      setDrawn(null)
    }
  }, [wanted, tier])

  return (
    <div ref={host} role="img" aria-label={label} data-live={live || undefined} className={`absolute inset-0 ${className}`}>
      <div style={posterStyle} className={`${styles.poster} ${posterClass} ${live && ready ? styles.posterHidden : ""}`} />
      {live && granted && (
        <div className={`${styles.live} ${ready ? styles.liveReady : ""}`}>
          <SceneBoundary onError={onFail}>
            <Scene {...sceneProps} tier={granted} active={active} reducedMotion={reducedMotion} onReady={onReady} onFail={onFail} />
          </SceneBoundary>
        </div>
      )}
    </div>
  )
}
