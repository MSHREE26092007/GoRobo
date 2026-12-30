"use client"

import React, { useState, useRef, useEffect } from "react"
import { usePathname } from "next/navigation"
import {
  MessageSquare,
  X,
  Minimize2,
  Send,
  Bot,
  User,
  Sparkles,
  Mail,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronRight,
  Headphones,
  Calculator,
  ExternalLink,
  Copy,
  Check,
  Mic,
} from "lucide-react"
import { DesktopShortcut } from "./desktop-shortcut"
import { MobileShortcuts } from "./mobile-shortcuts"
import { useVoiceAgent } from "@/components/voice/VoiceAgentContext"
import { CallButton } from "@/components/CallButton"
import { useAuth } from "@/components/auth-context"
import { usesEdgeTabs } from "@/lib/edge-tabs"
import type { ProjectEstimate } from "@/lib/project-estimate"

interface QuotationItem {
  rawQuery: string
  productName: string
  category: string
  quantity: number
  unitPrice: number
  lineTotal: number
  confidence: number
  note?: string
}

interface QuotationData {
  id: string
  createdAt: string
  customerName?: string
  customerEmail?: string
  rawInput: string
  items: QuotationItem[]
  subtotal: number
  discountPercent: number
  discountAmount: number
  shipping: number
  shippingType: string
  grandTotal: number
  validUntil: string
  notes: string[]
  emailSent?: boolean
  emailRecipient?: string
}

interface Message {
  id: string
  role: "user" | "assistant" | "system"
  content: string
  timestamp: string
  isEmailTrigger?: boolean
  isQuotation?: boolean
  quotation?: QuotationData
  isProjectEstimate?: boolean
  projectEstimate?: ProjectEstimate
}

type ActiveView = "chat" | "email" | "quote"

