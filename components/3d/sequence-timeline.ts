import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { Playhead } from "@/lib/sequence-playhead"
import { PARTS, type PartName, type SequenceState } from "./sequence-state"

/** A scene that has not asked for the next frame for this long is not running. */
const ASLEEP = 400

/**
 * Tells the whole sequence. It plays by itself, and scrolling through the section
 * moves it along. The timeline only writes plain numbers into `state`; the 3D scene
 * reads them each frame, so React only re-renders when the caption changes.
 * One unit of timeline equals one step of the story.
 */
export function bindSequence(section: HTMLElement, state: SequenceState, head: Playhead, onStep: (index: number, progress: number) => void) {
  gsap.registerPlugin(ScrollTrigger)
  const { enter, join, arm, camera } = state
  const tl = gsap.timeline({ paused: true, defaults: { ease: "power2.inOut" } })

  // 1. Parts arrive.   2. They line up into an exploded view.
  PARTS.forEach((p, i) => tl.to(enter, { [p]: 0.5, duration: 0.75, ease: "power3.out" }, (i % 6) * 0.05))
  PARTS.forEach((p, i) => tl.to(enter, { [p]: 1, duration: 0.7 }, 1 + i * 0.016))
  tl.to(camera, { x: 3.4, y: 2.5, z: 7.4, lookY: 1.25, duration: 1 }, 0.95)

  // 3. The arm rolls in and takes hold of the sensor head.
  tl.to(arm, { arrive: 1, duration: 0.6, ease: "power2.out" }, 1.95)
  tl.to(arm, { reach: 1, duration: 0.5 }, 2.35)
  tl.to(arm, { grip: 0, duration: 0.14, ease: "none" }, 2.84)
  tl.to(camera, { x: 4.4, y: 2.8, z: 7.2, lookY: 1.45, duration: 0.95 }, 2.0)

  // 4. Everything closes up from the inside out; the sensor goes on last.
  const fit = (parts: PartName[], at: number, duration = 0.3) => parts.forEach((p, i) => tl.to(join, { [p]: 1, duration, ease: "power2.in" }, at + i * 0.03))
  fit(["motor_0", "motor_1", "motor_2", "motor_3"], 3.0)
  fit(["battery"], 3.1)
  fit(["wheel_0", "wheel_1", "wheel_2", "wheel_3"], 3.2)
  fit(["posts"], 3.26)
  fit(["deck_upper"], 3.36)
  fit(["driver", "board"], 3.5)
  fit(["servo"], 3.58, 0.24)
  tl.to(join, { sensor: 1, duration: 0.34 }, 3.66)
  tl.to(camera, { x: 4.2, y: 2.0, z: 5.9, lookY: 1.05, duration: 1 }, 3.0)

  // 5. The arm lets go and backs away. The rover drives.
  tl.to(arm, { grip: 1, duration: 0.1, ease: "none" }, 4.02)
  tl.to(arm, { reach: 0, duration: 0.4 }, 4.1)
  tl.to(arm, { arrive: 0, duration: 0.55, ease: "power2.in" }, 4.3)
  tl.to(camera, { x: 3.7, y: 1.5, z: 5.6, lookY: 0.75, duration: 0.8 }, 4.1)
  tl.to(state, { drive: 1, duration: 0.7 }, 4.3)

  const show = () => {
    tl.progress(head.at)
    onStep(head.step, head.at)
  }
  let played = -Infinity
  state.play = (dt) => {
    played = performance.now()
    head.tick(dt)
    show()
  }
  let scrolled = 0
  const trigger = ScrollTrigger.create({
    trigger: section,
    start: "top top",
    end: "bottom bottom",
    onUpdate: ({ progress }) => {
      head.scroll(progress - scrolled)
      scrolled = progress
      if (performance.now() - played < ASLEEP) return
      head.settle() // no scene to do it: the captions still follow
      show()
    },
  })

  // Sections above and below load lazily and the sidebar can collapse, which
  // moves this one. Re-measure when the page height or width changes.
  let timer: ReturnType<typeof setTimeout> | undefined
  const observer = new ResizeObserver(() => {
    clearTimeout(timer)
    timer = setTimeout(() => trigger.refresh(), 150)
  })
  observer.observe(document.body)

  return () => {
    state.play = undefined
    clearTimeout(timer)
    observer.disconnect()
    trigger.kill()
    tl.kill()
  }
}
