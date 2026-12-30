"use client"

import React, { useEffect, useRef } from "react"
import { motionStep, step } from "@/lib/scene-pacing"
import { useHoveredProduct } from "./HoveredProductContext"

type ComponentType = "smd-cap" | "ic-chip" | "mosfet" | "inductor" | "pwm-wave" | "solder-pad"

interface MicroComponent {
  id: number
  type: ComponentType
  x: number
  y: number
  vx: number
  vy: number
  depth: number // 0 (far) to 2 (near)
  size: number
  rotation: number
  vRot: number
  targetX?: number
  targetY?: number
  isAssembled: boolean
  orbitAngle: number
  orbitRadius: number
  orbitSpeed: number
}

export function HardwareAssemblyCanvas({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const { hoveredProductRef } = useHoveredProduct()

  const mousePosRef = useRef({ x: 0, y: 0 })
  const isVisibleRef = useRef(true)

  useEffect(() => {
    // Respect user's motion preferences
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      window.innerWidth < 768
    ) {
      return
    }

    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const ctx = canvas.getContext("2d", { alpha: true })
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(1.5, window.devicePixelRatio || 1)
    let animId: number | null = null

    // Determine particle count (optimized for high FPS)
    const isMobile = window.innerWidth < 768
    const totalCount = isMobile ? 12 : 22

    // Helper to resolve CSS theme accent color
    let cachedThemeRgb = [16, 185, 129]

    function updateThemeColor() {
      if (typeof window === "undefined") return
      const tempEl = document.createElement("div")
      tempEl.style.color = "var(--theme-accent, var(--primary, #10b981))"
      tempEl.style.display = "none"
      document.body.appendChild(tempEl)
      const computed = window.getComputedStyle(tempEl).color
      document.body.removeChild(tempEl)

      if (computed && computed.startsWith("rgb")) {
        const match = computed.match(/\d+(\.\d+)?/g)
        if (match && match.length >= 3) {
          cachedThemeRgb = [Number(match[0]), Number(match[1]), Number(match[2])]
        }
      }
    }

    updateThemeColor()

    const themeObserver = new MutationObserver(() => {
      updateThemeColor()
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-color-palette", "class", "style"],
    })

    // Generate micro-components
    const componentTypes: ComponentType[] = [
      "smd-cap",
      "ic-chip",
      "mosfet",
      "inductor",
      "pwm-wave",
      "solder-pad",
    ]

    const components: MicroComponent[] = []

    for (let i = 0; i < totalCount; i++) {
      const depth = i % 3 // 0 = far, 1 = mid, 2 = near
      const baseSize = depth === 2 ? 20 : depth === 1 ? 14 : 9

      components.push({
        id: i,
        type: componentTypes[i % componentTypes.length],
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * (0.35 + depth * 0.15),
        vy: (Math.random() - 0.5) * (0.35 + depth * 0.15),
        depth,
        size: baseSize,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.015,
        isAssembled: false,
        orbitAngle: (i / totalCount) * Math.PI * 2,
        orbitRadius: 70 + (i % 4) * 14,
        orbitSpeed: 0.012 + (i % 2 === 0 ? 0.006 : -0.006),
      })
    }

    function resize() {
      if (!canvas) return
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(1.5, window.devicePixelRatio || 1)

      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`

      if (ctx) {
        ctx.resetTransform()
        ctx.scale(dpr, dpr)
      }
    }

    resize()
    window.addEventListener("resize", resize, { passive: true })

    const handleMouseMove = (e: MouseEvent) => {
      mousePosRef.current = {
        x: (e.clientX - width / 2) / (width / 2),
        y: (e.clientY - height / 2) / (height / 2),
      }
    }
    window.addEventListener("mousemove", handleMouseMove, { passive: true })

    // Drawing helper routines for stylized electronic micro-components
    function drawMicroComponent(ctx: CanvasRenderingContext2D, c: MicroComponent, alpha: number) {
      ctx.save()
      ctx.translate(c.x, c.y)
      ctx.rotate(c.rotation)

      const [r, g, b] = cachedThemeRgb
      const strokeColor = `rgba(${r}, ${g}, ${b}, ${alpha})`
      const fillColor = `rgba(${r}, ${g}, ${b}, ${alpha * 0.35})`
      const coreColor = `rgba(255, 255, 255, ${alpha * 0.85})`

      ctx.lineWidth = 1.2
      ctx.strokeStyle = strokeColor
      ctx.fillStyle = fillColor

      switch (c.type) {
        case "smd-cap": {
          const w = c.size * 1.3
          const h = c.size * 0.75
          ctx.strokeRect(-w / 2, -h / 2, w, h)
          ctx.fillRect(-w / 2, -h / 2, w, h)
          ctx.fillStyle = strokeColor
          ctx.fillRect(-w / 2, -h / 2, w * 0.24, h)
          ctx.fillRect(w / 2 - w * 0.24, -h / 2, w * 0.24, h)
          break
        }
        case "ic-chip": {
          const bw = c.size * 1.1
          const bh = c.size * 1.2
          ctx.strokeRect(-bw / 2, -bh / 2, bw, bh)
          ctx.fillRect(-bw / 2, -bh / 2, bw, bh)

          ctx.beginPath()
          ctx.arc(-bw / 2 + 3, -bh / 2 + 3, 1.4, 0, Math.PI * 2)
          ctx.fillStyle = coreColor
          ctx.fill()

          ctx.strokeStyle = strokeColor
          for (let p = 0; p < 4; p++) {
            const py = -bh / 2 + (bh / 5) * (p + 1)
            ctx.beginPath()
            ctx.moveTo(-bw / 2, py)
            ctx.lineTo(-bw / 2 - 3.5, py)
            ctx.moveTo(bw / 2, py)
            ctx.lineTo(bw / 2 + 3.5, py)
            ctx.stroke()
          }
          break
        }
        case "mosfet": {
          const mw = c.size * 1.0
          const mh = c.size * 0.9
          ctx.strokeRect(-mw / 2, -mh / 2, mw, mh)
          ctx.fillRect(-mw / 2, -mh / 2, mw, mh)
          ctx.fillStyle = strokeColor
          ctx.fillRect(-mw * 0.35, -mh / 2 - 2.5, mw * 0.7, 2.5)
          for (let l = -1; l <= 1; l++) {
            ctx.beginPath()
            ctx.moveTo(l * (mw * 0.3), mh / 2)
            ctx.lineTo(l * (mw * 0.3), mh / 2 + 3.5)
            ctx.stroke()
          }
          break
        }
        case "inductor": {
          const ir = c.size * 0.6
          ctx.beginPath()
          ctx.arc(0, 0, ir, 0, Math.PI * 2)
          ctx.stroke()
          for (let a = 0; a < 6; a++) {
            const ang = (a / 6) * Math.PI * 2
            ctx.beginPath()
            ctx.moveTo(Math.cos(ang) * (ir - 2.5), Math.sin(ang) * (ir - 2.5))
            ctx.lineTo(Math.cos(ang) * (ir + 2.5), Math.sin(ang) * (ir + 2.5))
            ctx.stroke()
          }
          break
        }
        case "pwm-wave": {
          const ww = c.size * 1.4
          const wh = c.size * 0.6
          ctx.beginPath()
          ctx.moveTo(-ww / 2, wh / 2)
          ctx.lineTo(-ww * 0.25, wh / 2)
          ctx.lineTo(-ww * 0.25, -wh / 2)
          ctx.lineTo(0, -wh / 2)
          ctx.lineTo(0, wh / 2)
          ctx.lineTo(ww * 0.25, wh / 2)
          ctx.lineTo(ww * 0.25, -wh / 2)
          ctx.lineTo(ww / 2, -wh / 2)
          ctx.stroke()
          break
        }
        case "solder-pad": {
          ctx.beginPath()
          ctx.arc(0, 0, c.size * 0.5, 0, Math.PI * 2)
          ctx.stroke()
          ctx.beginPath()
          ctx.arc(0, 0, c.size * 0.2, 0, Math.PI * 2)
          ctx.fillStyle = strokeColor
          ctx.fill()
          break
        }
      }

      ctx.restore()
    }

    let blueprintAngle = 0
    let pulseWaveRadius = 0
    let isPulseActive = false
    let lastTargetId: string | null = null

    function startLoop() {
      if (animId !== null) return

      let previous = performance.now()
      function loop(now: number) {
        if (!isVisibleRef.current || !ctx) {
          animId = null
          return
        }

        // Existing velocities are per 60 Hz frame. Keep hover response independent of drift.
        const delta = (now - previous) / 1000
        previous = now
        const frames = motionStep(delta) * 60
        const follow = 1 - Math.pow(0.88, step(delta) * 60)
        ctx.clearRect(0, 0, width, height)

        const target = hoveredProductRef.current
        const [r, g, b] = cachedThemeRgb

        const maxAssembled = isMobile ? 6 : 10

        if (target) {
          const tX = target.rect.centerX
          const tY = target.rect.centerY

          blueprintAngle += 0.015 * frames

          // Draw geometric PCB blueprint ring directly behind hovered card
          ctx.save()
          ctx.translate(tX, tY)
          ctx.rotate(blueprintAngle)

          const ringR = Math.max(80, Math.min(target.rect.width, target.rect.height) * 0.52)

          ctx.beginPath()
          ctx.setLineDash([4, 6])
          ctx.arc(0, 0, ringR, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.35)`
          ctx.lineWidth = 1.2
          ctx.stroke()

          ctx.beginPath()
          ctx.setLineDash([])
          ctx.arc(0, 0, ringR - 10, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.18)`
          ctx.lineWidth = 1
          ctx.stroke()

          for (let a = 0; a < 6; a++) {
            const ang = (a / 6) * Math.PI * 2
            ctx.beginPath()
            ctx.moveTo(Math.cos(ang) * (ringR - 12), Math.sin(ang) * (ringR - 12))
            ctx.lineTo(Math.cos(ang) * (ringR + 5), Math.sin(ang) * (ringR + 5))
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.4)`
            ctx.stroke()
          }

          ctx.restore()

          // Expanding energy pulse wave around card border
          if (!isPulseActive) {
            isPulseActive = true
            pulseWaveRadius = 25
          }
          pulseWaveRadius += 2.2 * frames
          if (pulseWaveRadius > ringR * 1.3) {
            pulseWaveRadius = 25
          }

          const pulseAlpha = Math.max(0, 1 - pulseWaveRadius / (ringR * 1.3))
          ctx.beginPath()
          ctx.arc(tX, tY, pulseWaveRadius, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${pulseAlpha * 0.4})`
          ctx.lineWidth = 1.8
          ctx.stroke()

          // Re-sort candidate positions only when target product changes
          if (target.id !== lastTargetId) {
            lastTargetId = target.id
            components.sort((a, b) => {
              const distA = Math.hypot(a.x - tX, a.y - tY)
              const distB = Math.hypot(b.x - tX, b.y - tY)
              return distA - distB
            })
            for (let i = 0; i < components.length; i++) {
              components[i].isAssembled = i < maxAssembled
            }
          }

          for (let i = 0; i < components.length; i++) {
            const c = components[i]
            if (c.isAssembled) {
              c.orbitAngle += c.orbitSpeed * frames
              c.targetX = tX + Math.cos(c.orbitAngle) * c.orbitRadius
              c.targetY = tY + Math.sin(c.orbitAngle) * c.orbitRadius
            }
          }
        } else {
          if (lastTargetId !== null) {
            lastTargetId = null
            isPulseActive = false
            for (const c of components) {
              c.isAssembled = false
            }
          }
        }

        // Update & render all micro-components
        for (let i = 0; i < components.length; i++) {
          const c = components[i]
          if (c.isAssembled && c.targetX !== undefined && c.targetY !== undefined) {
            const dx = c.targetX - c.x
            const dy = c.targetY - c.y
            c.x += dx * follow
            c.y += dy * follow
            c.rotation += 0.03 * frames

            ctx.beginPath()
            ctx.moveTo(c.x, c.y)
            ctx.lineTo(c.targetX, c.targetY)
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.18)`
            ctx.lineWidth = 0.8
            ctx.stroke()
          } else {
            c.x += c.vx * frames
            c.y += c.vy * frames
            c.rotation += c.vRot * frames

            if (c.x < -30) c.x = width + 30
            if (c.x > width + 30) c.x = -30
            if (c.y < -30) c.y = height + 30
            if (c.y > height + 30) c.y = -30
          }

          const layerAlpha =
            c.isAssembled
              ? 0.95
              : c.depth === 2
              ? 0.6
              : c.depth === 1
              ? 0.35
              : 0.18

          drawMicroComponent(ctx, c, layerAlpha)
        }

        animId = requestAnimationFrame(loop)
      }

      animId = requestAnimationFrame(loop)
    }

    startLoop()

    const handleVisibilityChange = () => {
      isVisibleRef.current = !document.hidden
      if (isVisibleRef.current) {
        startLoop()
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      if (animId) cancelAnimationFrame(animId)
      window.removeEventListener("resize", resize)
      window.removeEventListener("mousemove", handleMouseMove)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      themeObserver.disconnect()
    }
  }, [hoveredProductRef])

  return (
    <div
      ref={containerRef}
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block size-full" />
    </div>
  )
}
