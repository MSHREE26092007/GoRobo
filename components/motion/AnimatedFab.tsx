"use client"

import React, { useState, useRef, useEffect } from "react"
import { motion, AnimatePresence, useSpring } from "framer-motion"
import { Plus } from "lucide-react"
import { DesktopShortcut } from "../desktop-shortcut"
import styles from "../desktop-shortcut.module.css"

interface ActionItem {
  icon: React.ReactNode
  label: string
  onClick: () => void
  colorClass?: string
}

interface AnimatedFabProps {
  actions?: ActionItem[]
  className?: string
}

export function AnimatedFab({
  actions = [],
  className = "",
}: AnimatedFabProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!isOpen) return
    function outside(e: PointerEvent) {
      if (!buttonRef.current?.parentElement?.contains(e.target as Node)) setIsOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("keydown", escape)
    }
  }, [isOpen])

  // Magnetic spring physics
  const springX = useSpring(0, { stiffness: 350, damping: 22 })
  const springY = useSpring(0, { stiffness: 350, damping: 22 })

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.buttons || !buttonRef.current || typeof window === "undefined" || window.matchMedia("(hover: none)").matches) return
    const rect = buttonRef.current.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2
    const distX = e.clientX - centerX
    const distY = e.clientY - centerY

    springX.set(Math.max(-6, Math.min(6, distX * 0.2)))
    springY.set(Math.max(-6, Math.min(6, distY * 0.2)))
  }

  const handleMouseLeave = () => {
    setIsHovered(false)
    springX.set(0)
    springY.set(0)
  }

  return (
    <DesktopShortcut
      name="actions"
      className={className}
      onMoveStart={() => {
        setIsOpen(false)
        handleMouseLeave()
      }}
    >
      {/* Actions Speed-dial list */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.9 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className={`${styles.menu} flex flex-col items-end gap-2.5`}
          >
            {actions.map((act, idx) => (
              <motion.div
                key={act.label}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ delay: idx * 0.04, duration: 0.2 }}
                className="flex shrink-0 items-center gap-2.5"
              >
                <span className="rounded-lg bg-popover/90 px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-md backdrop-blur-md border border-border/60">
                  {act.label}
                </span>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => {
                    act.onClick()
                    setIsOpen(false)
                  }}
                  className={`flex size-11 items-center justify-center rounded-full shadow-lg border border-border/40 text-foreground backdrop-blur-md cursor-pointer transition-colors ${
                    act.colorClass || "bg-card hover:bg-secondary"
                  }`}
                  aria-label={act.label}
                >
                  {act.icon}
                </motion.button>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main '+' FAB with magnetic pull and 90deg spring rotation */}
      <motion.button
        ref={buttonRef}
        type="button"
        style={{ x: springX, y: springY }}
        onMouseMove={handleMouseMove}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={handleMouseLeave}
        whileTap={{ scale: 0.92 }}
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative flex size-14 items-center justify-center rounded-full bg-emerald-600 dark:bg-emerald-500 text-white shadow-xl shadow-emerald-500/25 border-2 border-emerald-400/40 hover:bg-emerald-500 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        title="Quick actions · Drag to move or dock at an edge · Home to reset"
        aria-label="Quick actions"
        aria-expanded={isOpen}
      >
        {/* Glow halo */}
        <span
          className="pointer-events-none absolute inset-0 rounded-full bg-emerald-400/30 blur-sm transition-opacity"
          style={{ opacity: isHovered || isOpen ? 1 : 0.4 }}
          aria-hidden="true"
        />

        <motion.div
          animate={{ rotate: isOpen ? 135 : isHovered ? 90 : 0 }}
          transition={{ type: "spring", stiffness: 320, damping: 22 }}
          className="relative z-10 flex items-center justify-center"
        >
          <Plus className="size-6 stroke-[2.5]" aria-hidden="true" />
        </motion.div>
      </motion.button>
    </DesktopShortcut>
  )
}

