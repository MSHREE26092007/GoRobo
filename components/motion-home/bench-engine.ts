import { boxAt, COLUMNS, cover, FAR, groundAt, NEAR, nearestTo, onBox, onPicture, waves, WAVE_SPEED, type BenchView } from "@/lib/distance-bench"

/** Where the box goes by itself: clear, slowing down, too close, and back. */
const STOPS = [32, 74, 17, 46, 92, 24]
const GLIDE = 1500 // ms from one stop to the next
const REACT = 1500 // ms for the signal to run through the wires
const REST = 700
const PINGS = 2 // at each stop
/** The sensor hears about 15 degrees to each side. */
const BEAM = (15 * Math.PI) / 180
const ACROSS = 10.5 // half the width of the box
const PIXELS = 2_400_000

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)

type Options = {
  view: BenchView
  /** Height of the sensor above the bench. */
  height: number
  sheet: string
  front: string | null
  limits: readonly number[]
  still: boolean
  start: number
  /** The box stands at this distance now. */
  onMove: (cm: number) => void
  onEcho: () => void
}

function load(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.decoding = "async"
    image.onload = () => image.decode().then(() => resolve(image), () => resolve(image))
    image.onerror = reject
    image.src = src
  })
}

/** Draws the box and the sound waves over the picture of the bench, and keeps time for the whole demonstration. */
export function createBench(canvas: HTMLCanvasElement, tag: HTMLElement, { view, height, sheet, front, limits, still, start, onMove, onEcho }: Options) {
  const g = canvas.getContext("2d")!
  let box: HTMLImageElement | null = null
  let before: HTMLImageElement | null = null
  let ratio = 1
  let place = { scale: 1, x: 0, y: 0 }
  let frame = { width: 0, height: 0 }

  let cm = start
  let glide: { from: number; to: number; clock: number } | null = null
  let stop = 0
  let pings = 0
  let flight = -1 // seconds since the ping left, or -1
  let pause = REST
  let touring = false
  let playing = false
  let active = false // the section is on screen
  let inView = false // the picture is
  let loading = false
  let gone = false
  let request = 0
  let last = 0
  /** From the foot of the box to where it is held. */
  let hold = { x: 0, y: 0 }

  /** The way across the beam that the camera sees at full length, so that the waves never look like flat lines. */
  const lean = (() => {
    const [, y, z] = view.camera[2]
    const long = Math.hypot(y, z)
    return [z / long, -y / long]
  })()

  const at = (x: number, y: number, z = 0) => {
    const p = onPicture(view, [x, y, z])
    return { x: p.x * place.scale + place.x, y: p.y * place.scale + place.y, w: p.w }
  }

  const line = (from: readonly [number, number], to: readonly [number, number]) => {
    const [a, b] = [at(...from), at(...to)]
    g.beginPath()
    g.moveTo(a.x, a.y)
    g.lineTo(b.x, b.y)
    g.stroke()
  }

  function drawWaves() {
    for (const w of waves(cm, flight)) {
      // An echo from a flat side spreads as if it came from behind the box, just as far away as the sensor.
      const middle = w.back ? cm * 2 : 0
      const radius = w.back ? cm * 2 - w.reach : w.reach
      const wide = w.back ? Math.min(BEAM, Math.atan(ACROSS / cm)) : BEAM
      const travelled = (w.back ? cm * 2 - w.reach : w.reach) / (cm * 2)
      const strength = (1 - travelled * 0.55) * (1 - w.ring * 0.22) * Math.min(1, w.reach / 4 + 0.25)
      const arc: { x: number; y: number; fade: number }[] = []
      let far = 0
      for (let i = 0; i <= 26; i++) {
        const t = (i / 26) * 2 - 1
        const [dx, side] = [radius * Math.cos(t * wide), radius * Math.sin(t * wide)]
        const z = height + side * lean[1]
        if (z < 0.4) continue
        const p = at(w.back ? middle - dx : dx, side * lean[0], z)
        arc.push({ x: p.x, y: p.y, fade: Math.cos((t * Math.PI) / 2) ** 0.7 * strength })
        far = p.w
      }
      if (arc.length < 3) continue
      const end = arc[arc.length - 1]
      g.beginPath()
      for (const p of arc) g.lineTo(p.x, p.y)
      const stroke = (colour: string, alpha: number, wide: number) => {
        const shade = g.createLinearGradient(arc[0].x, arc[0].y, end.x, end.y)
        arc.forEach((p, i) => { if (i % 4 === 0 || p === end) shade.addColorStop(i / (arc.length - 1), `rgba(${colour}, ${p.fade * alpha})`) })
        g.strokeStyle = shade
        g.lineWidth = wide
        g.stroke()
      }
      const thick = (view.size[0] * place.scale) / far
      stroke("58, 220, 145", 0.12, thick * 3.2)
      stroke("58, 220, 145", 0.26, thick * 1.5)
      stroke("190, 255, 222", 0.95, Math.max(1.1, thick * 0.36))
    }
  }

  function draw() {
    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    g.clearRect(0, 0, frame.width, frame.height)
    g.lineCap = "round"
    for (const limit of limits) {
      const near = cm < limit && !limits.some((l) => l < limit && cm < l)
      g.strokeStyle = near ? "rgba(58, 220, 145, 0.85)" : "rgba(190, 205, 225, 0.3)"
      g.lineWidth = near ? 2 : 1.25
      g.setLineDash([5, 6])
      line([limit, -12.4], [limit, 13])
      g.setLineDash([])
    }
    if (!box) return
    if (flight >= 0) drawWaves()
    const b = boxAt(view, cm)
    const [w, h] = view.cell
    const k = place.scale
    g.drawImage(box, (b.index % COLUMNS) * w, Math.floor(b.index / COLUMNS) * h, w, h, b.x * k + place.x, b.y * k + place.y, w * b.scale * k, h * b.scale * k)
    if (before) g.drawImage(before, place.x, place.y, view.size[0] * k, view.size[1] * k)
    const spot = at(cm, -17.4)
    const half = tag.offsetWidth / 2
    const x = Math.min(frame.width - half - 8, Math.max(half + 8, spot.x))
    tag.style.transform = `translate(${x.toFixed(1)}px, ${spot.y.toFixed(1)}px) translateX(-50%)`
    tag.style.visibility = "visible"
  }

  function tick(now: number) {
    request = 0
    const step = Math.min(now - last, 100)
    last = now
    const moving = glide !== null || flight >= 0
    if (glide) {
      glide.clock += step
      const t = Math.min(1, glide.clock / GLIDE)
      cm = glide.from + (glide.to - glide.from) * ease(t)
      onMove(cm)
      if (t === 1) { glide = null; pause = 250 }
    } else if (flight >= 0) {
      flight += step / 1000
      if (flight * WAVE_SPEED >= cm * 2) {
        flight = -1
        pause = REACT + REST
        pings++
        onEcho()
      }
    } else if (playing) {
      pause -= step
      if (pause <= 0) {
        if (touring && pings >= PINGS) {
          pings = 0
          stop = (stop + 1) % STOPS.length
          glide = { from: cm, to: STOPS[stop], clock: 0 }
        } else flight = 0
      }
    }
    // Between two pings the picture stays as it is.
    if (inView && (moving || flight >= 0)) draw()
    if (glide || flight >= 0 || playing) wake()
  }

  const wake = () => {
    if (gone || request || still || !active) return
    if (performance.now() - last > 200) last = performance.now()
    request = requestAnimationFrame(tick)
  }

  function size() {
    const { width, height: tall } = canvas.getBoundingClientRect()
    if (!width || !tall) return
    frame = { width, height: tall }
    ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIXELS / (width * tall)))
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(tall * ratio)
    place = cover(view.size, width, tall)
    draw()
  }
  const sizes = new ResizeObserver(size)
  sizes.observe(canvas)

  const near = new IntersectionObserver((entries) => {
    if (loading || !entries.some((e) => e.isIntersecting)) return
    loading = true
    near.disconnect()
    void Promise.all([load(sheet), front ? load(front) : null]).then(([a, b]) => {
      if (gone) return
      box = a
      before = b
      draw()
      wake()
    }, () => {}) // Without the box the rule and the reading still work.
  }, { rootMargin: "700px 0px" })
  near.observe(canvas)
  const seen = new IntersectionObserver((entries) => {
    inView = entries[entries.length - 1].isIntersecting
    if (inView) draw()
    wake()
  })
  seen.observe(canvas)

  /** A point of the window as a point of the picture. */
  const inside = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect()
    return { x: (x - r.left - place.x) / place.scale, y: (y - r.top - place.y) / place.scale }
  }

  return {
    set(next: { active: boolean; playing: boolean; touring: boolean }) {
      active = next.active
      playing = next.playing
      touring = next.touring
      if (!playing) { glide = null; flight = -1; if (inView) draw() }
      wake()
    },
    /** Puts the box at a distance and sends a ping when it has come to rest. */
    move(to: number) {
      glide = null
      flight = -1
      pings = 0
      pause = 260
      cm = Math.min(FAR, Math.max(NEAR, to))
      draw()
      wake()
    },
    ping() {
      glide = null
      flight = 0
      wake()
    },
    /**
     * Takes hold of the box at a point of the window and tells the distance it then stands at.
     * `leap` brings it to a point beside it first; a finger only ever moves it along.
     */
    grab(x: number, y: number, leap: boolean) {
      const p = inside(x, y)
      let to = cm
      if (leap && !onBox(view, cm, p.x, p.y)) {
        const spot = groundAt(view, p.x, p.y)
        if (spot) to = Math.round(Math.min(FAR, Math.max(NEAR, spot.x)))
      }
      const foot = onPicture(view, [to, 0, 0])
      hold = { x: p.x - foot.x, y: p.y - foot.y }
      return Math.round(to)
    },
    /** The distance for the box while it is held. */
    drag(x: number, y: number) {
      const p = inside(x, y)
      return nearestTo(view, p.x - hold.x, p.y - hold.y)
    },
    stop() {
      gone = true
      cancelAnimationFrame(request)
      sizes.disconnect()
      near.disconnect()
      seen.disconnect()
    },
  }
}
