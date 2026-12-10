"use client"

import React, { useRef, useState, useEffect } from "react"
import { motion, useSpring, useTransform } from "framer-motion"

interface TiltProductCardProps {
  children: React.ReactNode
  className?: string
  maxTilt?: number // degrees, default 4
  layoutId?: string
  onClick?: () => void
}

export function TiltProductCard({
  children,
  className = "",
  maxTilt = 4,
  layoutId,
  onClick,
}: TiltProductCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null)
  const [isHovered, setIsHovered] = useState(false)
  const [canTilt, setCanTilt] = useState(true)

  // Gentle spring physics for subtle specular highlight without shifting click targets
  const rawX = useSpring(0, { stiffness: 260, damping: 24, mass: 0.6 })
  const rawY = useSpring(0, { stiffness: 260, damping: 24, mass: 0.6 })

  const rotateX = useTransform(rawY, [-0.5, 0.5], [maxTilt, -maxTilt])
  const rotateY = useTransform(rawX, [-0.5, 0.5], [-maxTilt, maxTilt])

  useEffect(() => {
    const isTouch = window.matchMedia("(hover: none)").matches
    const isReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (isTouch || isReduced) {
      setCanTilt(false)
    }
  }, [])

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canTilt || !cardRef.current) return
    const rect = cardRef.current.getBoundingClientRect()
    const normX = (e.clientX - rect.left) / rect.width - 0.5
    const normY = (e.clientY - rect.top) / rect.height - 0.5
    rawX.set(normX)
    rawY.set(normY)
  }

  const handleMouseEnter = () => {
    if (canTilt) setIsHovered(true)
  }

  const handleMouseLeave = () => {
    setIsHovered(false)
    rawX.set(0)
    rawY.set(0)
  }

  return (
    <motion.div
      ref={cardRef}
      layoutId={layoutId}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{ perspective: 1200 }}
      className={`relative ${className}`}
    >
      <motion.div
        style={{
          rotateX: canTilt ? rotateX : 0,
          rotateY: canTilt ? rotateY : 0,
        }}
        className="relative size-full rounded-2xl transition-shadow duration-300 hover:shadow-2xl hover:shadow-emerald-500/10"
      >
        {canTilt && (
          <div
            className="pointer-events-none absolute -inset-px z-10 rounded-2xl transition-opacity duration-300"
            style={{
              opacity: isHovered ? 0.22 : 0,
              background:
                "radial-gradient(circle at 50% 20%, rgba(255, 255, 255, 0.28) 0%, rgba(16, 185, 129, 0.12) 45%, transparent 80%)",
            }}
            aria-hidden="true"
          />
        )}

        {children}
      </motion.div>
    </motion.div>
  )
}

