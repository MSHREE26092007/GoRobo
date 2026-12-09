"use client"

import React, { createContext, useContext, useState, ReactNode } from "react"
import { VoiceAgentModal } from "@/components/VoiceAgentModal"

interface VoiceAgentContextType {
  isOpen: boolean
  openVoiceAgent: (prompt?: string) => void
  closeVoiceAgent: () => void
}

const VoiceAgentContext = createContext<VoiceAgentContextType>({
  isOpen: false,
  openVoiceAgent: () => {},
  closeVoiceAgent: () => {},
})

export function VoiceAgentProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [initialPrompt, setInitialPrompt] = useState<string | undefined>(undefined)

  const openVoiceAgent = (prompt?: string) => {
    setInitialPrompt(prompt)
    setIsOpen(true)
  }

  const closeVoiceAgent = () => {
    setIsOpen(false)
    setInitialPrompt(undefined)
  }

  return (
    <VoiceAgentContext.Provider value={{ isOpen, openVoiceAgent, closeVoiceAgent }}>
      {children}
      <VoiceAgentModal
        isOpen={isOpen}
        onClose={closeVoiceAgent}
        initialPrompt={initialPrompt}
      />
    </VoiceAgentContext.Provider>
  )
}

export function useVoiceAgent() {
  return useContext(VoiceAgentContext)
}
