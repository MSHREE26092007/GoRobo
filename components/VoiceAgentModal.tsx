"use client"

import React, { useState, useEffect, useRef, useCallback } from "react"
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Radio,
  Sparkles,
  PhoneCall,
  X,
  RotateCcw,
  Headphones,
  Bot,
  Zap,
  Send,
  Loader2,
  ChevronRight,
  ShieldCheck,
  Languages,
} from "lucide-react"
import { formatINR } from "@/lib/products"
import { CONTACT_PHONE, WHATSAPP_NUMBER } from "@/lib/contact"

export type VoiceLanguage = "en-IN" | "ta-IN" | "hi-IN"

interface LanguageConfig {
  code: VoiceLanguage
  label: string
  nativeLabel: string
  flag: string
  intro: string
  listeningStatus: string
  speakingStatus: string
  tapToSpeak: string
  subtitleLabel: string
  inputPlaceholder: string
  tryAsking: string
  sampleQuestions: string[]
  speechLang: string
  ttsLang: string
}

export const LANGUAGE_CONFIGS: Record<VoiceLanguage, LanguageConfig> = {
  "en-IN": {
    code: "en-IN",
    label: "English",
    nativeLabel: "English",
    flag: "🇬🇧",
    intro:
      "Hello! I am Go RoBo's live AI Voice Agent. Ask me anything about robotics components, pinout wiring, stock, or delivery across India.",
    listeningStatus: "🎙️ Listening... Speak naturally now",
    speakingStatus: "🔊 Go RoBo Voice Agent Speaking...",
    tapToSpeak: "Tap the microphone to speak",
    subtitleLabel: "Natural speech recognition with automatic technical response",
    inputPlaceholder: "Or type technical query here...",
    tryAsking: "Try asking:",
    sampleQuestions: [
      "What microcontrollers do you have in stock?",
      "How do I connect HC-SR04 ultrasonic to ESP32 safely?",
      "What is Buzz delivery in Chennai?",
      "Give me a quote for Arduino Uno and L298N driver.",
      "Which motor is best for a 5kg robot?",
    ],
    speechLang: "en-IN",
    ttsLang: "en-IN",
  },
  "ta-IN": {
    code: "ta-IN",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    flag: "🇮🇳",
    intro:
      "வணக்கம்! நான் Go RoBo-வின் நேரடி AI Voice Agent. ரோபாட்டிக்ஸ் உதிரிபாகங்கள், பின்அவுட் (Pinouts), இருப்பு (Stock) மற்றும் அதிவிரைவு டெலிவரி பற்றி கேளுங்கள்.",
    listeningStatus: "🎙️ கேட்கிறது... தமிழில் தெளிவாகப் பேசுங்கள்",
    speakingStatus: "🔊 Go RoBo Voice Agent பதிலளிக்கிறது...",
    tapToSpeak: "பேச மைக்ரோஃபோனைத் தொடவும்",
    subtitleLabel: "நேரடி தமிழ் குரல் அங்கீகாரம் & தொழில்நுட்பப் பதில்",
    inputPlaceholder: "அல்லது தொழில்நுட்பக் கேள்வியை இங்கே தட்டச்சு செய்யவும்...",
    tryAsking: "உதாரணக் கேள்விகள்:",
    sampleQuestions: [
      "ESP32 போர்டு இருப்பு (Stock) உள்ளதா?",
      "ESP32-ல் HC-SR04 சென்சார் எவ்வாறு இணைப்பது?",
      "சென்னையில் 30 நிமிட Buzz டெலிவரி கிடைக்குமா?",
      "Arduino Uno மற்றும் L298N டிரைவர் விலை என்ன?",
      "5 கிலோ ரோபோவுக்கு எந்த மோட்டார் சிறந்தது?",
    ],
    speechLang: "ta-IN",
    ttsLang: "ta-IN",
  },
  "hi-IN": {
    code: "hi-IN",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    flag: "🇮🇳",
    intro:
      "नमस्ते! मैं Go RoBo का लाइव AI Voice Agent हूँ। रोबोटिक्स कंपोनेंट्स, पिनआउट वायरिंग, स्टॉक और डिलीवरी के बारे में कुछ भी पूछें।",
    listeningStatus: "🎙️ सुन रहा हूँ... अब हिंदी में बोलें",
    speakingStatus: "🔊 Go RoBo Voice Agent बोल रहा है...",
    tapToSpeak: "बोलने के लिए माइक पर टैप करें",
    subtitleLabel: "प्राकृतिक हिंदी आवाज पहचान और तकनीकी उत्तर",
    inputPlaceholder: "या अपना तकनीकी सवाल यहाँ टाइप करें...",
    tryAsking: "पूछ कर देखें:",
    sampleQuestions: [
      "क्या आपके पास ESP32 बोर्ड स्टॉक में है?",
      "ESP32 से HC-SR04 अल्ट्रासोनिक सेंसर कैसे कनेक्ट करें?",
      "चेन्नई में 30 मिनट की बज़ डिलीवरी कैसे काम करती है?",
      "Arduino Uno और L298N मोटर ड्राइवर का प्राइस क्या है?",
      "5 किलो के रोबोट के लिए कौन सा मोटर सबसे अच्छा है?",
    ],
    speechLang: "hi-IN",
    ttsLang: "hi-IN",
  },
}

