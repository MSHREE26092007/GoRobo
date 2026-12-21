"use client"

import { useEffect, useRef } from "react"

type Point = { x: number; y: number; t: number }
type Spark = Point & { vx: number; vy: number; bright: boolean }
const size = 256
const strokes = [
  ["#04b889", 8, 0.12],
  ["#00f6b1", 3.6, 0.45],
  ["#ceffed", 1.35, 1],
] as const

function makeTrail() {
  let samples: Point[] = []
  let flecks: Spark[] = []
  let last: Point | null = null
  let serial = 0
  let carry = 0

  function clear() {
    samples = []
    flecks = []
    last = null
    carry = 0
  }

  function move(x: number, y: number, t: number) {
    // Align the arc with the LED behind the pin's 2,2 hotspot.
    x += 17
    y += 18
    if (last && t - last.t > 95) clear()
    if (last) {
      const dx = x - last.x, dy = y - last.y
      const d = Math.hypot(dx, dy)
      if (d > 140) clear()
      else if (d < 1.6) return
      else {
        const nx = -dy / d, ny = dx / d
        // Sample by distance so high polling rates don't add extra sparks.
        for (let k = 5 - carry; k <= d; k += 5) {
          const u = k / d
          const seed = ++serial
          const jitter = Math.sin(seed * 12.19) * 1.35 + Math.cos(seed * 4.15) * 1.6
          const p = {
            x: last.x + u * dx + jitter * nx,
            y: last.y + u * dy + jitter * ny,
            t: last.t + u * (t - last.t),
          }
          samples.push(p)
          if (seed % 3 === 0) {
            const v = (seed % 2 ? 1 : -1) * (6 + 6 * Math.abs(Math.sin(seed * 12.63)))
            flecks.push({ ...p, vx: nx * v - ny * 3, vy: ny * v + nx * 3, bright: seed % 4 === 0 })
          }
        }
        carry = (carry + d) % 5
      }
    }
    last = { x, y, t }
  }

  function paint(c: CanvasRenderingContext2D, t: number) {
    samples = samples.filter(p => t - p.t < 174).slice(-16)
    flecks = flecks.filter(p => t - p.t < 215).slice(-7)
    if (!last || (!samples.length && !flecks.length)) return false
    c.save()
    c.lineCap = "round"
    c.lineJoin = "round"
    let a = last
    let length = 0
    for (let i = samples.length - 1; i >= 0; i--) {
      const b = samples[i]
      length += Math.hypot(a.x - b.x, a.y - b.y)
      const q = Math.max(0, 1 - length / 78) * (1 - (t - b.t) / 174)
      if (q <= 0) break
      c.beginPath()
      c.moveTo(a.x, a.y)
      c.lineTo(b.x, b.y)
      for (const [color, width, opacity] of strokes) {
        c.strokeStyle = color
        c.globalAlpha = opacity * Math.sqrt(q)
        c.lineWidth = width * (0.54 + 0.46 * q)
        c.stroke()
      }
      a = b
    }
    for (const p of flecks) {
      const u = (t - p.t) / 215
      const x = p.x + u * p.vx, y = p.y + u * p.vy + u * u * 3
      c.strokeStyle = p.bright ? "#fff2b4" : "#70ffdc"
      c.lineWidth = p.bright ? 1.55 : 1.2
      c.globalAlpha = (1 - u) ** 1.4
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + p.vx * 0.25, y + p.vy * 0.25)
      c.stroke()
    }
    c.restore()
    return true
  }
  return { move, paint, clear }
}

export function ElectricPinTrail() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    const media = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)")
    const trail = makeTrail()
    let frame = 0, left = 0, top = 0
    let previous: Element | null = null

    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
      previous = null
      trail.clear()
      canvas.style.visibility = "hidden"
    }
    const draw = () => {
      frame = 0
      ctx.setTransform(2, 0, 0, 2, 0, 0)
      ctx.clearRect(0, 0, size, size)
      ctx.translate(-left, -top)
      if (!trail.paint(ctx, performance.now())) {
        canvas.style.visibility = "hidden"
        return
      }
      canvas.style.transform = `translate3d(${left}px,${top}px,0)`
      canvas.style.visibility = "visible"
      frame = requestAnimationFrame(draw)
    }
    const move = (event: PointerEvent) => {
      const el = event.target
      if (event.pointerType !== "mouse" || event.buttons || !(el instanceof Element)) return stop()
      if (previous !== el) {
        if (!getComputedStyle(el).cursor.includes("/electric-pin")) return stop()
        previous = el
      }
      left = Math.round(event.clientX) - size / 2
      top = Math.round(event.clientY) - size / 2
      trail.move(event.clientX, event.clientY, performance.now())
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const configure = () => {
      stop()
      window.removeEventListener("pointermove", move)
      if (media.matches) window.addEventListener("pointermove", move, { passive: true })
    }
    configure()
    media.addEventListener("change", configure)
    document.documentElement.addEventListener("pointerleave", stop)
    document.addEventListener("visibilitychange", stop)
    window.addEventListener("blur", stop)
    return () => {
      stop()
      media.removeEventListener("change", configure)
      window.removeEventListener("pointermove", move)
      document.documentElement.removeEventListener("pointerleave", stop)
      document.removeEventListener("visibilitychange", stop)
      window.removeEventListener("blur", stop)
    }
  }, [])

  return <canvas ref={ref} aria-hidden="true" data-electric-trail="" width={size * 2} height={size * 2}
    style={{ position: "fixed", top: 0, left: 0, width: size, height: size, pointerEvents: "none", visibility: "hidden", zIndex: 2147483646 }} />
}
