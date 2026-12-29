"use client"

import React, { useEffect, useRef } from "react"

import { motionStep } from "@/lib/scene-pacing"

interface Point {
  x: number
  y: number
}

interface Trace {
  points: Point[]
  length: number
}

interface Packet {
  traceIndex: number
  progress: number // 0 to 1
  speed: number
  color: string
}

export function PcbBackground({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const isVisibleRef = useRef(true)
  const animFrameIdRef = useRef<number | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const ctx = canvas.getContext("2d", { alpha: true })
    if (!ctx) return

    // Check prefers-reduced-motion
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches

    let width = 0
    let height = 0
    let dpr = 1
    let traces: Trace[] = []
    let packets: Packet[] = []

    function computeDistance(p1: Point, p2: Point): number {
      return Math.hypot(p2.x - p1.x, p2.y - p1.y)
    }

    function generateTraces(w: number, h: number) {
      traces = []
      packets = []
      const traceCount = Math.min(14, Math.max(8, Math.floor(w / 110)))

      // Create structured Manhattan + 45-degree PCB traces
      for (let i = 0; i < traceCount; i++) {
        const fromLeft = i % 2 === 0
        const startY = (h * 0.08) + ((h * 0.84) / traceCount) * i + (Math.random() * 20 - 10)
        const startX = fromLeft ? -10 : w + 10
        const dir = fromLeft ? 1 : -1

        const points: Point[] = [{ x: startX, y: startY }]
        let curX = startX
        let curY = startY

        // Segment 1: Horizontal into canvas
        const seg1Len = 40 + Math.random() * (w * 0.22)
        curX += dir * seg1Len
        points.push({ x: curX, y: curY })

        // Segment 2: 45-degree angle trace
        const angleDist = 30 + Math.random() * 60
        const angleYDir = i % 4 < 2 ? 1 : -1
        curX += dir * angleDist
        curY += angleYDir * angleDist
        points.push({ x: curX, y: curY })

        // Segment 3: Manhattan horizontal toward center
        const centerOffset = 50 + Math.random() * (w * 0.18)
        curX += dir * centerOffset
        points.push({ x: curX, y: curY })

        // Segment 4: Optional 90-deg dogleg
        if (Math.random() > 0.4) {
          const vertDist = (Math.random() > 0.5 ? 1 : -1) * (20 + Math.random() * 40)
          curY += vertDist
          points.push({ x: curX, y: curY })
        }

        // Calculate total trace length
        let totalLen = 0
        for (let p = 0; p < points.length - 1; p++) {
          totalLen += computeDistance(points[p], points[p + 1])
        }

        traces.push({ points, length: totalLen })

        // Add 1-2 packets per trace
        packets.push({
          traceIndex: i,
          progress: Math.random(),
          speed: (0.0008 + Math.random() * 0.0014) * (prefersReducedMotion ? 0 : 1),
          color: "rgba(16, 185, 129, 0.75)",
        })

        if (Math.random() > 0.5) {
          packets.push({
            traceIndex: i,
            progress: (Math.random() + 0.5) % 1,
            speed: (0.0006 + Math.random() * 0.0012) * (prefersReducedMotion ? 0 : 1),
            color: "rgba(52, 211, 153, 0.7)",
          })
        }
      }
    }

    function resize() {
      if (!canvas || !container) return
      const rect = container.getBoundingClientRect()
      width = Math.max(300, Math.floor(rect.width))
      height = Math.max(120, Math.floor(rect.height))
      dpr = Math.min(width < 768 ? 1 : 1.5, window.devicePixelRatio || 1)

      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`

      if (ctx) {
        ctx.resetTransform()
        ctx.scale(dpr, dpr)
      }

      generateTraces(width, height)
    }

    resize()

    const resizeObserver = new ResizeObserver(() => {
      resize()
    })
    resizeObserver.observe(container)

    // IntersectionObserver to pause loop when scrolled away
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const [entry] = entries
        isVisibleRef.current = entry.isIntersecting
        if (entry.isIntersecting && !animFrameIdRef.current) {
          lastTime = performance.now()
          loop(lastTime)
        }
      },
      { threshold: 0.05 }
    )
    intersectionObserver.observe(container)

    function getPointAtProgress(trace: Trace, progress: number): Point {
      const targetDist = progress * trace.length
      let accumulated = 0

      for (let i = 0; i < trace.points.length - 1; i++) {
        const p1 = trace.points[i]
        const p2 = trace.points[i + 1]
        const segDist = computeDistance(p1, p2)

        if (accumulated + segDist >= targetDist || i === trace.points.length - 2) {
          const t = segDist > 0 ? (targetDist - accumulated) / segDist : 0
          return {
            x: p1.x + (p2.x - p1.x) * t,
            y: p1.y + (p2.y - p1.y) * t,
          }
        }
        accumulated += segDist
      }

      return trace.points[trace.points.length - 1]
    }

    let lastTime = performance.now()

    function loop(now: number) {
      if (!isVisibleRef.current) {
        animFrameIdRef.current = null
        return
      }

      const isMobile = width < 768
      if (isMobile && now - lastTime < 34) {
        animFrameIdRef.current = requestAnimationFrame(loop)
        return
      }

      const dt = motionStep((now - lastTime) / 1000)
      lastTime = now

      if (ctx) {
        ctx.clearRect(0, 0, width, height)

        // 1. Draw static copper PCB traces in emerald-500 (#10b981) at 8% opacity
        ctx.lineWidth = 1.2
        ctx.strokeStyle = "rgba(16, 185, 129, 0.09)"
        ctx.lineCap = "round"
        ctx.lineJoin = "round"

        for (let i = 0; i < traces.length; i++) {
          const t = traces[i]
          if (t.points.length < 2) continue

          ctx.beginPath()
          ctx.moveTo(t.points[0].x, t.points[0].y)
          for (let p = 1; p < t.points.length; p++) {
            ctx.lineTo(t.points[p].x, t.points[p].y)
          }
          ctx.stroke()

          // Draw solder-pad node rings at corners and terminal endpoints
          for (let p = 1; p < t.points.length; p++) {
            const pt = t.points[p]
            const isEndpoint = p === t.points.length - 1

            ctx.beginPath()
            ctx.arc(pt.x, pt.y, isEndpoint ? 3.5 : 2.2, 0, Math.PI * 2)
            ctx.strokeStyle = isEndpoint ? "rgba(16, 185, 129, 0.18)" : "rgba(16, 185, 129, 0.12)"
            ctx.stroke()

            if (isEndpoint) {
              ctx.beginPath()
              ctx.arc(pt.x, pt.y, 1.2, 0, Math.PI * 2)
              ctx.fillStyle = "rgba(16, 185, 129, 0.22)"
              ctx.fill()
            }
          }
        }

        // 2. Animate glowing data packets traveling along traces
        if (!prefersReducedMotion) {
          for (let i = 0; i < packets.length; i++) {
            const pkt = packets[i]
            const trace = traces[pkt.traceIndex]
            if (!trace) continue

            pkt.progress += pkt.speed * dt * 60
            if (pkt.progress > 1) {
              pkt.progress = 0
            }

            const pt = getPointAtProgress(trace, pkt.progress)

            // Packet halo glow (skip per-frame radial gradient allocation on mobile)
            ctx.beginPath()
            ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2)
            if (isMobile) {
              ctx.fillStyle = "rgba(16, 185, 129, 0.28)"
            } else {
              const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, 7)
              grad.addColorStop(0, "rgba(52, 211, 153, 0.85)")
              grad.addColorStop(0.4, "rgba(16, 185, 129, 0.4)")
              grad.addColorStop(1, "rgba(16, 185, 129, 0)")
              ctx.fillStyle = grad
            }
            ctx.fill()

            // Packet solid core
            ctx.beginPath()
            ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2)
            ctx.fillStyle = "#ffffff"
            ctx.fill()
          }
        }
      }

      animFrameIdRef.current = requestAnimationFrame(loop)
    }

    lastTime = performance.now()
    animFrameIdRef.current = requestAnimationFrame(loop)

    return () => {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current)
      }
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
    }
  }, [])

  return (
    <div
      ref={containerRef}
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block size-full" />
    </div>
  )
}

