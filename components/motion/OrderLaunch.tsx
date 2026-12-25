"use client"

import { useEffect, useLayoutEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { playOrderSound } from "@/lib/order-sounds"
import { LAUNCH, playPackAndLaunch } from "@/lib/store-sounds"
import styles from "./moments.module.css"

const PICTURES = ["/moments/box-lid.webp", "/moments/box-front.webp", "/moments/drone.webp"]
const FRAMES = 12
/** Where each part falls into the box, in percent of the scene. */
const SLOTS = ["26%", "52%", "38%"]
const TUNE_AT = 2.55

/** Fetches the scene (150 KB) while the customer reads the order recap. */
export const preloadOrderLaunch = () => PICTURES.forEach((src) => { new Image().src = src })

/**
 * Shown once a confirmed order comes back: the parts are packed and a drone takes
 * the box away. Purely decorative, on top of the receipt that is already there.
 * Always ends by itself, whether or not the pictures or the sound could load.
 */
export function OrderLaunch({ orderId, parts, onDone }: { orderId: string; parts: string[]; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone }, [onDone])
  const shown = parts.filter((src) => src && !src.includes("placeholder")).slice(0, SLOTS.length)
  const drops = shown.length

  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const tune = () => { playOrderSound("customer", "order-placed", `customer-placed:${orderId}`) }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      tune()
      done.current()
      return
    }

    const running: Animation[] = []
    const started = new Set<Element>()
    const find = (name: string) => el.querySelector(`[data-part="${name}"]`)
    const run = (target: Element | null, frames: Keyframe[], from: number, to: number, easing = "linear", more: KeyframeAnimationOptions = {}) => {
      if (!target?.animate) return
      // Only an element's first step may hold it in place beforehand: a later one would hide the first.
      running.push(target.animate(frames, { delay: from * 1000, duration: (to - from) * 1000, easing, fill: started.has(target) ? "forwards" : "both", ...more }))
      started.add(target)
    }
    const { lid, tape, droneIn, grab, lift, away, end } = LAUNCH

    run(el, [{ opacity: 0 }, { opacity: 1 }], 0, 0.18)
    el.querySelectorAll('[data-part="drop"]').forEach((part, i) => {
      const lands = LAUNCH.drops[i]
      const tilt = [-14, 12, -6][i]
      run(part, [
        { transform: `translateY(-330%) rotate(${tilt * 2}deg)`, opacity: 0 },
        { transform: `translateY(-240%) rotate(${tilt * 1.7}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translateY(0%) rotate(${tilt}deg)`, opacity: 1, offset: 0.92 },
        { transform: `translateY(28%) rotate(${tilt}deg)`, opacity: 0 }, // inside, or it shows through the seam
      ], lands - 0.25, lands, "cubic-bezier(0.5, 0, 0.9, 0.6)")
      run(find("box"), [{ transform: "none" }, { transform: "translateY(1.6%) scaleY(0.985)" }, { transform: "none" }], lands, lands + 0.12, "ease-out", { composite: "add", fill: "none" })
    })
    const show = (frame: number) => ({ transform: `translateX(${(-100 / FRAMES) * frame}%)` })
    run(find("lid"), [show(0), show(FRAMES - 2)], lid, tape - 0.05, `steps(${FRAMES - 2}, end)`)
    run(find("lid"), [show(FRAMES - 1), show(FRAMES - 1)], tape + 0.12, tape + 0.13, "linear")
    run(find("front"), [{ opacity: 1 }, { opacity: 0 }], lid + 0.02, lid + 0.03, "steps(1, start)")

    // The two drone frames alternate, which reads as turning propellers.
    run(find("props"), [{ transform: "none" }, { transform: "translateX(-50%)" }, { transform: "translateX(-50%)" }], 0, 0.07, "steps(2, jump-none)", { iterations: Infinity })
    run(find("drone"), [
      { transform: "translate(70%, -230%) rotate(-9deg)", opacity: 1 },
      { transform: "translate(6%, -26%) rotate(3deg)", opacity: 1, offset: 0.72 },
      { transform: "none", opacity: 1 },
    ], droneIn, grab, "cubic-bezier(0.25, 0.7, 0.4, 1)")
    run(find("load"), [
      { transform: "none" },
      { transform: "translateY(2.5%)", offset: 0.08 },
      { transform: "translate(-2%, -26%) rotate(-2deg)", offset: 0.42 },
      { transform: "translate(-34vw, -115vh) rotate(-9deg) scale(0.8)" },
    ], lift, away, "cubic-bezier(0.4, 0, 0.8, 0.7)")
    run(find("shadow"), [{ transform: "none", opacity: 1 }, { transform: "scale(0.45)", opacity: 0 }], lift + 0.05, lift + 0.6, "ease-in")
    run(find("words"), [{ transform: "translateY(14px)", opacity: 0 }, { transform: "none", opacity: 1 }], 0.2, 0.55, "ease-out")
    run(el, [{ opacity: 1 }, { opacity: 0 }], end - 0.25, end, "ease-in")

    const stopMachines = playPackAndLaunch(drops)
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      done.current()
    }
    const tuneTimer = setTimeout(tune, TUNE_AT * 1000)
    const endTimer = setTimeout(finish, end * 1000)
    const skip = () => {
      stopMachines()
      clearTimeout(tuneTimer)
      tune()
      finish()
    }
    // Runs before the dialog underneath, which would close on Escape.
    const onKey = (event: KeyboardEvent) => {
      if (!["Escape", "Enter", " "].includes(event.key)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      skip()
    }
    window.addEventListener("keydown", onKey, true)
    el.addEventListener("click", skip)
    return () => {
      window.removeEventListener("keydown", onKey, true)
      el.removeEventListener("click", skip)
      clearTimeout(tuneTimer)
      clearTimeout(endTimer)
      stopMachines()
      running.forEach((a) => a.cancel())
    }
  }, [orderId, drops])

  /* eslint-disable @next/next/no-img-element */
  return createPortal(
    <div ref={root} className={styles.launch} data-order-launch="true" aria-hidden="true">
      <div className={styles.stage}>
        <div className={styles.shadow} data-part="shadow" />
        <div className={styles.load} data-part="load">
          <div data-part="box" className={styles.load}>
            <div className={styles.frame}><img className={styles.lid} data-part="lid" src={PICTURES[0]} alt="" /></div>
            {shown.map((src, i) => <img key={i} data-part="drop" className={styles.drop} style={{ left: SLOTS[i] }} src={src} alt="" />)}
            <img className={styles.front} data-part="front" src={PICTURES[1]} alt="" />
          </div>
          <div className={styles.drone} data-part="drone"><img data-part="props" src={PICTURES[2]} alt="" /></div>
        </div>
      </div>
      <div className={styles.words} data-part="words"><strong>Order confirmed</strong><span>Tap to see the details</span></div>
    </div>,
    document.body,
  )
}
