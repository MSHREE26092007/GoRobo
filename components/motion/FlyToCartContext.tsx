"use client"

import React, { createContext, useContext, useState, useCallback, useRef, useEffect, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"

const emptySubscribe = () => () => {}
const useIsClient = () => useSyncExternalStore(emptySubscribe, () => true, () => false)

interface FlyingItem {
  id: string
  startX: number
  startY: number
  midX: number
  arcPeakY: number
  endX: number
  endY: number
  imageSrc?: string
  reducedMotion: boolean
}

interface FlyToCartContextValue {
  triggerFlyToCart: (
    sourceElement: HTMLElement | null,
    imageSrc?: string,
    fallbackElement?: HTMLElement | null,
  ) => void
  isCartBouncing: boolean
  cartRippleKey: number
  lastAddedAt: number
  registerCartButton: (el: HTMLElement | null) => void
}

const FlyToCartContext = createContext<FlyToCartContextValue>({
  triggerFlyToCart: () => {},
  isCartBouncing: false,
  cartRippleKey: 0,
  lastAddedAt: 0,
  registerCartButton: () => {},
})

export function useFlyToCart() {
  return useContext(FlyToCartContext)
}

function isRectVisibleInViewport(rect: DOMRect): boolean {
  if (typeof window === "undefined") return false
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > 48 &&
    rect.top < window.innerHeight - 12 &&
    rect.right > 0 &&
    rect.left < window.innerWidth
  )
}

function pickBestTargetRect(registeredEl: HTMLElement | null): DOMRect | null {
  const candidates: (Element | null)[] = [
    registeredEl,
    document.querySelector('[data-floating-cart="true"]'),
    document.querySelector("#floating-cart-button"),
    document.querySelector('[data-sticky-cart="true"]'),
    document.querySelector('button[title="View Cart"]'),
    document.querySelector('button[title="Cart"]'),
  ]

  for (const el of candidates) {
    if (!el) continue
    const rect = el.getBoundingClientRect()
    if (isRectVisibleInViewport(rect)) {
      return rect
    }
  }
  return null
}

