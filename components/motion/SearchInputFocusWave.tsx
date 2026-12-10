"use client"

import React, { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"

interface SearchInputFocusWaveProps {
  children: React.ReactNode
  isFocused: boolean
  className?: string
}

export function SearchInputFocusWave({
  children,
  isFocused,
  className = "",
}: SearchInputFocusWaveProps) {
  return (
    <div className={`relative flex-1 ${className}`}>
      {/* Outer Glow Ring on Focus */}
      <AnimatePresence>
        {isFocused && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-none absolute -inset-1 rounded-2xl bg-emerald-500/20 blur-md"
            style={{
              boxShadow: "0 0 25px -5px rgba(16, 185, 129, 0.4)",
            }}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <div className="relative z-10">{children}</div>

      {/* Expanding Emerald Laser Underline on Focus */}
      <div className="relative z-20 h-0.5 w-full overflow-hidden rounded-full">
        <AnimatePresence>
          {isFocused && (
            <motion.div
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              exit={{ scaleX: 0, opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="h-full w-full origin-center bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.8)]"
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

