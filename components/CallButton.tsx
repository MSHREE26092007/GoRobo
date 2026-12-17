"use client"

import { createPortal } from "react-dom"
import React, { useState, useEffect, useRef } from "react"
import {
  Phone,
  PhoneCall,
  PhoneOff,
  Volume2,
  VolumeX,
  ShieldCheck,
  X,
  Radio,
  Headphones,
  CheckCircle2,
  Lock,
  Sparkles,
  MessageCircle,
  AlertCircle,
  ExternalLink,
  Clock,
  Send,
  Loader2,
  Share2,
} from "lucide-react"
import { WHATSAPP_NUMBER, CONTACT_PHONE, CONTACT_EMAIL } from "@/lib/contact"


interface CallButtonProps {
  className?: string
  variant?: "primary" | "outline" | "compact" | "floating"
  topic?: string
}

// DTMF Frequencies for telephone keypad
const DTMF_FREQS: Record<string, [number, number]> = {
  "1": [697, 1209],
  "2": [697, 1336],
  "3": [697, 1477],
  "4": [770, 1209],
  "5": [770, 1336],
  "6": [770, 1477],
  "7": [852, 1209],
  "8": [852, 1336],
  "9": [852, 1477],
  "*": [941, 1209],
  "0": [941, 1336],
  "#": [941, 1477],
}

type TabMode = "whatsapp" | "direct" | "webrtc" | "callback"

