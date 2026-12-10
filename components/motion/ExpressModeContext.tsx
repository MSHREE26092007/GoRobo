"use client"

import React, { createContext, useContext, useState, useCallback } from "react"

interface ExpressModeContextValue {
  isExpressPreview: boolean
  setIsExpressPreview: (v: boolean) => void
  toggleExpressPreview: () => void
  scanTrigger: number
  triggerScan: () => void
}

const ExpressModeContext = createContext<ExpressModeContextValue>({
  isExpressPreview: false,
  setIsExpressPreview: () => {},
  toggleExpressPreview: () => {},
  scanTrigger: 0,
  triggerScan: () => {},
})

export function useExpressMode() {
  return useContext(ExpressModeContext)
}

export function ExpressModeProvider({ children }: { children: React.ReactNode }) {
  const [isExpressPreview, setIsExpressPreviewState] = useState(false)
  const [scanTrigger, setScanTrigger] = useState(0)

  const triggerScan = useCallback(() => {
    setScanTrigger((k) => k + 1)
  }, [])

  const setIsExpressPreview = useCallback((v: boolean) => {
    setIsExpressPreviewState(v)
    if (v) {
      setScanTrigger((k) => k + 1)
    }
  }, [])

  const toggleExpressPreview = useCallback(() => {
    setIsExpressPreviewState((prev) => {
      const next = !prev
      if (next) {
        setScanTrigger((k) => k + 1)
      }
      return next
    })
  }, [])

  return (
    <ExpressModeContext.Provider
      value={{
        isExpressPreview,
        setIsExpressPreview,
        toggleExpressPreview,
        scanTrigger,
        triggerScan,
      }}
    >
      {children}
    </ExpressModeContext.Provider>
  )
}

