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

const reach = [29, 16, 24, 32, 22, 31, 19, 27]
const rays = [
  ["#00c895", 4, 0.23],
  ["#009e7b", 2, 0.84],
  ["#aaffeb", 1.15, 1],
] as const

function paintBurst(c: CanvasRenderingContext2D, u: number) {
  const progress = 1 - (1 - u) ** 3
  const fade = 1 - u * u
  c.lineCap = "round"
  c.lineJoin = "round"
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, 18)
  glow.addColorStop(0, "#ffffff")
  glow.addColorStop(0.28, "#52ffd4cc")
  glow.addColorStop(1, "#00ffae00")
  c.fillStyle = glow
  c.globalAlpha = (1 - u) ** 3
  c.fillRect(-18, -18, 36, 36)
  c.beginPath()
  c.arc(0, 0, 3 + 15 * progress, 0, Math.PI * 2)
  c.lineWidth = 0.8
  c.strokeStyle = "#00d79e"
  c.stroke()
  reach.forEach((distance, i) => {
    c.save()
    c.rotate(i * Math.PI / 4 - 0.19 + 0.16 * Math.sin(i * 5))
    const end = distance * progress + 2
    const start = Math.max(1, end - (i % 3 === 1 ? 5 : 12) * fade)
    c.beginPath()
    c.moveTo(start, 0)
    c.lineTo(start + 0.43 * (end - start), -1.4)
    c.lineTo(start + 0.58 * (end - start), 0.85)
    c.lineTo(end, 0)
    for (const [color, width, alpha] of rays) {
      c.globalAlpha = alpha * fade
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke()
    }
    c.fillStyle = "#56ffd1"
    c.beginPath()
    c.arc(end + 2, 0, 1.25 * (1 - u), 0, Math.PI * 2)
    c.fill()
    c.restore()
  })
}

// Keep the discharge at the click point even if the pointer immediately moves away.
function makeBurst() {
  const layer = document.createElement("canvas")
  layer.width = layer.height = 160
  layer.setAttribute("aria-hidden", "true")
  layer.dataset.electricBurst = ""
  layer.style.cssText = "position:fixed;top:0;left:0;width:80px;height:80px;pointer-events:none;z-index:2147483647"
  const ctx = layer.getContext("2d")
  let frame = 0

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    layer.remove()
  }

  function click(event: MouseEvent) {
    if (!ctx || event.button !== 0 || !event.detail) return
    if ("pointerType" in event && event.pointerType !== "mouse") return
    const target = event.target
    if (!(target instanceof Element)) return
    const control = target.closest('button, [role="button"], a[href], [role="link"], .cursor-pointer, input[type="submit"], input[type="button"]')
    if (!control?.closest(".gorobo-store") || control.closest(':disabled, [aria-disabled="true"], .cursor-not-allowed')) return

    cancelAnimationFrame(frame)
    layer.style.transform = `translate3d(${event.clientX - 40}px,${event.clientY - 40}px,0)`
    if (!layer.isConnected) document.body.append(layer)
    const start = performance.now()
    const draw = () => {
      const u = (performance.now() - start) / 320
      if (u >= 1) return stop()
      ctx.setTransform(2, 0, 0, 2, 80, 80)
      ctx.clearRect(-40, -40, 80, 80)
      paintBurst(ctx, u)
      frame = requestAnimationFrame(draw)
    }
    draw()
  }
  return { click, stop }
}

export function ElectricPinTrail() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    const media = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)")
    const trail = makeTrail()
    const burst = makeBurst()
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
    const reset = () => {
      stop()
      burst.stop()
    }
    const configure = () => {
      reset()
      window.removeEventListener("pointermove", move)
      window.removeEventListener("click", burst.click, { capture: true })
      if (media.matches) {
        window.addEventListener("pointermove", move, { passive: true })
        window.addEventListener("click", burst.click, { capture: true, passive: true })
      }
    }
    configure()
    media.addEventListener("change", configure)
    document.documentElement.addEventListener("pointerleave", stop)
    document.addEventListener("visibilitychange", reset)
    window.addEventListener("blur", reset)
    return () => {
      reset()
      media.removeEventListener("change", configure)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("click", burst.click, { capture: true })
      document.documentElement.removeEventListener("pointerleave", stop)
      document.removeEventListener("visibilitychange", reset)
      window.removeEventListener("blur", reset)
    }
  }, [])

  return <canvas ref={ref} aria-hidden="true" data-electric-trail="" width={size * 2} height={size * 2}
    style={{ position: "fixed", top: 0, left: 0, width: size, height: size, pointerEvents: "none", visibility: "hidden", zIndex: 2147483646 }} />
}