export function CallButton({
  className = "",
  variant = "primary",
  topic = "Robotics & Hardware Inquiries",
}: CallButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<TabMode>("whatsapp")
  
  // Callback Form State
  const [cbName, setCbName] = useState("")
  const [cbPhone, setCbPhone] = useState("")
  const [cbNote, setCbNote] = useState("")
  const [cbSubmitting, setCbSubmitting] = useState(false)
  const [cbSuccess, setCbSuccess] = useState(false)
  const [cbError, setCbError] = useState<string | null>(null)

  // Browser Audio Handoff State
  const [webrtcRoomId, setWebrtcRoomId] = useState<string>("")
  const [micError, setMicError] = useState<string | null>(null)

  // Audio Context & Media references
  const audioCtxRef = useRef<AudioContext | null>(null)
  const ringGainRef = useRef<GainNode | null>(null)
  const timerRef = useRef<any>(null)
  const animFrameRef = useRef<any>(null)
  const isOpenRef = useRef(false)

  useEffect(() => {
    isOpenRef.current = isOpen
  }, [isOpen])

  useEffect(() => {
    return () => {
      isOpenRef.current = false
      if (timerRef.current) clearTimeout(timerRef.current)
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
    }
  }, [])

  // Initialize or get Web Audio Context
  const getAudioContext = () => {
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      audioCtxRef.current = new AudioCtx()
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume()
    }
    return audioCtxRef.current
  }

  // Play DTMF dual-tone
  const playDtmfTone = (digit: string) => {
    try {
      const freqs = DTMF_FREQS[digit]
      if (!freqs) return

      const ctx = getAudioContext()
      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      const gain = ctx.createGain()

      osc1.frequency.value = freqs[0]
      osc2.frequency.value = freqs[1]

      gain.gain.setValueAtTime(0.12, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16)

      osc1.connect(gain)
      osc2.connect(gain)
      gain.connect(ctx.destination)

      osc1.start()
      osc2.start()
      osc1.stop(ctx.currentTime + 0.16)
      osc2.stop(ctx.currentTime + 0.16)
    } catch (e) {
      console.warn("DTMF tone audio error:", e)
    }
  }

  // Ringing audio chime
  const startRingingSound = () => {
    try {
      const ctx = getAudioContext()
      const masterGain = ctx.createGain()
      masterGain.gain.setValueAtTime(0.1, ctx.currentTime)
      masterGain.connect(ctx.destination)
      ringGainRef.current = masterGain

      const osc1 = ctx.createOscillator()
      const osc2 = ctx.createOscillator()
      osc1.frequency.value = 440
      osc2.frequency.value = 480

      const ringGain = ctx.createGain()
      osc1.connect(ringGain)
      osc2.connect(ringGain)
      ringGain.connect(masterGain)

      const now = ctx.currentTime
      for (let i = 0; i < 4; i++) {
        const start = now + i * 3
        ringGain.gain.setValueAtTime(0, start)
        ringGain.gain.linearRampToValueAtTime(0.8, start + 0.1)
        ringGain.gain.setValueAtTime(0.8, start + 1.8)
        ringGain.gain.linearRampToValueAtTime(0, start + 2.0)
      }

      osc1.start(now)
      osc2.start(now)
      osc1.stop(now + 12)
      osc2.stop(now + 12)
    } catch (e) {}
  }

  const stopRingingSound = () => {
    try {
      if (ringGainRef.current) {
        ringGainRef.current.gain.linearRampToValueAtTime(0, audioCtxRef.current?.currentTime || 0)
        ringGainRef.current = null
      }
    } catch (e) {}
  }

  // Handle opening the modal
  const handleOpenModal = () => {
    setCbError(null)
    setMicError(null)
    setIsOpen(true)
    getAudioContext()
  }

  const [savingRoom,setSavingRoom]=useState(false)
  const [messageOnly,setMessageOnly]=useState(false)
  const [reference,setReference]=useState("")
  const handleStartBrowserCall = async () => {
    if(savingRoom)return
    setSavingRoom(true)
    setMicError(null)
    try{
      const res=await fetch("/api/support",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"Audio room",message:topic})})
      const data=await res.json()
      if(!res.ok||!data.room)throw Error()
      setWebrtcRoomId(data.room)
    }catch{setMicError("Could not request a room. Try again later or use WhatsApp.")}
    finally{setSavingRoom(false)}
  }
  const handleEndBrowserCall=()=>{setWebrtcRoomId("");setMicError(null)}
  const handleSubmitCallback=async(e:React.FormEvent)=>{
    e.preventDefault()
    if(cbSubmitting||!cbPhone.trim())return
    setCbSubmitting(true)
    setCbError(null)
    try{
      const res=await fetch("/api/support",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        kind:messageOnly?"Message":"Callback",name:cbName,phone:cbPhone,message:cbNote.trim()|| (messageOnly?"":topic)
      })})
      const data=await res.json()
      if(res.ok&&data.success){setReference(data.ref);setCbSuccess(true)}
      else setCbError(data.error||"Unable to save your request. Please try again.")
    }catch{setCbError("Unable to confirm your request. Please check your connection.")}
    finally{setCbSubmitting(false)}
  }

  // WhatsApp link generator with pre-filled message
  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Hello Go RoBo! I would like to speak with a technical support specialist regarding: ${topic}.\n\nPlease connect with me.`
  )}`

  return (
    <>
      {/* Trigger Button Variants */}
      {variant === "floating" ? (
        <button
          onClick={handleOpenModal}
          className={`group flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/30 transition-all hover:bg-emerald-500 hover:shadow-emerald-600/50 hover:scale-105 active:scale-95 ${className}`}
          title="Instant Voice & WhatsApp Support (100% Free)"
          aria-label="Call Support"
        >
          <PhoneCall className="h-4 w-4 animate-pulse" />
          <span>Call Support</span>
          <span className="rounded bg-emerald-700/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
            Free
          </span>
        </button>
      ) : variant === "compact" ? (
        <button
          onClick={handleOpenModal}
          className={`flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-400 hover:bg-emerald-500/20 transition-all ${className}`}
          title="Instant Voice & WhatsApp Support (100% Free)"
        >
          <Phone className="h-3.5 w-3.5 text-emerald-400" />
          <span>Call Support</span>
        </button>
      ) : variant === "outline" ? (
        <button
          onClick={handleOpenModal}
          className={`flex items-center justify-center gap-2 rounded-xl border border-border bg-card/60 px-4 py-2.5 text-sm font-medium text-foreground backdrop-blur-sm transition-all hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-400 ${className}`}
        >
          <Headphones className="h-4 w-4 text-emerald-400" />
          <span>Call Support</span>
          <span className="text-[10px] text-muted-foreground">(100% Free)</span>
        </button>
      ) : (
        <button
          onClick={handleOpenModal}
          className={`flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-emerald-900/20 transition-all hover:from-emerald-500 hover:to-teal-500 hover:shadow-emerald-900/40 active:scale-98 ${className}`}
        >
          <PhoneCall className="h-4 w-4" />
          <span>Call Support</span>
        </button>
      )}

      {/* Modern Multi-Channel Support & Call Modal */}
      {isOpen && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain rounded-3xl border border-emerald-500/30 bg-slate-900/95 p-6 text-white shadow-2xl shadow-emerald-500/10">
            {/* Ambient Background Glow */}
            <div className="absolute -top-24 -left-24 h-48 w-48 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-teal-500/20 blur-3xl pointer-events-none" />

            {/* Close Button */}
            <button
              onClick={() => {
                handleEndBrowserCall()
                setIsOpen(false)
              }}
              className="absolute top-4 right-4 rounded-full p-2 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Top Shield Header */}
            <div className="mb-3 flex items-center justify-center">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-950/70 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>100% Free Live Support &bull; Zero Carrier Charges</span>
              </div>
            </div>

            {/* Modal Heading */}
            <div className="text-center mb-4">
              <h3 className="text-lg font-bold text-white flex items-center justify-center gap-2">
                <Headphones className="h-5 w-5 text-emerald-400" />
                <span>Go RoBo Support Desk</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Hardware, components, project quotes &amp; delivery assistance
              </p>
            </div>

            {/* Tabs for Free Contact Channels */}
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-800/90 p-1 border border-slate-700/60 text-[11px] font-semibold mb-4">
              <button
                onClick={() => setActiveTab("whatsapp")}
                className={`rounded-lg py-2 transition-all flex flex-col items-center gap-1 ${
                  activeTab === "whatsapp"
                    ? "bg-emerald-600 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp</span>
              </button>

              <button
                onClick={() => setActiveTab("direct")}
                className={`rounded-lg py-2 transition-all flex flex-col items-center gap-1 ${
                  activeTab === "direct"
                    ? "bg-emerald-600 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Phone className="h-4 w-4" />
                <span>Direct Call</span>
              </button>

              <button
                onClick={() => setActiveTab("webrtc")}
                className={`rounded-lg py-2 transition-all flex flex-col items-center gap-1 ${
                  activeTab === "webrtc"
                    ? "bg-emerald-600 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Sparkles className="h-4 w-4" />
                <span>Browser</span>
              </button>

              <button
                onClick={() => setActiveTab("callback")}
                className={`rounded-lg py-2 transition-all flex flex-col items-center gap-1 ${
                  activeTab === "callback"
                    ? "bg-emerald-600 text-white shadow"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>Callback</span>
              </button>
            </div>

            {/* TAB 1: WHATSAPP VOICE & CHAT (RECOMMENDED - 100% FREE) */}
            {activeTab === "whatsapp" && (
              <div className="space-y-4 rounded-2xl bg-slate-800/50 p-4 border border-slate-700/50">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    <MessageCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Instant WhatsApp Voice &amp; Chat</h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      The fastest &amp; most reliable way to connect. One tap opens WhatsApp with our engineering desk.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/20 p-3 text-xs text-emerald-200/90 space-y-1">
                  <div className="flex items-center gap-2 font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span>Free HD Voice Calls &bull; Instant Answers</span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Tap the green button below to chat or click the <strong>Phone Call</strong> icon inside WhatsApp for instant HD voice.
                  </p>
                </div>

                <div className="text-xs text-slate-400 bg-slate-900/60 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-500 block text-[10px] uppercase font-semibold">Support Desk Line:</span>
                  <span className="font-mono text-emerald-400 font-bold text-sm">{CONTACT_PHONE}</span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">Chennai, Tamil Nadu &bull; Mon - Sat, 9 AM - 8 PM</span>
                </div>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#20ba59] py-3 font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition-all active:scale-98 text-sm"
                >
                  <MessageCircle className="h-4 w-4 fill-slate-950" />
                  <span>Open WhatsApp Call &amp; Chat Now</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}

            {/* TAB 2: DIRECT PHONE CALL (1-CLICK NATIVE DIAL) */}
            {activeTab === "direct" && (
              <div className="space-y-4 rounded-2xl bg-slate-800/50 p-4 border border-slate-700/50">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
                    <Phone className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Direct Mobile Phone Call</h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Dial our senior hardware support desk directly from your mobile or desktop phone app.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-900/80 p-4 border border-slate-700/80 text-center">
                  <span className="text-[11px] text-slate-400 font-medium block">Official Go RoBo Support Number</span>
                  <span className="font-mono text-xl font-black text-emerald-400 tracking-wider block mt-1">
                    {CONTACT_PHONE}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Working Hours: <strong>9:00 AM &ndash; 8:00 PM IST</strong> (Mon &ndash; Sat)
                  </p>
                </div>

                <a
                  href={`tel:${CONTACT_PHONE.replace(/\s+/g, "")}`}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 py-3 font-semibold text-white shadow-lg shadow-blue-600/30 transition-all active:scale-98 text-sm"
                >
                  <PhoneCall className="h-4 w-4" />
                  <span>Call {CONTACT_PHONE}</span>
                </a>

                <div className="text-center">
                  <button
                    onClick={() => setActiveTab("callback")}
                    className="text-xs text-emerald-400 hover:underline"
                  >
                    Can&apos;t call right now? Request a Free Callback &rarr;
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: BROWSER AUDIO ROOM HANDOFF (TRUTHFUL STANDBY LINK) */}
            {activeTab === "webrtc" && (
              <div className="space-y-4 rounded-2xl bg-slate-800/50 p-4 border border-slate-700/50">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Request a Jitsi audio call</h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Request a room and share its link with support. Open Jitsi to join and allow microphone access there.
                    </p>
                  </div>
                </div>

                {micError && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-950/60 p-3 text-xs text-amber-200">
                    {micError}
                  </div>
                )}

                {!webrtcRoomId ? (
                  <button
                    type="button"
                    disabled={savingRoom} onClick={handleStartBrowserCall}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-500 py-3 font-semibold text-white shadow-lg shadow-purple-600/30 transition-all active:scale-98 text-sm cursor-pointer"
                  >
                    <PhoneCall className="h-4 w-4" />
                    <span>{savingRoom?"Sending...":"Request audio room"}</span>
                  </button>
                ) : (
                  <div className="space-y-3 rounded-xl border border-purple-500/35 bg-slate-900/90 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-purple-300">
                        Request saved
                      </span>
                      {/* Microphone permissions are handled in Jitsi. */}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Open Jitsi and wait for support to join. A moderator may need to sign in. If nobody is available, request a callback.
                    </p>
                    <p className="rounded-lg bg-black/40 px-2.5 py-1.5 font-mono text-[11px] text-emerald-300 break-all">
                      Room ID: {webrtcRoomId}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`https://meet.jit.si/${webrtcRoomId}#config.startWithVideoMuted=true`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 px-3 py-2 font-semibold text-white transition"
                      >
                        <span>Open Audio Room</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={handleEndBrowserCall}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 font-medium text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                      >
                        <PhoneOff className="h-3.5 w-3.5" />
                        <span>Close link</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: REQUEST A FREE CALLBACK */}
            {activeTab === "callback" && (
              <div className="space-y-3 rounded-2xl bg-slate-800/50 p-4 border border-slate-700/50">
                <div className="flex items-start gap-3 mb-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Request a Free Callback</h4>
                    <p className="text-xs text-slate-400">
                      Request a callback or leave a message for our support team.
                    </p>
                  </div>
                </div>

                {cbSuccess ? (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/70 p-4 text-center space-y-2">
                    <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
                    <h5 className="font-bold text-white text-sm">{messageOnly?"Message received":"Callback requested"}</h5>
                    <p className="text-xs text-emerald-200/90 leading-relaxed">
                      Saved in our support inbox. Reference <strong>{reference}</strong>.
                    </p>
                    <button
                      onClick={() => {
                        setCbSuccess(false)
                        setCbError(null)
                        setCbPhone("")
                        setCbNote("")
                      }}
                      className="mt-2 text-xs text-emerald-400 hover:underline"
                    >
                      Submit another request
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitCallback} className="space-y-2.5 text-xs">
                    <label className="flex gap-2 text-xs text-white"><input type="checkbox" disabled={cbSubmitting} checked={messageOnly} onChange={e=>setMessageOnly(e.target.checked)}/>Send a message without requesting a call</label>
                    {cbError && (
                      <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs text-rose-200 space-y-2">
                        <p>{cbError}</p>
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-semibold text-emerald-300 hover:underline"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Connect on WhatsApp Instead</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                    <div>
                      <label className="block text-slate-300 mb-1 font-medium">Your Name (Optional)</label>
                      <input
                        type="text"
                        value={cbName}
                        onChange={(e) => setCbName(e.target.value)}
                        placeholder="e.g. Alex"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 mb-1 font-medium">Your Mobile Number *</label>
                      <input
                        type="tel"
                        required
                        value={cbPhone}
                        onChange={(e) => setCbPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-300 mb-1 font-medium">What do you need help with?</label>
                      <input
                        type="text"
                        required={messageOnly} maxLength={2000} value={cbNote}
                        onChange={(e) => setCbNote(e.target.value)}
                        placeholder="e.g. ESP32 board stock, Buzz delivery time, or bill"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={cbSubmitting || !cbPhone.trim()}
                      className={`w-full mt-2 flex items-center justify-center gap-2 rounded-xl py-2.5 font-semibold text-white shadow-lg transition-all active:scale-98 ${
                        cbPhone.trim() && !cbSubmitting
                          ? "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30"
                          : "bg-slate-700 text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      {cbSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Dispatching Request...</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          <span>{messageOnly?"Send message":"Request Free Callback"}</span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Bottom Guarantee */}
            <div className="mt-3 text-center text-[10px] text-slate-500 flex items-center justify-center gap-1.5">
              <Lock className="h-3 w-3 text-emerald-400" />
              <span>Go RoBo Direct Line: {CONTACT_PHONE} &bull; <a className="underline" href={"mailto:"+CONTACT_EMAIL}>{CONTACT_EMAIL}</a></span>
            </div>
          </div>
        </div>, document.body
      )}
    </>
  )
}