export function ChatBotWidget() {
  const { openAuthModal } = useAuth()
  const { openVoiceAgent } = useVoiceAgent()
  const pathname = usePathname()
  const edgeTab = usesEdgeTabs(pathname)
  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [activeView, setActiveView] = useState<ActiveView>("chat")
  const [inputMessage, setInputMessage] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  // Inquiry Form State
  const [leadName, setLeadName] = useState("")
  const [leadEmail, setLeadEmail] = useState("")
  const [leadPhone, setLeadPhone] = useState("")
  const [leadNote, setLeadNote] = useState("")
  const [isSendingEmail, setIsSendingEmail] = useState(false)
  const [emailStatus, setEmailStatus] = useState<{ success?: boolean; message?: string } | null>(null)

  // Quick Quote Form State
  const [quoteInput, setQuoteInput] = useState("")
  const [quoteCustomerName, setQuoteCustomerName] = useState("")
  const [quoteCustomerEmail, setQuoteCustomerEmail] = useState("")
  const [isCalculatingQuote, setIsCalculatingQuote] = useState(false)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [copiedQuoteId, setCopiedQuoteId] = useState<string | null>(null)

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome-1",
      role: "assistant",
      content:
        "Hello! I am the **Go RoBo AI Assistant & Quotation Engine** 🤖\n\nI can:\n• **Fetch live component prices & calculate instant quotations** — even if part names are mistyped!\n• **Email your parts list to goroboservices@gmail.com** automatically\n• Answer specs on ESP32, Arduino, Sensors, Motors & ⚡ Buzz Express Delivery.\n\nType your component list below or click **'⚡ Quote Calculator'** to begin!",
      timestamp: "Just now",
    },
  ])

  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    if (isOpen && !isMinimized && activeView === "chat") {
      scrollToBottom()
    }
  }, [messages, isOpen, isMinimized, activeView])

  const suggestedQuestions = [
    "🌱 Arduino Smart Automated Garden",
    "🚁 Autonomous GPS Quadcopter Drone",
    "⚡ Quote: 2 ardunio uno, 3 esp 32, 5 ultrasonic, 2 l298n",
    "What is ⚡ Buzz Delivery?",
  ]

  const handleSendMessage = async (textToSend?: string) => {
    const text = textToSend || inputMessage
    if (!text.trim() || isLoading) return

    const userMsg: Message = {
      id: `usr_${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    }

    setMessages((prev) => [...prev, userMsg])
    if (!textToSend) setInputMessage("")
    setIsLoading(true)

    try {
      const history = messages
        .filter((m) => (m.role === "user" || m.role === "assistant") && m.content.trim().length > 0)
        .concat(userMsg)
        .slice(-20)
        .map((m) => ({
          role: m.role,
          content: m.content.slice(0, m.role === "user" ? 1500 : 6000),
        }))

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ messages: history }),
      })

      const data = await res.json()

      if (res.status === 401 || data?.requireAuth) {
        openAuthModal()
        setMessages((prev) => [
          ...prev,
          {
            id: `ai_auth_${Date.now()}`,
            role: "assistant",
            content:
              "Please sign in with Google or Phone OTP to unlock the live AI Assistant & Project Estimator (helps keep AI tools free from automated bots).",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ])
        return
      }

      if (data.role && data.content) {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            role: "assistant",
            content: data.content,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            isQuotation: data.isQuotation,
            quotation: data.quotation,
            isProjectEstimate: data.isProjectEstimate,
            projectEstimate: data.projectEstimate,
          },
        ])
      } else {
        throw new Error(data.error || "Failed to parse reply")
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai_err_${Date.now()}`,
          role: "assistant",
          content:
            "I experienced a momentary connection glitch. You can click **'Send Inquiry Email'** below or **'Call Support'** to speak with our hardware engineers immediately.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  // Handle dedicated Quote Submission
  const handleCalculateQuote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quoteInput.trim()) return

    setIsCalculatingQuote(true)
    setQuoteError(null)

    const userMsg: Message = {
      id: `usr_quote_${Date.now()}`,
      role: "user",
      content: `Please calculate quotation for: ${quoteInput}`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    }

    setMessages((prev) => [...prev, userMsg])
    setActiveView("chat")

    try {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: quoteInput,
          customerName: quoteCustomerName || "Customer",
          customerEmail: quoteCustomerEmail || "",
        }),
      })

      const data = await res.json()

      if (data.success && data.quotation) {
        setMessages((prev) => [
          ...prev,
          {
            id: `quote_${Date.now()}`,
            role: "assistant",
            content: data.formattedMarkdown,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            isQuotation: true,
            quotation: data.quotation,
          },
        ])
        setQuoteInput("")
      } else {
        throw new Error(data.error || "Could not calculate quotation")
      }
    } catch (err: any) {
      setQuoteError(err.message || "Failed to generate quotation")
      setMessages((prev) => [
        ...prev,
        {
          id: `quote_err_${Date.now()}`,
          role: "assistant",
          content: `⚠️ Could not calculate quote: ${err.message || "Please check your component list and try again."}`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ])
    } finally {
      setIsCalculatingQuote(false)
    }
  }

  // Handle email inquiry dispatch to admin
  const handleSendLeadEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!leadEmail || !leadNote) return

    setIsSendingEmail(true)
    setEmailStatus(null)

    try {
      const res = await fetch("/api/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: leadName || "Anonymous Customer",
          customerEmail: leadEmail,
          customerPhone: leadPhone,
          message: leadNote,
          subject: `Chat Inquiry from ${leadName || leadEmail}`,
          source: "Go RoBo Floating AI Chat Widget",
        }),
      })

      const result = await res.json()
      if (result.success) {
        setEmailStatus({
          success: true,
          message: result.message || "Email notification dispatched to Go RoBo admin!",
        })

        setMessages((prev) => [
          ...prev,
          {
            id: `email_sent_${Date.now()}`,
            role: "system",
            content: `**Inquiry received.** Our engineering team can reply to your email.`,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            isEmailTrigger: true,
          },
        ])

        setTimeout(() => {
          setActiveView("chat")
          setLeadNote("")
        }, 2200)
      } else {
        throw new Error(result.error || "Failed to deliver email")
      }
    } catch (err: any) {
      setEmailStatus({
        success: false,
        message: err.message || "Failed to send email. Please try calling support.",
      })
    } finally {
      setIsSendingEmail(false)
    }
  }

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text)
    setCopiedQuoteId(id)
    setTimeout(() => setCopiedQuoteId(null), 2000)
  }

  return (
    <>
      {(!isOpen || isMinimized) && (
        <MobileShortcuts
          key={pathname}
          compact={edgeTab || pathname === "/arduino"}
          onChat={() => {
            setIsOpen(true)
            setIsMinimized(false)
          }}
        />
      )}
      {/* Desktop launcher */}
      {(!isOpen || isMinimized) && (
        <DesktopShortcut name="chat">
          <button
            type="button"
            data-default-tab={edgeTab ? "" : undefined}
            title="AI chat · Drag to move or dock at an edge · Home to reset"
            onClick={() => {
              setIsOpen(true)
              setIsMinimized(false)
            }}
            className={`relative flex h-12 items-center justify-center bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xl shadow-blue-500/25 ${
              edgeTab
                ? "group rounded-l-2xl px-1.5"
                : "w-12 md:w-auto md:gap-2 md:px-3.5 rounded-full transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-blue-500/40 active:scale-95"
            }`}
            aria-label={isMinimized ? "Maximize chat" : "Open Go RoBo AI Assistant"}
          >
            <Bot className={edgeTab ? "h-5 w-5 shrink-0" : "h-6 w-6"} />
            <span
              data-shortcut-label=""
              className={`max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold transition-all duration-300 ${
                edgeTab
                  ? "group-hover:max-w-48 group-hover:px-2 group-focus-visible:max-w-48 group-focus-visible:px-2 motion-reduce:transition-none"
                  : "group-hover:max-w-xs md:max-w-xs"
              }`}
            >
              {isMinimized ? "Resume chat" : "Ask AI & Get Quote"}
            </span>
            {!edgeTab && (
              <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-emerald-500"></span>
              </span>
            )}
          </button>
        </DesktopShortcut>
      )}

      {/* Main Chatbot Floating Window */}
      {isOpen && !isMinimized && (
        <div
          className="fixed right-4 bottom-20 z-50 flex flex-col rounded-2xl border border-border bg-card shadow-2xl transition-all duration-300 sm:right-6 md:bottom-6 h-[620px] max-h-[75vh] md:max-h-[85vh] w-[calc(100vw-2rem)] sm:w-[440px]"
          role="dialog"
          aria-modal="true"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 p-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
                <Bot className="h-5 w-5 text-white" />
              </div>
              <div>
                <h3 className="text-sm font-bold leading-tight flex items-center gap-1.5">
                  <span>Go RoBo Assistant</span>
                  <span className="rounded-full bg-emerald-400/20 px-1.5 py-0.2 text-[9px] font-semibold text-emerald-200 border border-emerald-400/30">
                    Online
                  </span>
                </h3>
                <p className="text-[11px] text-blue-100 opacity-90">
                  Live Calculator &amp; Hardware Support
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setIsMinimized(true)}
                className="rounded-lg p-1.5 hover:bg-white/10 transition-colors"
                aria-label="Minimize chat"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 hover:bg-white/10 transition-colors"
                aria-label="Close chat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

              {/* Top Navigation Tabs */}
              <div className="flex items-center justify-between border-b border-border/60 bg-muted/30 px-2 py-1.5 text-xs">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setActiveView("chat")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      activeView === "chat"
                        ? "bg-blue-600 text-white"
                        : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    💬 Chat
                  </button>
                  <button
                    onClick={() => setActiveView("quote")}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      activeView === "quote"
                        ? "bg-blue-600 text-white shadow-sm"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20"
                    }`}
                  >
                    <Calculator className="h-3 w-3" />
                    <span>⚡ Quick Quote</span>
                  </button>
                  <button
                    onClick={() => setActiveView("email")}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      activeView === "email"
                        ? "bg-blue-600 text-white shadow-sm"
                        : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    <Mail className="h-3 w-3" />
                    <span>Inquiry</span>
                  </button>
                </div>

                <div className="shrink-0 flex items-center gap-1.5">
                  <button
                    onClick={() => openVoiceAgent()}
                    className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/50 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-500 hover:bg-cyan-500/20 transition-colors cursor-pointer"
                    title="Talk to Live AI Voice Agent"
                  >
                    <Mic className="h-3 w-3 animate-pulse text-cyan-400" />
                    <span>Voice</span>
                  </button>
                  <CallButton
                    variant="compact"
                    className="!py-1 !px-2 !text-[11px]"
                  />
                </div>
              </div>

              {/* VIEW 1: Dedicated Quick Quote Calculator */}
              {activeView === "quote" && (
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-muted-foreground">
                    <p className="font-semibold text-foreground mb-1 flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                      <Calculator className="h-4 w-4 text-amber-600" />
                      <span>Instant Quotation &amp; Typo-Tolerant Matcher</span>
                    </p>
                    Paste any component list (e.g. <em>&quot;2 ardunio uno, 3 esp 32, 5 ultrasonic senser, 2 l298n moter driver&quot;</em>). Even with typos, our engine finds the exact catalog SKUs, calculates the 2% discount + shipping, and emails the complete quotation directly to <strong>goroboservices@gmail.com</strong>!
                  </div>

                  <form onSubmit={handleCalculateQuote} className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-foreground mb-1">
                        Component List / Bill of Materials (Required)
                      </label>
                      <textarea
                        required
                        rows={4}
                        value={quoteInput}
                        onChange={(e) => setQuoteInput(e.target.value)}
                        placeholder="e.g.&#10;2 ardunio uno&#10;3 esp 32&#10;5 ultrasonic sensers&#10;2 l298n moter drivers&#10;4 sg 90 servos"
                        className="w-full rounded-lg border border-border bg-card p-2.5 font-mono text-[11px] text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none leading-relaxed"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-medium text-foreground mb-1">Your Name</label>
                        <input
                          type="text"
                          value={quoteCustomerName}
                          onChange={(e) => setQuoteCustomerName(e.target.value)}
                          placeholder="e.g. Priya Sharma"
                          className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-foreground mb-1">Your Email (Optional)</label>
                        <input
                          type="email"
                          value={quoteCustomerEmail}
                          onChange={(e) => setQuoteCustomerEmail(e.target.value)}
                          placeholder="you@domain.com"
                          className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                        />
                      </div>
                    </div>

                    {quoteError && (
                      <div className="flex items-start gap-1.5 rounded-lg p-2 text-xs bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{quoteError}</span>
                      </div>
                    )}

                    <div className="pt-1 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveView("chat")}
                        className="w-1/3 rounded-lg border border-border bg-card py-2 text-center font-medium text-muted-foreground hover:bg-muted"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isCalculatingQuote || !quoteInput.trim()}
                        className="w-2/3 flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2 text-center font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors shadow-md shadow-blue-500/20"
                      >
                        {isCalculatingQuote ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Calculating &amp; Dispatching...</span>
                          </>
                        ) : (
                          <>
                            <Calculator className="h-3.5 w-3.5" />
                            <span>Calculate &amp; Send to Go RoBo</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* VIEW 2: Email Inquiry Form */}
              {activeView === "email" && (
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-xs text-muted-foreground">
                    <p className="font-semibold text-foreground mb-1 flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-blue-500" />
                      <span>Instant Admin Notification</span>
                    </p>
                    A clean HTML summary will be dispatched directly to <strong>goroboservices@gmail.com</strong>.
                  </div>

                  <form onSubmit={handleSendLeadEmail} className="space-y-3 text-xs">
                    <div>
                      <label className="block font-medium text-foreground mb-1">Your Name</label>
                      <input
                        type="text"
                        value={leadName}
                        onChange={(e) => setLeadName(e.target.value)}
                        placeholder="e.g. Alex Johnson"
                        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                    </div>

                    <div>
                      <label className="block font-medium text-foreground mb-1">Your Email (Required)</label>
                      <input
                        type="email"
                        required
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                        placeholder="you@domain.com"
                        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                    </div>

                    <div>
                      <label className="block font-medium text-foreground mb-1">Phone Number (Optional)</label>
                      <input
                        type="tel"
                        value={leadPhone}
                        onChange={(e) => setLeadPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                    </div>

                    <div>
                      <label className="block font-medium text-foreground mb-1">Inquiry / Project Details (Required)</label>
                      <textarea
                        required
                        rows={3}
                        value={leadNote}
                        onChange={(e) => setLeadNote(e.target.value)}
                        placeholder="Tell us what components you need or project specifications..."
                        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-none"
                      />
                    </div>

                    {emailStatus && (
                      <div
                        className={`flex items-start gap-2 rounded-lg p-2.5 text-xs ${
                          emailStatus.success
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                            : "bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20"
                        }`}
                      >
                        {emailStatus.success ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        )}
                        <span>{emailStatus.message}</span>
                      </div>
                    )}

                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveView("chat")}
                        className="w-1/3 rounded-lg border border-border bg-card py-2 text-center font-medium text-muted-foreground hover:bg-muted"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSendingEmail}
                        className="w-2/3 flex items-center justify-center gap-2 rounded-lg bg-blue-600 py-2 text-center font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                      >
                        {isSendingEmail ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Sending Dispatch...</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            <span>Dispatch to Admin</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* VIEW 3: Standard Chat with Quotation Cards */}
              {activeView === "chat" && (
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex gap-2.5 ${
                        m.role === "user" ? "justify-end" : "justify-start"
                      }`}
                    >
                      {m.role !== "user" && (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 mt-0.5">
                          <Bot className="h-4 w-4" />
                        </div>
                      )}

                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                          m.role === "user"
                            ? "bg-blue-600 text-white rounded-tr-none"
                            : m.isEmailTrigger
                            ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-950 dark:text-emerald-200"
                            : "bg-muted/70 text-foreground border border-border/50 rounded-tl-none"
                        }`}
                      >
                        {/* Interactive Project Estimate Card */}
                        {m.projectEstimate ? (
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between border-b border-border/60 pb-2">
                              <div className="flex items-center gap-1.5">
                                <Sparkles className="h-4 w-4 text-violet-500" />
                                <span className="font-bold text-xs text-foreground truncate max-w-[200px]">
                                  {m.projectEstimate.projectTitle}
                                </span>
                              </div>
                              <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                                m.projectEstimate.complexity === "Beginner"
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : m.projectEstimate.complexity === "Advanced"
                                  ? "bg-red-500/10 text-red-600 dark:text-red-400"
                                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              }`}>
                                {m.projectEstimate.complexity}
                              </span>
                            </div>

                            {/* Concept 3D Image Preview */}
                            {m.projectEstimate.imageUrl && (
                              <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-950 border border-border/60 group">
                                <img
                                  src={m.projectEstimate.imageUrl}
                                  alt={m.projectEstimate.projectTitle}
                                  className="h-full w-full object-contain p-1"
                                />
                                <div className="absolute top-2 right-2 rounded-md bg-black/70 backdrop-blur-md px-1.5 py-0.5 text-[9px] font-semibold text-cyan-300 border border-white/10">
                                  {m.projectEstimate.imageSource?.startsWith("gemini")
                                    ? "✨ Gemini Render"
                                    : "Realistic 3D Concept"}
                                </div>
                              </div>
                            )}

                            {/* Description */}
                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                              {m.projectEstimate.description}
                            </p>

                            {/* Build Time & Component Count */}
                            <div className="flex items-center justify-between text-[10px] text-muted-foreground bg-muted/40 rounded-lg px-2 py-1">
                              <span>⏱️ {m.projectEstimate.estimatedBuildTime} build time</span>
                              <span>📦 {m.projectEstimate.components.length} components</span>
                            </div>

                            {/* Components List */}
                            <div className="space-y-1 divide-y divide-border/30 max-h-44 overflow-y-auto pr-1">
                              {m.projectEstimate.components.map((c: any, idx: number) => (
                                <div key={idx} className="pt-1 first:pt-0 flex justify-between items-start text-[11px]">
                                  <div className="pr-2">
                                    <span className="font-semibold text-foreground">
                                      {c.qty}x {c.name}
                                    </span>
                                    {c.notes && (
                                      <span className="block text-[9px] text-muted-foreground">
                                        {c.notes}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-right shrink-0">
                                    <span className="font-bold text-foreground">
                                      ₹{c.subtotal.toLocaleString("en-IN")}
                                    </span>
                                    <span className="block text-[9px] text-muted-foreground">
                                      ₹{c.estimatedPriceINR}/pc
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>

                            {/* Total Cost in INR */}
                            <div className="rounded-lg bg-card/80 border border-border/50 p-2 text-[11px] flex justify-between items-center font-bold">
                              <span className="text-foreground">Total Project Estimate:</span>
                              <span className="text-blue-600 dark:text-blue-400 text-sm">
                                ₹{m.projectEstimate.totalEstimateINR.toLocaleString("en-IN")}
                              </span>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              <a
                                href={`https://wa.me/919150474495?text=${encodeURIComponent(
                                  `Hi Go RoBo, I received an AI Project Estimate for "${m.projectEstimate.projectTitle}" (Estimated Cost: ₹${m.projectEstimate.totalEstimateINR}). Can I order the components?`
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 py-1.5 px-2 text-[10px] font-bold text-white transition-colors"
                              >
                                <span>WhatsApp Order</span>
                              </a>

                              <a
                                href={`/estimate?q=${encodeURIComponent(m.projectEstimate.projectTitle)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1 rounded-lg border border-border bg-card hover:bg-muted py-1.5 px-2 text-[10px] font-medium text-foreground transition-colors"
                              >
                                <ExternalLink className="h-3 w-3 text-blue-500" />
                                <span>Full Estimator</span>
                              </a>

                              <button
                                onClick={() => copyToClipboard(
                                  `${m.projectEstimate?.projectTitle}\nTotal Estimate: ₹${m.projectEstimate?.totalEstimateINR}\n\nComponents:\n` +
                                  m.projectEstimate?.components.map((c: any) => `• ${c.qty}x ${c.name} - ₹${c.subtotal}`).join("\n"),
                                  m.id
                                )}
                                className="inline-flex items-center justify-center gap-1 rounded-lg border border-border bg-card hover:bg-muted py-1.5 px-2 text-[10px] font-medium text-foreground transition-colors"
                              >
                                {copiedQuoteId === m.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-500" />
                                    <span>Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Copy Parts</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        ) : m.quotation ? (
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between border-b border-border/60 pb-2">
                              <div className="flex items-center gap-1.5">
                                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[10px] font-black text-white">
                                  ✓
                                </span>
                                <span className="font-bold text-xs text-foreground">
                                  Quotation {m.quotation.id}
                                </span>
                              </div>
                              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                ✉️ Sent to goroboservices@gmail.com
                              </span>
                            </div>

                            {/* Itemized Table */}
                            <div className="space-y-1.5 divide-y divide-border/30">
                              {m.quotation.items.map((it, idx) => (
                                <div key={idx} className="pt-1.5 first:pt-0 flex justify-between items-start text-[11px]">
                                  <div className="pr-2">
                                    <span className="font-semibold text-foreground">
                                      {it.quantity}x {it.productName}
                                    </span>
                                    {it.rawQuery && (
                                      <span className="block text-[9px] text-muted-foreground">
                                        Input: &quot;{it.rawQuery}&quot; · Match {it.confidence}%
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-right shrink-0">
                                    <span className="font-bold text-foreground">
                                      ₹{it.lineTotal.toLocaleString("en-IN")}
                                    </span>
                                    <span className="block text-[9px] text-muted-foreground">
                                      ₹{it.unitPrice}/pc
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>

                            {/* Financial Summary */}
                            <div className="rounded-lg bg-card/80 border border-border/50 p-2 text-[11px] space-y-1">
                              <div className="flex justify-between text-muted-foreground">
                                <span>Subtotal ({m.quotation.items.length} items):</span>
                                <span>₹{m.quotation.subtotal.toLocaleString("en-IN")}</span>
                              </div>
                              <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                                <span>Promotional Discount (2%):</span>
                                <span>-₹{m.quotation.discountAmount.toLocaleString("en-IN")}</span>
                              </div>
                              <div className="flex justify-between text-muted-foreground">
                                <span>Delivery:</span>
                                <span>{m.quotation.shipping === 0 ? "FREE Standard Courier" : `₹${m.quotation.shipping} (Flat)`}</span>
                              </div>
                              <div className="flex justify-between border-t border-border/60 pt-1 font-bold text-xs text-foreground">
                                <span>Estimated Grand Total:</span>
                                <span className="text-blue-600 dark:text-blue-400">
                                  ₹{m.quotation.grandTotal.toLocaleString("en-IN")}
                                </span>
                              </div>
                            </div>

                            {/* Action Row */}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              <a
                                href={`https://wa.me/919150474495?text=${encodeURIComponent(
                                  `Hi Go RoBo, I received Quotation #${m.quotation.id} for ₹${m.quotation.grandTotal} (${m.quotation.items.map((i) => `${i.quantity}x ${i.productName}`).join(", ")}). I would like to confirm and place this order.`
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 py-1.5 px-2 text-[10px] font-bold text-white transition-colors"
                              >
                                <span>Order on WhatsApp</span>
                              </a>

                              <button
                                onClick={() => copyToClipboard(m.content, m.quotation?.id || "")}
                                className="inline-flex items-center justify-center gap-1 rounded-lg border border-border bg-card hover:bg-muted py-1.5 px-2 text-[10px] font-medium text-foreground transition-colors"
                              >
                                {copiedQuoteId === m.quotation.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-500" />
                                    <span>Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Copy Quote</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="whitespace-pre-wrap">{m.content}</div>
                        )}

                        <span
                          className={`mt-1 block text-[10px] ${
                            m.role === "user" ? "text-blue-200 text-right" : "text-muted-foreground"
                          }`}
                        >
                          {m.timestamp}
                        </span>
                      </div>

                      {m.role === "user" && (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm mt-0.5">
                          <User className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                  ))}

                  {isLoading && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground pl-9">
                      <div className="flex gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce" />
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce [animation-delay:0.2s]" />
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce [animation-delay:0.4s]" />
                      </div>
                      <span>Calculating component prices &amp; inventory...</span>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              )}

              {/* Suggested Questions Pills */}
              {activeView === "chat" && (
                <div className="border-t border-border/40 bg-muted/20 px-3 py-2">
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {suggestedQuestions.map((q, i) => (
                      <button
                        key={i}
                        onClick={() => handleSendMessage(q)}
                        className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[10px] text-muted-foreground transition-colors hover:border-blue-500/50 hover:bg-blue-500/5 hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Chat Input Field */}
              {activeView === "chat" && (
                <div className="border-t border-border p-3 bg-card">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      handleSendMessage()
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      placeholder="Ask specs or quote: '2 ardunio, 3 esp 32'..."
                      className="flex-1 rounded-xl border border-border bg-muted/40 px-3.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => openVoiceAgent()}
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 transition-all my-auto cursor-pointer"
                      title="Speak with AI Voice Agent"
                    >
                      <Mic className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="submit"
                      disabled={isLoading || !inputMessage.trim()}
                      className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-500 active:scale-95 disabled:opacity-40 my-auto cursor-pointer"
                      aria-label="Send message"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </div>
              )}
        </div>
      )}
    </>
  )
}