interface VoiceAgentMessage {
  id: string
  role: "user" | "agent"
  text: string
  timestamp: string
}

interface VoiceAgentModalProps {
  isOpen: boolean
  onClose: () => void
  initialPrompt?: string
}

export function VoiceAgentModal({ isOpen, onClose, initialPrompt }: VoiceAgentModalProps) {
  const [selectedLang, setSelectedLang] = useState<VoiceLanguage>("en-IN")
  const currentLangConfig = LANGUAGE_CONFIGS[selectedLang]

  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [userSpokenText, setUserSpokenText] = useState("")
  const [activeSpeechSubtitle, setActiveSpeechSubtitle] = useState("")
  const [messages, setMessages] = useState<VoiceAgentMessage[]>([
    {
      id: "intro-1",
      role: "agent",
      text: LANGUAGE_CONFIGS["en-IN"].intro,
      timestamp: "Just now",
    },
  ])
  const [isMuted, setIsMuted] = useState(false)
  const [speechSupported, setSpeechSupported] = useState(true)
  const [waveHeights, setWaveHeights] = useState<number[]>([15, 25, 45, 65, 80, 50, 75, 40, 20, 10])

  const recognitionRef = useRef<any>(null)
  const animFrameRef = useRef<any>(null)
  const chatBottomRef = useRef<HTMLDivElement>(null)
  const isListeningRef = useRef(false)
  const selectedLangRef = useRef<VoiceLanguage>("en-IN")

  // Keep refs in sync
  useEffect(() => {
    isListeningRef.current = isListening
  }, [isListening])

  useEffect(() => {
    selectedLangRef.current = selectedLang
  }, [selectedLang])

  // Scroll to bottom on new messages
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, activeSpeechSubtitle])

  // Text-To-Speech Function
  const speakText = useCallback(
    (textToSpeak: string, forcedLang?: VoiceLanguage) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window) || isMuted) {
        return
      }

      window.speechSynthesis.cancel() // Stop any previous speech

      // Clean markdown characters from speech
      const cleanText = textToSpeak
        .replace(/[*#_`~>[\]()]/g, " ")
        .replace(/\s+/g, " ")
        .trim()

      if (!cleanText) return

      const langCode = forcedLang || selectedLangRef.current
      const utterance = new SpeechSynthesisUtterance(cleanText)
      utterance.lang = langCode
      utterance.rate = langCode === "ta-IN" ? 1.0 : 1.05
      utterance.pitch = 1.0

      // Match voices for Tamil, Hindi, or English
      const voices = window.speechSynthesis.getVoices()
      let preferredVoice: SpeechSynthesisVoice | undefined

      if (langCode === "ta-IN") {
        preferredVoice =
          voices.find(
            (v) =>
              v.lang.toLowerCase().startsWith("ta") ||
              v.lang.toLowerCase().includes("ta-in") ||
              v.name.toLowerCase().includes("tamil")
          ) ||
          voices.find(
            (v) =>
              v.lang.toLowerCase().includes("en-in") ||
              v.name.toLowerCase().includes("india")
          )
      } else if (langCode === "hi-IN") {
        preferredVoice =
          voices.find(
            (v) =>
              v.lang.toLowerCase().startsWith("hi") ||
              v.lang.toLowerCase().includes("hi-in") ||
              v.name.toLowerCase().includes("hindi") ||
              v.name.toLowerCase().includes("kalpana")
          ) ||
          voices.find(
            (v) =>
              v.lang.toLowerCase().includes("en-in") ||
              v.name.toLowerCase().includes("india")
          )
      } else {
        preferredVoice =
          voices.find(
            (v) =>
              v.lang.includes("en-IN") ||
              v.name.includes("India") ||
              v.name.includes("Natural") ||
              v.name.includes("Samantha") ||
              v.name.includes("Google UK English Female")
          ) || voices.find((v) => v.lang.startsWith("en"))
      }

      if (preferredVoice) {
        utterance.voice = preferredVoice
      }

      utterance.onstart = () => {
        setIsSpeaking(true)
        setActiveSpeechSubtitle(cleanText)
      }

      utterance.onend = () => {
        setIsSpeaking(false)
        setActiveSpeechSubtitle("")
        // Automatically resume listening for conversational flow
        if (isListeningRef.current && recognitionRef.current) {
          try {
            recognitionRef.current.start()
          } catch {}
        }
      }

      utterance.onerror = () => {
        setIsSpeaking(false)
        setActiveSpeechSubtitle("")
      }

      window.speechSynthesis.speak(utterance)
    },
    [isMuted]
  )

  // Send query to Go RoBo AI backend with selected language
  const handleQuery = useCallback(
    async (queryText: string) => {
      const q = queryText.trim()
      if (!q) return

      const activeLang = selectedLangRef.current
      const activeConfig = LANGUAGE_CONFIGS[activeLang]

      // Add user message
      const userMsg: VoiceAgentMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        text: q,
        timestamp: new Date().toLocaleTimeString(activeLang === "ta-IN" ? "ta-IN" : activeLang === "hi-IN" ? "hi-IN" : "en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      }

      setMessages((prev) => [...prev, userMsg])
      setUserSpokenText("")
      setIsProcessing(true)

      // Stop speech synthesis if currently playing
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel()
      }

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [{ role: "user", content: q }],
            language: activeLang,
          }),
        })

        if (!res.ok) {
          throw new Error("Chat service error")
        }

        const data = await res.json()
        const agentReply =
          data.content ||
          data.response ||
          (activeLang === "ta-IN"
            ? "எங்கள் பட்டியலிலிருந்து தொழில்நுட்ப விவரங்களை மீட்டெடுத்துள்ளேன். உங்கள் திட்டத்திற்கு வேறு என்ன உதவி வேண்டும்?"
            : activeLang === "hi-IN"
            ? "मैंने कैटलॉग से कंपोनेंट विवरण प्राप्त कर लिए हैं। आपके प्रोजेक्ट के लिए और क्या सहायता चाहिए?"
            : "I have retrieved the component specifications from our catalog. How else can I assist your build?")

        const agentMsg: VoiceAgentMessage = {
          id: `agent-${Date.now()}`,
          role: "agent",
          text: agentReply,
          timestamp: new Date().toLocaleTimeString(activeLang === "ta-IN" ? "ta-IN" : activeLang === "hi-IN" ? "hi-IN" : "en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        }

        setMessages((prev) => [...prev, agentMsg])
        setIsProcessing(false)

        // Read out loud with TTS in active language
        speakText(agentReply, activeLang)
      } catch (err) {
        console.warn("Voice agent chat error, using technical fallback:", err)
        const fallbackText =
          activeLang === "ta-IN"
            ? `Go RoBo-வில் 6,960-க்கும் மேற்பட்ட ரோபோட்டிக்ஸ் உதிரிபாகங்கள் கையிருப்பில் உள்ளன. சென்னையில் அதிவிரைவு Buzz டெலிவரி உண்டு. எங்கள் பொறியாளரை நேரடியாக அழைக்கவும்: ${CONTACT_PHONE}.`
            : activeLang === "hi-IN"
            ? `Go RoBo के पास 6,960 से अधिक रोबोटिक्स कंपोनेंट्स उपलब्ध हैं। चेन्नई में 30 मिनट की बज़ डिलीवरी और पूरे भारत में डिलीवरी उपलब्ध है। सीधे संपर्क करने के लिए कॉल करें: ${CONTACT_PHONE}.`
            : `Go RoBo stocks over 6,960 robotics and maker electronics components with express delivery in Chennai and across India. Reach our engineering desk directly at ${CONTACT_PHONE}.`

        const fallbackMsg: VoiceAgentMessage = {
          id: `agent-${Date.now()}`,
          role: "agent",
          text: fallbackText,
          timestamp: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
        }

        setMessages((prev) => [...prev, fallbackMsg])
        setIsProcessing(false)
        speakText(fallbackText, activeLang)
      }
    },
    [speakText]
  )

  // Switch Active Language
  const switchLanguage = (newLang: VoiceLanguage) => {
    if (newLang === selectedLang) return
    setSelectedLang(newLang)
    selectedLangRef.current = newLang
    const newConfig = LANGUAGE_CONFIGS[newLang]

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel()
    }
    setIsSpeaking(false)
    setIsListening(false)

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort()
      } catch {}
      recognitionRef.current.lang = newConfig.speechLang
    }

    // Add language greeting
    setMessages((prev) => [
      ...prev,
      {
        id: `lang-${Date.now()}`,
        role: "agent",
        text: newConfig.intro,
        timestamp: "Just now",
      },
    ])

    if (!isMuted) {
      speakText(newConfig.intro, newLang)
    }
  }

  // Initialize Speech Recognition for active language
  useEffect(() => {
    if (typeof window === "undefined") return

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition

    if (!SpeechRecognition) {
      setSpeechSupported(false)
      return
    }

    const recognition = new SpeechRecognition()
    recognition.continuous = false
    recognition.interimResults = true
    recognition.lang = currentLangConfig.speechLang

    recognition.onstart = () => {
      setIsListening(true)
    }

    recognition.onresult = (event: any) => {
      let interim = ""
      let final = ""

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcriptChunk = event.results[i][0].transcript
        if (event.results[i].isFinal) {
          final += transcriptChunk
        } else {
          interim += transcriptChunk
        }
      }

      const activeText = final || interim
      setUserSpokenText(activeText)

      if (final.trim().length > 1) {
        handleQuery(final.trim())
      }
    }

    recognition.onerror = (e: any) => {
      console.warn("Speech recognition error:", e.error)
      if (e.error !== "no-speech") {
        setIsListening(false)
      }
    }

    recognition.onend = () => {
      setIsListening(false)
    }

    recognitionRef.current = recognition

    return () => {
      try {
        recognition.abort()
      } catch {}
    }
  }, [selectedLang, handleQuery, currentLangConfig.speechLang])

  // Toggle Microphone
  const toggleListening = () => {
    if (!recognitionRef.current) return

    if (isListening) {
      try {
        recognitionRef.current.stop()
      } catch {}
      setIsListening(false)
    } else {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel()
      }
      setIsSpeaking(false)
      setUserSpokenText("")
      try {
        recognitionRef.current.lang = currentLangConfig.speechLang
        recognitionRef.current.start()
        setIsListening(true)
      } catch (e) {
        console.warn("Speech start note:", e)
      }
    }
  }

  // Waveform Animation Loop
  useEffect(() => {
    if (!isOpen) return

    const updateWaveform = () => {
      if (isSpeaking || isListening) {
        setWaveHeights(
          Array.from({ length: 12 }, () => Math.floor(Math.random() * 65) + 15)
        )
      } else {
        setWaveHeights([12, 18, 24, 28, 30, 26, 22, 18, 14, 10, 8, 6])
      }
      animFrameRef.current = setTimeout(updateWaveform, 120)
    }

    updateWaveform()

    return () => {
      if (animFrameRef.current) clearTimeout(animFrameRef.current)
    }
  }, [isOpen, isSpeaking, isListening])

  // Handle initial prompt if passed
  useEffect(() => {
    if (isOpen && initialPrompt) {
      handleQuery(initialPrompt)
    }
  }, [isOpen, initialPrompt, handleQuery])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-xl animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-3xl border border-cyan-500/30 bg-[oklch(0.12_0.03_230)] shadow-[0_0_60px_rgba(6,182,212,0.18)] overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar with Language Switcher */}
        <div className="flex flex-wrap items-center justify-between px-5 sm:px-7 py-3.5 border-b border-white/10 bg-white/4 backdrop-blur-md gap-3">
          <div className="flex items-center gap-3">
            <div className="relative flex size-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-blue-500/20 border border-cyan-400/40 text-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.3)] shrink-0">
              <Radio className="size-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white tracking-tight">
                  Go RoBo AI Voice Agent
                </h3>
                <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-mono font-bold text-cyan-300 border border-cyan-500/30">
                  LIVE
                </span>
              </div>
              <p className="text-xs text-white/50">
                Tamil · English · Hindi · 6,960+ SKUs
              </p>
            </div>
          </div>

          {/* Action buttons & Language Switcher */}
          <div className="flex items-center gap-2 shrink-0">
            {/* 3-Language Segmented Switcher */}
            <div className="flex items-center gap-1 rounded-2xl bg-white/5 p-1 border border-white/10">
              <button
                onClick={() => switchLanguage("en-IN")}
                className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  selectedLang === "en-IN"
                    ? "bg-cyan-500 text-black shadow-sm font-bold"
                    : "text-white/60 hover:text-white hover:bg-white/5"
                }`}
                title="English (India)"
              >
                🇬🇧 EN
              </button>
              <button
                onClick={() => switchLanguage("ta-IN")}
                className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  selectedLang === "ta-IN"
                    ? "bg-cyan-500 text-black shadow-sm font-bold"
                    : "text-white/60 hover:text-white hover:bg-white/5"
                }`}
                title="தமிழ் (Tamil)"
              >
                🇮🇳 தமிழ்
              </button>
              <button
                onClick={() => switchLanguage("hi-IN")}
                className={`rounded-xl px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  selectedLang === "hi-IN"
                    ? "bg-cyan-500 text-black shadow-sm font-bold"
                    : "text-white/60 hover:text-white hover:bg-white/5"
                }`}
                title="हिन्दी (Hindi)"
              >
                🇮🇳 हिन्दी
              </button>
            </div>

            <button
              onClick={() => {
                setIsMuted(!isMuted)
                if (typeof window !== "undefined" && "speechSynthesis" in window) {
                  window.speechSynthesis.cancel()
                }
              }}
              className="rounded-xl border border-white/10 p-2 text-white/60 hover:bg-white/10 hover:text-white transition"
              title={isMuted ? "Unmute Voice Audio" : "Mute Voice Audio"}
            >
              {isMuted ? <VolumeX className="size-4 text-red-400" /> : <Volume2 className="size-4 text-cyan-300" />}
            </button>

            <button
              onClick={() => {
                setMessages([
                  {
                    id: `intro-${Date.now()}`,
                    role: "agent",
                    text: currentLangConfig.intro,
                    timestamp: "Just now",
                  },
                ])
                if (typeof window !== "undefined" && "speechSynthesis" in window) {
                  window.speechSynthesis.cancel()
                }
              }}
              className="rounded-xl border border-white/10 p-2 text-white/60 hover:bg-white/10 hover:text-white transition"
              title="Reset conversation"
            >
              <RotateCcw className="size-4" />
            </button>

            <button
              onClick={onClose}
              className="rounded-xl border border-white/10 p-2 text-white/60 hover:bg-white/10 hover:text-white transition"
              title="Close Voice Agent"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Dynamic Voice Visualizer Orb & Waves */}
        <div className="px-6 py-6 flex flex-col items-center justify-center border-b border-white/10 bg-gradient-to-b from-cyan-950/20 to-transparent">
          {/* Central Pulsing Mic Orb */}
          <div className="relative mb-4 flex items-center justify-center">
            {/* Outer animated ripple rings */}
            {(isSpeaking || isListening) && (
              <>
                <div className="absolute size-28 rounded-full border border-cyan-400/40 animate-ping opacity-60" />
                <div className="absolute size-24 rounded-full border border-blue-400/30 animate-pulse" />
              </>
            )}

            <button
              onClick={toggleListening}
              className={`relative size-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-2xl active:scale-95 cursor-pointer ${
                isListening
                  ? "bg-gradient-to-tr from-cyan-500 to-blue-600 text-white shadow-[0_0_40px_rgba(6,182,212,0.6)] border-2 border-white"
                  : isSpeaking
                  ? "bg-gradient-to-tr from-emerald-500 to-teal-600 text-white shadow-[0_0_40px_rgba(16,185,129,0.5)] border border-emerald-300"
                  : "bg-white/10 hover:bg-white/20 text-white/90 border border-white/20"
              }`}
            >
              {isListening ? (
                <Mic className="size-8 animate-pulse text-white" />
              ) : isSpeaking ? (
                <Volume2 className="size-8 text-white animate-bounce" />
              ) : isProcessing ? (
                <Loader2 className="size-8 text-cyan-300 animate-spin" />
              ) : (
                <Mic className="size-8 text-cyan-400" />
              )}
            </button>
          </div>

          {/* Status Label */}
          <div className="text-center mb-3">
            <span className="text-sm font-semibold tracking-wide text-white">
              {isListening
                ? currentLangConfig.listeningStatus
                : isSpeaking
                ? currentLangConfig.speakingStatus
                : isProcessing
                ? "⚡ Analyzing hardware catalog..."
                : currentLangConfig.tapToSpeak}
            </span>
            <p className="text-xs text-white/45 mt-0.5">
              {currentLangConfig.subtitleLabel}
            </p>
          </div>

          {/* Animated Waveform Bars */}
          <div className="flex items-center justify-center gap-1.5 h-12 w-full max-w-xs px-4 py-1.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
            {waveHeights.map((h, i) => (
              <div
                key={i}
                className={`w-1.5 rounded-full transition-all duration-100 ${
                  isSpeaking
                    ? "bg-gradient-to-t from-emerald-500 to-teal-300 shadow-[0_0_8px_rgba(16,185,129,0.6)]"
                    : isListening
                    ? "bg-gradient-to-t from-cyan-500 to-blue-400 shadow-[0_0_8px_rgba(6,182,212,0.6)]"
                    : "bg-white/20"
                }`}
                style={{ height: `${h}px` }}
              />
            ))}
          </div>

          {/* Live Subtitle / Interim Speech Transcript */}
          {userSpokenText && (
            <div className="mt-3 max-w-md rounded-xl bg-cyan-500/10 border border-cyan-500/30 px-3.5 py-1.5 text-xs text-cyan-300 font-mono text-center">
              &ldquo;{userSpokenText}&rdquo;
            </div>
          )}
        </div>

        {/* Conversational Speech Transcript History */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 max-h-[38vh]">
          {messages.map((m) => {
            const isUser = m.role === "user"
            return (
              <div
                key={m.id}
                className={`flex items-start gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
              >
                <div
                  className={`flex size-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                    isUser
                      ? "bg-blue-600 text-white"
                      : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                  }`}
                >
                  {isUser ? "You" : <Bot className="size-4" />}
                </div>

                <div
                  className={`max-w-[82%] rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed ${
                    isUser
                      ? "bg-blue-600 text-white rounded-tr-sm"
                      : "bg-white/8 text-white/90 border border-white/10 rounded-tl-sm backdrop-blur-sm"
                  }`}
                >
                  <p className="whitespace-pre-line">{m.text}</p>
                  <span className="block mt-1 text-[10px] opacity-40 font-mono text-right">
                    {m.timestamp}
                  </span>
                </div>
              </div>
            )
          })}
          <div ref={chatBottomRef} />
        </div>

        {/* Quick Voice Suggestion Pills for Current Language */}
        <div className="px-4 py-2 border-t border-white/10 bg-white/2 overflow-x-auto">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="text-[11px] font-mono text-white/40 flex items-center gap-1 shrink-0">
              <Sparkles className="size-3 text-cyan-400" />
              {currentLangConfig.tryAsking}
            </span>
            {currentLangConfig.sampleQuestions.map((q, idx) => (
              <button
                key={idx}
                onClick={() => handleQuery(q)}
                className="rounded-full border border-white/10 bg-white/5 hover:bg-cyan-500/20 hover:border-cyan-400/40 px-3 py-1 text-xs text-white/80 hover:text-white transition shrink-0 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Input & Dial Phone Fallback Bar */}
        <div className="p-4 border-t border-white/10 bg-white/4 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
          {/* Quick manual text input for quiet environments */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const input = (e.currentTarget.elements.namedItem("textQuery") as HTMLInputElement)?.value
              if (input) {
                handleQuery(input)
                ;(e.currentTarget.elements.namedItem("textQuery") as HTMLInputElement).value = ""
              }
            }}
            className="flex-1 flex items-center gap-2 min-w-[240px]"
          >
            <input
              name="textQuery"
              placeholder={currentLangConfig.inputPlaceholder}
              className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs text-white placeholder-white/35 outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/30 transition"
            />
            <button
              type="submit"
              className="rounded-xl bg-cyan-500 p-2.5 text-black hover:bg-cyan-400 transition cursor-pointer"
              title="Send"
            >
              <Send className="size-4" />
            </button>
          </form>

          {/* Direct Phone / WhatsApp Call Fallback */}
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hi Go RoBo, I would like to speak to an engineer regarding hardware components.")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 transition"
              title="WhatsApp Call"
            >
              <PhoneCall className="size-3.5" />
              <span>Direct Call</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
