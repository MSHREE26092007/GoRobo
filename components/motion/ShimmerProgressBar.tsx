"use client"

import React from "react"
import { motion, useSpring } from "framer-motion"

interface ShimmerProgressBarProps {
  value: number
  max: number
  className?: string
}

export function ShimmerProgressBar({
  value,
  max,
  className = "",
}: ShimmerProgressBarProps) {
  const percentage = Math.min(100, Math.max(0, max > 0 ? (value / max) * 100 : 0))

  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={`relative h-2 w-full overflow-hidden rounded-full bg-secondary/80 border border-border/40 ${className}`}
    >
      <motion.div
        className="relative h-full rounded-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-400"
        initial={{ width: 0 }}
        animate={{ width: `${percentage}%` }}
        transition={{ type: "spring", stiffness: 120, damping: 18 }}
      >
        {/* Shimmer laser beam traversing across active bar */}
        <div
          className="pointer-events-none absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite]"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.45) 50%, transparent 100%)",
          }}
          aria-hidden="true"
        />
      </motion.div>
    </div>
  )
}

