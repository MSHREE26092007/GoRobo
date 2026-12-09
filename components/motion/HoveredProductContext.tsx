"use client"

import React, { createContext, useContext, useCallback, useRef, useMemo } from "react"

export interface HoveredProductInfo {
  id: string
  name: string
  category: string
  rect: {
    left: number
    top: number
    width: number
    height: number
    centerX: number
    centerY: number
  }
}

interface HoveredProductContextValue {
  hoveredProduct: HoveredProductInfo | null
  hoveredProductRef: React.RefObject<HoveredProductInfo | null>
  getHoveredProduct: () => HoveredProductInfo | null
  setHoveredProduct: (info: HoveredProductInfo | null) => void
  pulseTrigger: number
  triggerAssemblyPulse: () => void
}

const defaultRef: React.RefObject<HoveredProductInfo | null> = { current: null }

const HoveredProductContext = createContext<HoveredProductContextValue>({
  hoveredProduct: null,
  hoveredProductRef: defaultRef,
  getHoveredProduct: () => null,
  setHoveredProduct: () => {},
  pulseTrigger: 0,
  triggerAssemblyPulse: () => {},
})

export function useHoveredProduct() {
  return useContext(HoveredProductContext)
}

/**
 * Ultra-high-performance zero-re-render provider.
 * Stores hovered product bounding box and ID in a ref instead of React state.
 * Prevents re-rendering the entire app/catalog on mouse move/hover!
 */
export function HoveredProductProvider({ children }: { children: React.ReactNode }) {
  const hoveredProductRef = useRef<HoveredProductInfo | null>(null)
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setHoveredProduct = useCallback((info: HoveredProductInfo | null) => {
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current)
      clearTimerRef.current = null
    }

    if (info) {
      hoveredProductRef.current = info
    } else {
      // Debounce clearance to avoid flickering between adjacent elements
      clearTimerRef.current = setTimeout(() => {
        hoveredProductRef.current = null
      }, 60)
    }
  }, [])

  const triggerAssemblyPulse = useCallback(() => {}, [])

  const value = useMemo(
    () => ({
      get hoveredProduct() {
        return hoveredProductRef.current
      },
      hoveredProductRef,
      getHoveredProduct: () => hoveredProductRef.current,
      setHoveredProduct,
      pulseTrigger: 0,
      triggerAssemblyPulse,
    }),
    [setHoveredProduct, triggerAssemblyPulse]
  )

  return (
    <HoveredProductContext.Provider value={value}>
      {children}
    </HoveredProductContext.Provider>
  )
}
