"use client"

import React, { useEffect, useState } from "react"
import { motion, useSpring, useTransform } from "framer-motion"

interface SlotCounterProps {
  value: number
  suffix?: string
  className?: string
  duration?: number
}

export function SlotCounter({
  value,
  suffix = "",
  className = "",
}: SlotCounterProps) {
  const [mounted, setMounted] = useState(false)
  const [isComplete, setIsComplete] = useState(false)

  // Spring from 0 to value on mount
  const springValue = useSpring(0, {
    stiffness: 85,
    damping: 18,
    mass: 0.8,
  })

  // Format count into integer with commas
  const displayValue = useTransform(springValue, (current) => {
    return Math.round(current).toLocaleString("en-US")
  })

  useEffect(() => {
    setMounted(true)
    springValue.set(value)

    const unsubscribe = springValue.on("change", (latest) => {
      if (Math.abs(latest - value) < 0.5) {
        setIsComplete(true)
      }
    })

    return () => unsubscribe()
  }, [value, springValue])

  return (
    <motion.span
      className={`inline-flex items-center font-mono font-bold tracking-tight transition-all duration-700 ${
        isComplete ? "text-emerald-600 dark:text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.45)]" : ""
      } ${className}`}
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      {mounted ? (
        <motion.span>{displayValue}</motion.span>
      ) : (
        <span>{value.toLocaleString("en-US")}</span>
      )}
      {suffix && <span className="ml-1 font-sans font-medium">{suffix}</span>}
    </motion.span>
  )
}

