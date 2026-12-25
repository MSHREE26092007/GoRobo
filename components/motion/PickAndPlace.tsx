"use client"

import { useLayoutEffect, useRef } from "react"
import { flightRoute, routeAt, routePath, type Point } from "@/lib/cart-flight"
import styles from "./moments.module.css"

/** Seconds after the click. */
export const GRIPS = 0.2
export const LANDS = 0.9
export const GONE = LANDS + 0.2 // the gripper has faded out
export const ENDS = 1.5
const RELEASES = 0.78

export type Flight = { id: number; from: Point; cart: Point; image?: string; quantity: number; still: boolean }

const CLAW = ["body", "left", "right"] as const
export const CLAW_PICTURES = CLAW.map((name) => `/moments/gripper-${name}.webp`)

const smooth = (t: number) => t * t * (3 - 2 * t)
const at = ([x, y]: Point, more = "") => `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) ${more}`

/** The orange gripper picks the part up, follows a circuit trace and drops it in the cart. */
export function PickAndPlace({ from, cart, image, quantity, still }: Flight) {
  const carrier = useRef<HTMLDivElement>(null)
  const part = useRef<HTMLDivElement>(null)
  const claw = useRef<HTMLDivElement>(null)
  const trace = useRef<SVGSVGElement>(null)
  const plus = useRef<HTMLDivElement>(null)

  // Let go just above the cart, or just below it when it sits at the top of the screen.
  const above: Point = [cart[0], Math.max(96, cart[1] - 46)]
  const route = still || typeof window === "undefined" ? [from] : flightRoute(from, above, { width: window.innerWidth, height: window.innerHeight })
  const start = route[0]
  const stop = route[route.length - 1]
  const path = routePath(route)

  useLayoutEffect(() => {
    const running: Animation[] = []
    const started = new Set<Element>()
    const run = (el: Element | null | undefined, frames: Keyframe[], from: number, to: number, easing = "linear") => {
      if (!el?.animate) return
      // Only an element's first step may hold it in place beforehand: a later one would hide the first.
      running.push(el.animate(frames, { delay: from * 1000, duration: (to - from) * 1000, easing, fill: started.has(el) ? "forwards" : "both" }))
      started.add(el)
    }
    // A cart at the top of the screen sends its "+1" down, any other sends it up.
    const rise = cart[1] < 120 ? 34 : -34
    const seen = still ? 0 : LANDS
    run(plus.current, [
      { transform: at([cart[0], cart[1] + rise * 0.5], "scale(0.5)"), opacity: 0 },
      { transform: at([cart[0], cart[1] + rise], "scale(1.12)"), opacity: 1, offset: 0.25 },
      { transform: at([cart[0], cart[1] + rise], "scale(1)"), opacity: 1, offset: 0.7 },
      { transform: at([cart[0], cart[1] + rise * 1.4], "scale(1)"), opacity: 0 },
    ], seen, ENDS)
    if (!still) {
      const steps = 28
      run(carrier.current, Array.from({ length: steps + 1 }, (_, i) => ({ transform: at(routeAt(route, smooth(i / steps))) })), GRIPS, RELEASES)
      run(carrier.current, [{ opacity: 0 }, { opacity: 1 }], 0, 0.08)
      run(claw.current, [{ transform: "translateY(-46px)" }, { transform: "none" }], 0, GRIPS - 0.05, "cubic-bezier(0.2, 0.8, 0.3, 1)")
      run(claw.current, [{ transform: "none", opacity: 1 }, { transform: "translateY(-60px)", opacity: 0 }], RELEASES + 0.05, GONE, "ease-in")
      const [, left, right] = Array.from(claw.current?.children ?? [])
      for (const [jaw, side] of [[left, -1], [right, 1]] as const) {
        run(jaw, [{ transform: `translateX(${13 * side}px)` }, { transform: "none" }], GRIPS - 0.1, GRIPS, "ease-in")
        run(jaw, [{ transform: "none" }, { transform: `translateX(${13 * side}px)` }], RELEASES, RELEASES + 0.07, "ease-out")
      }
      run(part.current, [
        { transform: "none", opacity: 1 },
        { transform: `translate(${cart[0] - stop[0]}px, ${cart[1] - stop[1]}px) scale(0.3)`, opacity: 1, offset: 0.92 },
        { transform: `translate(${cart[0] - stop[0]}px, ${cart[1] - stop[1]}px) scale(0.2)`, opacity: 0 },
      ], RELEASES, LANDS, "ease-in")
      trace.current?.querySelectorAll("path").forEach((line) => run(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 0.06, RELEASES - 0.12, "ease-in-out"))
      run(trace.current, [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], 0.04, GONE)
    }
    return () => running.forEach((a) => a.cancel())
    // A flight never changes once it has started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      {!still && (
        <>
          <svg ref={trace} className={styles.trace}>
            <path className={styles.glow} d={path} pathLength={1} />
            <path className={styles.line} d={path} pathLength={1} />
            <circle cx={start[0]} cy={start[1]} r={5} />
            <circle cx={stop[0]} cy={stop[1]} r={5} />
          </svg>
          <div ref={carrier} className={styles.carrier} data-flight="true">
            <div ref={part} className={styles.part}>
              {image && !image.includes("placeholder") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="" />
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                  <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
                </svg>
              )}
            </div>
            <div ref={claw} className={styles.claw}>
              {CLAW_PICTURES.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={src} src={src} alt="" />
              ))}
            </div>
          </div>
        </>
      )}
      <div ref={plus} className={styles.plus}><span>+{quantity}</span></div>
    </>
  )
}
