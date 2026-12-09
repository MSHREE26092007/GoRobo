"use client"

import React, { useRef, useState, useEffect } from "react"
import { motion, useSpring } from "framer-motion"

interface MagneticButtonProps {
  children: React.ReactNode
  maxPull?: number
  radius?: number
  sonar?: boolean
  className?: string
  onClick?: (e: React.MouseEvent) => void
}

export function MagneticButton({
  children,
  maxPull = 6,
  radius = 20,
  sonar = false,
  className = "",
  onClick,
}: MagneticButtonProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [canHover, setCanHover] = useState(true)

  useEffect(() => {
    // Disable magnetic physics on touch devices
    if (window.matchMedia("(hover: none)").matches) {
      setCanHover(false)
    }
  }, [])

  const springX = useSpring(0, { stiffness: 350, damping: 24, mass: 0.5 })
  const springY = useSpring(0, { stiffness: 350, damping: 24, mass: 0.5 })

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canHover || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2

    const distX = e.clientX - centerX
    const distY = e.clientY - centerY
    const distance = Math.hypot(distX, distY)

    const triggerRadius = rect.width / 2 + radius
    if (distance < triggerRadius) {
      const pullFactor = Math.min(1, (triggerRadius - distance) / triggerRadius + 0.5)
      const targetX = (distX / (rect.width / 2)) * maxPull * pullFactor
      const targetY = (distY / (rect.height / 2)) * maxPull * pullFactor
      springX.set(Math.max(-maxPull, Math.min(maxPull, targetX)))
      springY.set(Math.max(-maxPull, Math.min(maxPull, targetY)))
    } else {
      springX.set(0)
      springY.set(0)
    }
  }

  const handleMouseLeave = () => {
    springX.set(0)
    springY.set(0)
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      className={`relative inline-flex items-center justify-center ${className}`}
    >
      {sonar && (
        <span
          className="pointer-events-none absolute inset-0 z-0 rounded-full animate-ping opacity-35 bg-emerald-500/40"
          aria-hidden="true"
          style={{ animationDuration: "2.4s" }}
        />
      )}
      <motion.div
        style={{ x: springX, y: springY }}
        whileTap={{ scale: 0.94 }}
        className="relative z-10 flex items-center justify-center will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  )
}

