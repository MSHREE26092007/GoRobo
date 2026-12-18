"use client"

import React from "react"
import { Mic, Radio, Sparkles } from "lucide-react"
import { useVoiceAgent } from "./VoiceAgentContext"

export function FloatingVoiceButton() {
  const { openVoiceAgent, isOpen } = useVoiceAgent()

  if (isOpen) return null

  return (
    <div className="fixed bottom-[76px] right-5 z-40 hidden md:flex items-center">
      <button
        onClick={() => openVoiceAgent()}
        className="group relative flex items-center gap-2.5 rounded-full border border-cyan-400/50 bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 px-4 py-3 text-xs font-bold text-white shadow-[0_0_25px_rgba(6,182,212,0.45)] backdrop-blur-xl transition-all duration-300 hover:scale-105 hover:shadow-[0_0_35px_rgba(6,182,212,0.7)] active:scale-95 cursor-pointer"
        title="Talk to Go RoBo AI Voice Agent"
      >
        {/* Pulsing Ripple Glow */}
        <span className="absolute -inset-1 rounded-full border border-cyan-400/50 animate-ping opacity-40 pointer-events-none" />

        <div className="relative flex size-6 items-center justify-center rounded-full bg-white/20 text-white">
          <Mic className="size-3.5 animate-pulse text-cyan-200" />
        </div>

        <span className="tracking-wide">AI Voice Agent</span>

        <span className="rounded-full bg-cyan-400/20 px-1.5 py-0.5 text-[9px] font-mono font-bold text-cyan-200 border border-cyan-400/30">
          VOICE
        </span>
      </button>
    </div>
  )
}