export function FlyToCartProvider({ children }: { children: React.ReactNode }) {
  const [flyingItems, setFlyingItems] = useState<FlyingItem[]>([])
  const [isCartBouncing, setIsCartBouncing] = useState(false)
  const [cartRippleKey, setCartRippleKey] = useState(0)
  const [lastAddedAt, setLastAddedAt] = useState(0)
  const mounted = useIsClient()
  const cartButtonRef = useRef<HTMLElement | null>(null)
  const bounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (bounceTimerRef.current) clearTimeout(bounceTimerRef.current)
    }
  }, [])

  const registerCartButton = useCallback((el: HTMLElement | null) => {
    cartButtonRef.current = el
  }, [])

  const triggerCartImpact = useCallback(() => {
    if (bounceTimerRef.current) clearTimeout(bounceTimerRef.current)
    setIsCartBouncing(true)
    setCartRippleKey((k) => k + 1)
    setLastAddedAt(Date.now())
    bounceTimerRef.current = setTimeout(() => {
      setIsCartBouncing(false)
    }, 650)
  }, [])

  const triggerFlyToCart = useCallback(
    (sourceElement: HTMLElement | null, imageSrc?: string, fallbackElement?: HTMLElement | null) => {
      if (typeof window === "undefined") return

      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      const destRect = pickBestTargetRect(cartButtonRef.current)

      let activeSource: HTMLElement | null = null
      if (sourceElement) {
        const rect = sourceElement.getBoundingClientRect()
        if (isRectVisibleInViewport(rect)) {
          activeSource = sourceElement
        }
      }
      if (!activeSource && fallbackElement) {
        const fbRect = fallbackElement.getBoundingClientRect()
        if (isRectVisibleInViewport(fbRect)) {
          activeSource = fallbackElement
        }
      }
      if (!activeSource) {
        activeSource = sourceElement || fallbackElement || null
      }

      if (!destRect || !activeSource) {
        triggerCartImpact()
        return
      }

      const srcRect = activeSource.getBoundingClientRect()
      const startX = Math.max(28, Math.min(window.innerWidth - 28, srcRect.left + srcRect.width / 2))
      const startY = Math.max(64, Math.min(window.innerHeight - 28, srcRect.top + srcRect.height / 2))
      const endX = Math.max(28, Math.min(window.innerWidth - 28, destRect.left + destRect.width / 2))
      const endY = Math.max(28, Math.min(window.innerHeight - 28, destRect.top + destRect.height / 2))

      const midX = (startX + endX) / 2
      const arcPeakY = reducedMotion
        ? (startY + endY) / 2
        : Math.max(48, Math.min(startY, endY) - 110)

      const flightDurationMs = reducedMotion ? 360 : 540
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const newItem: FlyingItem = {
        id,
        startX,
        startY,
        midX,
        arcPeakY,
        endX,
        endY,
        imageSrc,
        reducedMotion,
      }

      setFlyingItems((prev) => [...prev, newItem])

      setTimeout(() => {
        setFlyingItems((prev) => prev.filter((item) => item.id !== id))
        triggerCartImpact()
      }, flightDurationMs)
    },
    [triggerCartImpact],
  )

  const overlay = mounted
    ? createPortal(
        <div
          data-fly-to-cart-portal="true"
          className="pointer-events-none fixed inset-0 overflow-hidden"
          style={{ position: "fixed", inset: 0, zIndex: 9999, pointerEvents: "none" }}
          aria-hidden="true"
        >
          <AnimatePresence>
            {flyingItems.map((item) => (
              <motion.div
                key={item.id}
                data-fly-capsule="true"
                className="size-14 -ml-7 -mt-7 rounded-2xl overflow-hidden border-2 border-primary bg-background/95 shadow-[0_0_25px_var(--theme-accent,rgba(16,185,129,0.75))] backdrop-blur-md flex items-center justify-center will-change-transform"
                style={{ position: "fixed", left: 0, top: 0 }}
                initial={{
                  x: item.startX,
                  y: item.startY,
                  scale: 1,
                  rotate: 0,
                  opacity: 1,
                }}
                animate={{
                  x: [item.startX, item.midX, item.endX],
                  y: [item.startY, item.arcPeakY, item.endY],
                  scale: item.reducedMotion ? [1, 0.7, 0.35] : [1, 0.82, 0.26],
                  rotate: item.reducedMotion ? 0 : [0, 8, 16],
                  opacity: [1, 1, 0.85],
                }}
                exit={{ opacity: 0, scale: 0.15 }}
                transition={{
                  duration: item.reducedMotion ? 0.36 : 0.54,
                  ease: "easeInOut",
                  times: [0, 0.45, 1],
                }}
              >
                <span className="pointer-events-none absolute left-0.5 top-0.5 size-1.5 rounded-full bg-primary" />
                <span className="pointer-events-none absolute right-0.5 top-0.5 size-1.5 rounded-full bg-primary" />
                <span className="pointer-events-none absolute left-0.5 bottom-0.5 size-1.5 rounded-full bg-primary" />
                <span className="pointer-events-none absolute right-0.5 bottom-0.5 size-1.5 rounded-full bg-primary" />

                {item.imageSrc && !item.imageSrc.includes("_placeholder") ? (
                  <img
                    src={item.imageSrc}
                    alt=""
                    className="size-full object-contain p-1.5 drop-shadow-md"
                  />
                ) : (
                  <div className="size-full flex flex-col items-center justify-center bg-primary/20 text-primary font-mono text-[9px] font-bold">
                    <span>⚡</span>
                    <span>ROBO</span>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>,
        document.body,
      )
    : null

  return (
    <FlyToCartContext.Provider
      value={{
        triggerFlyToCart,
        isCartBouncing,
        cartRippleKey,
        lastAddedAt,
        registerCartButton,
      }}
    >
      {children}
      {overlay}
    </FlyToCartContext.Provider>
  )
}
