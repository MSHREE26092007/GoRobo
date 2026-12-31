"use client"

import { Component, useCallback, useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from "react"
import { quality, queueScene, useQualityLevel } from "./pacing"
import { isFrugal, useReducedMotion, useSceneTier, useSettled, type LiveTier } from "./scene-tier"
import { addLoss, isHopeless, NO_LOSSES, STILLS } from "@/lib/scene-pacing"
import styles from "./experience.module.css"

export type SceneProps = {
  tier: LiveTier
  /** False while off screen: the scene keeps moving but is not drawn. */
  active: boolean
  reducedMotion: boolean
  onReady: () => void
  /** The browser took the drawing context away, as phones do when memory is short. */
  onLost: () => void
}

export class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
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
  /** Or the still picture itself, for one that visitors can move. */
  poster?: ReactNode
  /** Text alternative for the scene. */
  label: string
  /** Keep the still image for visitors who prefer reduced motion. */
  stillWhenReduced?: boolean
  /** Keep the still image whatever the visitor's settings. */
  still?: boolean
  /** Wait until the visitor is close, for a scene with a big file to download. */
  lazy?: boolean
  /** Names what the scene shows. A new value brings the still image back until that is drawn. */
  view?: string
  className?: string
}

/**
 * Shows a still image, then swaps in a live scene. Scenes start by themselves once
 * the page has loaded, nearest first, and stay up, so they are already moving when
 * the visitor scrolls to them. On frugal devices, or once the browser has taken a
 * drawing context away, a scene is only up while it is near the viewport.
 * Any failure (no WebGL, chunk error) just leaves the still image.
 */
export function SceneLoader<P extends object>({
  scene: Scene, sceneProps, posterClass, posterStyle, poster, label, stillWhenReduced = false, still = false, lazy = false, view = "", className = "",
}: SceneLoaderProps<P>) {
  const host = useRef<HTMLDivElement>(null)
  const tier = useSceneTier()
  const reducedMotion = useReducedMotion()
  const [shown, setShown] = useState(false)
  const [near, setNear] = useState(false)
  const [active, setActive] = useState(false)
  const [drawn, setDrawn] = useState<string | null>(null)
  const ready = drawn === view
  const [failed, setFailed] = useState(false)
  const [losses, setLosses] = useState(NO_LOSSES)
  const settled = useSettled()
  const level = useQualityLevel()
  /** Set when the scene's turn comes, and kept for as long as it is up. */
  const [granted, setGranted] = useState<LiveTier | null>(null)
  const finish = useRef<() => void>(undefined)

  useEffect(() => {
    const el = host.current
    if (!el) return
    const mount = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true) }, { rootMargin: "70% 0px" })
    // Kept well past the point where it starts, so scrolling back and forth does not start it again.
    const keep = new IntersectionObserver(([e]) => { if (!e.isIntersecting) setNear(false) }, { rootMargin: tier === "high" ? "220% 0px" : "130% 0px" })
    const run = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { rootMargin: "20% 0px" })
    // Some scenes are left out of narrow layouts, and those must not start.
    const size = new ResizeObserver(() => setShown(el.offsetWidth > 0))
    mount.observe(el)
    keep.observe(el)
    run.observe(el)
    size.observe(el)
    return () => {
      size.disconnect()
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
  const onLost = useCallback(() => {
    const now = performance.now()
    setLosses((l) => addLoss(l, now))
  }, [])

  const able = level < STILLS && (tier === "low" || tier === "high") && !isHopeless(losses) && !failed
  const wanted = able && settled && shown && (near || (!lazy && losses === NO_LOSSES && !isFrugal())) && !still && !(stillWhenReduced && reducedMotion)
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
  }, [wanted, tier, losses])

  return (
    <div ref={host} role="img" aria-label={label} data-live={live || undefined} className={`absolute inset-0 ${className}`}>
      <div style={posterStyle} className={`${styles.poster} ${posterClass} ${live && ready ? styles.posterHidden : ""}`}>{poster}</div>
      {live && granted && (
        <div className={`${styles.live} ${ready ? styles.liveReady : ""}`}>
          <SceneBoundary onError={onFail}>
            <Scene {...sceneProps} tier={granted} active={active} reducedMotion={reducedMotion} onReady={onReady} onLost={onLost} />
          </SceneBoundary>
        </div>
      )}
    </div>
  )
}
