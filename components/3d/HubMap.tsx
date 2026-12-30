"use client"

import { useEffect, useRef, useState } from "react"
import {
  AREAS, eye, flight, frame, MAP, project, SHARP, sharpness, sidestep, TILE, TILE_BLEED, tilesInView, tileUrl, TILT,
  type Camera, type MapHub, type Tile, type View,
} from "@/lib/delivery-map"
import styles from "./experience.module.css"

/** Milliseconds for one flight, and to look around before the next one. */
const FLY = 2600
const STAY = 3600
const FADE = 400
/** Most pixels to draw per frame, so that large screens stay smooth. */
const PIXELS = 5_000_000
/** The spot of the tilted drawing that lies in the middle of the view: `transform-origin` in the CSS. */
const MIDDLE = 0.614

const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10)
const between = (t: number) => Math.min(1, Math.max(0, t))

type Props = {
  hubs: readonly MapHub[]
  /** The hub to show, or -1 for all of them. */
  stop: number
  /** Keep going from hub to hub. */
  touring: boolean
  /** The visitor paused the tour: stay right here, also in the middle of a flight. */
  held: boolean
  /** No flights: go straight to the hub. */
  still: boolean
  onNext: () => void
  onPick: (index: number) => void
}

/** A real map of Chennai, leaning back, with the hubs standing on it. */
export function HubMap({ hubs, stop, touring, held, still, onNext, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pins = useRef<(HTMLButtonElement | null)[]>([])
  const map = useRef<ReturnType<typeof createMap>>(undefined)
  const next = useRef(onNext)
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")

  useEffect(() => { next.current = onNext }, [onNext])

  useEffect(() => {
    if (!box.current || !canvas.current) return
    const made = createMap({ box: box.current, canvas: canvas.current, pins: pins.current, hubs, onNext: () => next.current(), onState: setState })
    map.current = made
    return () => made.destroy()
  }, [hubs])

  useEffect(() => { map.current?.show({ stop, touring, held, still }) }, [hubs, stop, touring, held, still])

  return (
    <div ref={box} className={styles.hubMap} data-state={state}>
      <canvas ref={canvas} role="img" aria-label={`Map of Chennai with ${hubs.map((h) => h.name).join(", ")} marked`} />
      <div className={styles.hubPins} aria-hidden="true">
        {hubs.map((hub, i) => (
          // The same hubs are ordinary buttons in the list beside the map, for the keyboard and screen readers.
          <button key={hub.id} ref={(el) => { pins.current[i] = el }} type="button" tabIndex={-1} data-active={i === stop || undefined} onClick={() => onPick(i)}>
            <span>{hub.name}</span>
          </button>
        ))}
      </div>
      {state === "failed" && <p className={styles.mapFailed}>The map did not load. The hubs are in the list.</p>}
    </div>
  )
}

type Picture = { image: HTMLImageElement; since: number }

function createMap({ box, canvas, pins, hubs, onNext, onState }: {
  box: HTMLElement
  canvas: HTMLCanvasElement
  pins: (HTMLElement | null)[]
  hubs: readonly MapHub[]
  onNext: () => void
  onState: (state: "loading" | "ready" | "failed") => void
}) {
  const g = canvas.getContext("2d", { alpha: false })
  let view: View = { width: 0, height: 0 }
  let ratio = 1
  let wanted = { stop: -1, touring: false, held: false, still: true }
  let camera: Camera | undefined
  let target: Camera | undefined
  let fly: (t: number) => Camera = () => camera!
  /** Milliseconds since this flight began. Stands still while the map is off screen. */
  let clock = FLY
  let last = 0
  let request = 0
  let onScreen = false
  let loading = false
  let passedOn = false
  let prepared = false
  let overview: HTMLImageElement | undefined
  let font = ""
  const tiles = new Map<string, Picture>()
  let failed: string[] = []
  let labels = hubs.map(() => ({ half: 0, bottom: 0, top: 0 }))
  const names = AREAS.map((a) => ({ ...a, width: 0, seen: 0 }))
  /** From 0 to 1, how far each hub is lit up as the chosen one. */
  const lit = hubs.map(() => 0)

  const load = (url: string) => {
    const image = new Image()
    image.src = url
    return image.decode().then(() => image)
  }
  /** Off screen the map stands still. `once` draws it all the same, so that it is never empty when it comes into view. */
  const wake = (once = false) => { if (!request && camera && (onScreen || once)) request = requestAnimationFrame(tick) }
  const goal = (stop: number) => frame(stop < 0 ? hubs : [hubs[stop]], view)
  const fetchTiles = (at: Camera) => {
    if (!loading || at.units > SHARP) return
    for (const t of tilesInView({ ...at, units: SHARP }, view)) {
      const url = tileUrl(t)
      if (tiles.has(url)) continue
      const picture = { image: new Image(), since: 0 }
      tiles.set(url, picture)
      // One that fails is asked for again at the next stop, see show(). Until then the picture of the city is there.
      load(url).then((image) => { picture.image = image; picture.since = performance.now(); wake() }, () => failed.push(url))
    }
  }

  function tick(now: number) {
    request = 0
    const step = Math.min(now - last, 250)
    last = now
    const { touring, held, still, stop } = wanted
    const flying = clock < FLY && !held
    if (flying) {
      clock += step
      camera = fly(ease(between(clock / FLY)))
    } else if (touring && target) {
      clock += step
      const t = between((clock - FLY) / STAY)
      camera = { ...target, units: target.units * (1 - 0.06 * ease(t)) }
      if (!prepared) { prepared = true; fetchTiles(goal(stop + 1 < hubs.length ? stop + 1 : -1)) }
      if (t === 1 && !passedOn) { passedOn = true; onNext() }
    }
    const fading = paint(now, still)
    if (flying || touring || fading) wake()
  }

  /** One step from `now` to `want`. */
  const towards = (now: number, want: number, still: boolean) => (still || Math.abs(want - now) < 0.07 ? want : now + Math.sign(want - now) * 0.06)

  /** Draws one picture. Tells whether something is still fading in or out. */
  function paint(now: number, still: boolean) {
    if (!g || !camera || !overview) return false
    const at = camera
    const k = ratio / at.units
    const [ox, oy] = [canvas.width / 2 - at.x * k, canvas.height * MIDDLE - at.y * k]
    let fading = false
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalAlpha = 1
    g.fillStyle = "#07101f"
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.drawImage(overview, ox, oy, MAP.width * k, MAP.height * k)

    const close = sharpness(at.units)
    if (close > 0) {
      const size = TILE * (1 + 2 * TILE_BLEED) * k
      for (let row = 0; row < MAP.detail.rows; row++) {
        for (let column = 0; column < MAP.detail.columns; column++) {
          const picture = tiles.get(tileUrl({ column, row } satisfies Tile))
          if (!picture?.since) continue
          const x = ox + (MAP.detail.x + (column - TILE_BLEED) * TILE) * k
          const y = oy + (MAP.detail.y + (row - TILE_BLEED) * TILE) * k
          if (x > canvas.width || y > canvas.height || x + size < 0 || y + size < 0) continue
          const shown = still ? 1 : between((now - picture.since) / FADE)
          if (shown < 1) fading = true
          g.globalAlpha = close * shown
          g.drawImage(picture.image, x, y, size, size)
        }
      }
    }

    // A light pool and a ring on the ground under every hub. They lean back with the map.
    for (const [i, hub] of hubs.entries()) {
      const [x, y] = [ox + hub.x * k, oy + hub.y * k]
      const chosen = i === wanted.stop ? 1 : 0
      if (lit[i] !== chosen) { lit[i] = towards(lit[i], chosen, still); fading = true }
      const size = ease(lit[i])
      const reach = (62 + 58 * size) * ratio
      const glow = g.createRadialGradient(x, y, 0, x, y, reach)
      glow.addColorStop(0, `rgba(58, 220, 145, ${0.34 + 0.08 * size})`)
      glow.addColorStop(1, "rgba(58, 220, 145, 0)")
      g.globalAlpha = 1
      g.fillStyle = glow
      g.fillRect(x - reach, y - reach, reach * 2, reach * 2)
      g.strokeStyle = "rgba(120, 240, 180, 0.9)"
      g.lineWidth = 1.6 * ratio
      g.beginPath()
      g.arc(x, y, (9 + 11 * size) * ratio, 0, Math.PI * 2)
      g.stroke()
    }

    // Area names, as many as fit without touching each other or a hub.
    const taken: number[][] = hubs.map((h) => { const [x, y] = [h.x / at.units, h.y / at.units]; return [x - 62, y - 92, x + 62, y + 16] })
    g.font = font
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillStyle = "#b4c4da"
    for (const name of names) {
      const [x, y] = [name.x / at.units, name.y / at.units]
      const [w, h] = [name.width / 2 + 10, 16]
      const free = taken.every((t) => x + w < t[0] || x - w > t[2] || y + h < t[1] || y - h > t[3])
      if (free) taken.push([x - w, y - h, x + w, y + h])
      const want = free ? 1 : 0
      if (name.seen !== want) { name.seen = towards(name.seen, want, still); fading = true }
      if (!name.seen) continue
      g.globalAlpha = 0.85 * name.seen
      // Made taller, so that the lean leaves the letters their normal shape.
      g.setTransform(1, 0, 0, 1 / Math.cos(TILT), ox + name.x * k, oy + name.y * k)
      g.fillText(name.name, 0, 0)
    }

    const spots = hubs.map((hub) => project(hub, at, view))
    for (const [i, p] of spots.entries()) {
      const pin = pins[i]
      if (!pin) continue
      const outside = Math.abs(p.x) > view.width * 0.6 || p.y < view.height * -0.5 || p.y > view.height * 0.75
      pin.style.visibility = outside ? "hidden" : "visible"
      if (outside) continue
      pin.style.transform = `translate(-50%, -100%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
      pin.style.setProperty("--aside", `${sidestep(p, spots.filter((s) => s !== p), labels[i]).toFixed(1)}px`)
      pin.style.zIndex = String(i === wanted.stop ? 9999 : Math.round(p.y + view.height))
    }
    return fading
  }

  const resize = () => {
    const [width, height] = [box.clientWidth, box.clientHeight]
    if (!width || !height || (width === view.width && height === view.height)) return
    view = { width, height }
    box.style.perspective = `${eye(view)}px`
    const [w, h] = [canvas.offsetWidth, canvas.offsetHeight]
    ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIXELS / (w * h)))
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
    if (g) {
      font = `600 ${12.5 * ratio}px ${getComputedStyle(box).fontFamily}`
      g.font = font
      for (const name of names) name.width = g.measureText(name.name).width / ratio
    }
    labels = pins.map((pin) => {
      const name = pin?.firstElementChild as HTMLElement | null | undefined
      return pin && name ? { half: name.offsetWidth / 2, bottom: pin.offsetHeight - name.offsetHeight, top: pin.offsetHeight } : { half: 0, bottom: 0, top: 0 }
    })
    // A turned phone or a resized window goes straight to the new picture.
    camera = target = goal(wanted.stop)
    clock = Math.max(clock, FLY)
    fetchTiles(target)
    wake(true)
  }

  const size = new ResizeObserver(resize)
  size.observe(box)
  const near = new IntersectionObserver((entries) => {
    if (loading || !entries.some((e) => e.isIntersecting)) return
    near.disconnect()
    loading = true
    if (!g) return onState("failed")
    load(MAP.overview).then((image) => {
      overview = image
      onState("ready")
      if (target) fetchTiles(target)
      wake(true)
    }, () => onState("failed"))
  }, { rootMargin: "700px 0px" })
  near.observe(box)
  const seen = new IntersectionObserver((entries) => { onScreen = entries[entries.length - 1].isIntersecting; last = performance.now(); wake() })
  seen.observe(box)

  return {
    show(to: typeof wanted) {
      const moved = to.stop !== wanted.stop
      wanted = to
      if (moved && camera) {
        target = goal(to.stop)
        fly = flight(camera, target, view)
        clock = 0
        passedOn = prepared = false
        for (const url of failed) tiles.delete(url)
        failed = []
        fetchTiles(target)
      }
      if (to.still && target) { camera = target; clock = FLY }
      last = performance.now()
      wake()
    },
    destroy() {
      cancelAnimationFrame(request)
      size.disconnect()
      near.disconnect()
      seen.disconnect()
    },
  }
}
