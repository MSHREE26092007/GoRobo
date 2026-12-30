"use client"

import { useLayoutEffect, useRef, useState } from "react"
import { flightAt, flightScale, type Point } from "@/lib/cart-flight"
import styles from "./moments.module.css"

/** Seconds after the click. The sound follows the same times. */
export const LIFTS = 0.25
export const LANDS = 1.15
export const ENDS = LANDS + 0.65

export type Flight = {
  id: number
  /** Where it starts. */
  from: { left: number; top: number; width: number; height: number }
  /** The icon it goes into. */
  cart: Element
  image?: string
  /** The image is on the page already, so it can be shown at once. */
  loaded: boolean
  quantity: number
  /** Only the "+1". */
  still: boolean
}

const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)" // the same as --ease on the homepage
const STEPS = 28
const smooth = (t: number) => t * t * (3 - 2 * t)
const at = ([x, y]: Point, scale: number) => `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`

/** The product photo lifts off the page and goes into the cart icon. */
export function PhotoFlight({ from, cart, image, loaded, quantity, still }: Flight) {
  const carrier = useRef<HTMLDivElement>(null)
  const plus = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(loaded)

  useLayoutEffect(() => {
    const start: Point = [from.left + from.width / 2, from.top + from.height / 2]
    let aim: Point | null = null
    let end = 0
    /** Reads where the icon is now. True when it has moved. */
    const look = () => {
      const { left, top, width, height } = cart.getBoundingClientRect()
      if (!width) return false // the page with this cart button is gone
      const [x, y] = [left + width / 2, top + height / 2]
      if (aim && Math.hypot(aim[0] - x, aim[1] - y) < 2) return false
      aim = [x, y]
      end = width / Math.max(from.width, from.height)
      return true
    }
    if (!look()) return

    const lifted: Point = [start[0], start[1] - 8]
    const trip = (): Keyframe[] => [
      { transform: at(start, 1), offset: 0, easing: EASE },
      ...Array.from({ length: STEPS + 1 }, (_, i) => {
        const t = smooth(i / STEPS)
        return { transform: at(flightAt(lifted, aim!, t), 1.04 * flightScale(t, end)), offset: (LIFTS + (LANDS - LIFTS) * (i / STEPS)) / LANDS }
      }),
    ]
    const badge = (): Keyframe[] => {
      const [x, y] = aim!
      // A cart at the top of the screen sends its "+1" down, any other sends it up.
      const rise = y < 120 ? 40 : -40
      return [
        { transform: at([x, y + rise * 0.5], 0.6), opacity: 0, easing: EASE },
        { transform: at([x, y + rise], 1), opacity: 1, offset: 0.3 },
        { transform: at([x, y + rise], 1), opacity: 1, offset: 0.7 },
        { transform: at([x, y + rise * 1.3], 1), opacity: 0 },
      ]
    }

    const seen = still ? 0 : LANDS
    const pop = plus.current?.animate(badge(), { delay: seen * 1000, duration: (ENDS - seen) * 1000, fill: "both" })
    const move = carrier.current?.animate(trip(), { duration: LANDS * 1000, fill: "both" })
    const fade = carrier.current?.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.07 }, { opacity: 1, offset: 0.93 }, { opacity: 0 }],
      { duration: (LANDS + 0.04) * 1000, fill: "both" },
    )
    // The first part makes the cart button wider, which moves its icon. The photo follows it until it
    // lands. Then the button bounces, and the "+1" stays put.
    let frame = 0
    const started = performance.now()
    const follow = (now: number) => {
      if (look()) {
        ;(move?.effect as KeyframeEffect | undefined)?.setKeyframes(trip())
        ;(pop?.effect as KeyframeEffect | undefined)?.setKeyframes(badge())
      }
      frame = now - started < LANDS * 1000 ? requestAnimationFrame(follow) : 0
    }
    frame = requestAnimationFrame(follow)
    return () => {
      cancelAnimationFrame(frame)
      for (const a of [pop, move, fade]) a?.cancel()
    }
    // A flight never changes once it has started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      {!still && (
        <div ref={carrier} className={styles.carrier} data-flight="true">
          <div className={styles.photo} style={{ width: from.width, height: from.height }}>
            {image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" decoding="sync" hidden={!shown} onLoad={() => setShown(true)} />
            )}
            {!shown && (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <rect x="6" y="6" width="12" height="12" rx="2" />
                <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
              </svg>
            )}
          </div>
        </div>
      )}
      <div ref={plus} className={styles.plus}><span>+{quantity}</span></div>
    </>
  )
}
