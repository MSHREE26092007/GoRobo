"use client"

import React, { useEffect, useState, useCallback } from "react"
import {
  Phone,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  X,
  CheckCircle2,
  Sparkles,
  Lock,
  User,
  AlertCircle,
} from "lucide-react"
import { useAuth } from "./auth-context"

export function AuthModal() {
  const {
    isAuthModalOpen,
    closeAuthModal,
    sendPhoneOtp,
    verifyPhoneOtp,
    signInWithGoogle,
  } = useAuth()

  const [step, setStep] = useState<"phone" | "otp">("phone")
  const [phone, setPhone] = useState("")
  const [name, setName] = useState("")
  const [otp, setOtp] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [devHint, setDevHint] = useState<string | null>(null)
  const [resendCooldown, setResendCooldown] = useState(0)

  const handleClose = useCallback(() => {
    setStep("phone")
    setOtp("")
    setError(null)
    setDevHint(null)
    closeAuthModal()
  }, [closeAuthModal])

  useEffect(() => {
    if (!isAuthModalOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        handleClose()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [isAuthModalOpen, loading, handleClose])

  if (!isAuthModalOpen) return null

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setDevHint(null)

    if (!name.trim()) {
      setError("Please enter your full name.")
      return
    }

    const clean = phone.replace(/\D/g, "").slice(-10)
    if (clean.length !== 10) {
      setError("Please enter a valid 10-digit mobile number.")
      return
    }

    setLoading(true)
    const result = await sendPhoneOtp(clean)
    setLoading(false)

    if (result.success) {
      setStep("otp")
      setDevHint(result.devHint || null)
      setResendCooldown(45)

      // Countdown timer for resend
      const timer = setInterval(() => {
        setResendCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(timer)
            return 0
          }
          return prev - 1
        })
      }, 1000)
    } else {
      setError(result.error || "Failed to send verification code.")
    }
  }

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const cleanOtp = otp.trim()
    if (cleanOtp.length < 4) {
      setError("Please enter the 6-digit verification code.")
      return
    }

    setLoading(true)
    const cleanPhone = phone.replace(/\D/g, "").slice(-10)
    const cleanName = name.trim()
    if (!cleanName) {
      setError("Please enter your full name.")
      setLoading(false)
      return
    }
    const result = await verifyPhoneOtp(cleanPhone, cleanOtp, cleanName)
    setLoading(false)

    if (!result.success) {
      setError(result.error || "Verification failed. Please try again.")
    } else {
      // Success will automatically close modal via verifyPhoneOtp
      handleClose()
    }
  }

  const handleResend = async () => {
    if (resendCooldown > 0) return
    setError(null)
    setLoading(true)
    const clean = phone.replace(/\D/g, "").slice(-10)
    const result = await sendPhoneOtp(clean)
    setLoading(false)
    if (result.success) {
      setDevHint(result.devHint || null)
      setResendCooldown(45)
    } else {
      setError(result.error || "Failed to resend code.")
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Go RoBo"
      onClick={() => !loading && handleClose()}
      className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/15 bg-neutral-950 p-6 sm:p-8 text-white shadow-[0_25px_80px_rgba(0,0,0,0.9)]"
      >
        {/* Glow accent */}
        <div className="pointer-events-none absolute -top-24 -left-24 size-48 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 size-48 rounded-full bg-emerald-500/20 blur-3xl" />

        {/* Close Button */}
        <button
          type="button"
          aria-label="Close sign-in modal"
          onClick={handleClose}
          className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="size-4" />
        </button>

        {/* Header */}
        <div className="text-center mb-6">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-emerald-500/20 border border-cyan-500/30 text-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.25)]">
            <ShieldCheck className="size-6" />
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-mono">
            {step === "phone" ? "Sign in to Go RoBo" : "Verify Phone Number"}
          </h2>
          <p className="mt-1 text-xs text-white/60">
            {step === "phone"
              ? "Fast SMS OTP checkout, saved lab addresses & live order tracking."
              : `Enter the 6-digit code sent to +91 ${phone.replace(/\D/g, "").slice(-10)}`}
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="size-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Dev hint notice */}
        {devHint && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs text-cyan-300 font-mono">
            <span>{devHint}</span>
            <button
              type="button"
              onClick={() => {
                const match = devHint.match(/\d{6}/)
                if (match) setOtp(match[0])
              }}
              className="underline text-[11px] font-bold hover:text-white cursor-pointer ml-2"
            >
              Auto-fill
            </button>
          </div>
        )}

        {/* ── STEP 1: ENTER PHONE ── */}
        {step === "phone" && (
          <form onSubmit={handlePhoneSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-mono font-medium text-white/70 mb-1.5">
                Mobile Number (India)
              </label>
              <div className="relative flex items-center">
                <span className="absolute left-3 font-mono text-xs font-semibold text-white/50 border-r border-white/10 pr-2">
                  +91
                </span>
                <input
                  type="tel"
                  required
                  placeholder="98401 23456"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={13}
                  className="w-full rounded-xl border border-white/15 bg-white/5 pl-14 pr-4 py-2.5 text-sm font-mono text-white placeholder:text-white/30 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400 transition-all"
                  autoFocus
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono font-medium text-white/70 mb-1.5">
                Your Full Name <span className="text-cyan-400 font-bold">*</span>
              </label>
              <div className="relative flex items-center">
                <User className="absolute left-3 size-4 text-white/40" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Rohan V / IITM Robotics"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-white/5 pl-10 pr-4 py-2 text-sm text-white placeholder:text-white/30 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400 transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-teal-400 to-emerald-400 py-3 text-xs sm:text-sm font-bold text-black shadow-lg shadow-cyan-500/20 hover:opacity-95 active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <RefreshCw className="size-4 animate-spin" />
                  <span>Sending SMS OTP...</span>
                </>
              ) : (
                <>
                  <Phone className="size-4" />
                  <span>Get Verification Code</span>
                  <ArrowRight className="size-4" />
                </>
              )}
            </button>

            {/* Divider */}
            <div className="relative my-4 flex items-center justify-center">
              <div className="w-full border-t border-white/10" />
              <span className="bg-neutral-950 px-3 text-[10px] font-mono uppercase text-white/40">
                Or continue with
              </span>
            </div>

            {/* Google OAuth Sign-In */}
            <div className="pt-1">
              <button
                type="button"
                onClick={async () => {
                  setError(null)
                  const result = await signInWithGoogle()
                  if (result?.error) {
                    setError(result.error)
                  }
                }}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-2.5 text-xs font-semibold text-white transition-all cursor-pointer"
              >
                <svg className="size-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            </div>
          </form>
        )}

        {/* ── STEP 2: ENTER OTP ── */}
        {step === "otp" && (
          <form onSubmit={handleOtpSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-mono font-medium text-white/70 mb-1.5 text-center">
                Enter 6-Digit SMS Code
              </label>
              <div className="flex justify-center">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="• • • • • •"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  maxLength={6}
                  className="w-48 text-center tracking-[0.5em] text-2xl font-mono font-bold rounded-xl border border-cyan-500/40 bg-white/5 py-3 text-white placeholder:text-white/20 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/40 transition-all shadow-[inset_0_0_15px_rgba(6,182,212,0.1)]"
                  autoFocus
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || otp.length < 4}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-teal-400 to-emerald-400 py-3 text-xs sm:text-sm font-bold text-black shadow-lg shadow-cyan-500/20 hover:opacity-95 active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <RefreshCw className="size-4 animate-spin" />
                  <span>Verifying Code...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-4" />
                  <span>Verify &amp; Sign In</span>
                </>
              )}
            </button>

            <div className="flex items-center justify-between pt-2 text-xs text-white/60">
              <button
                type="button"
                onClick={() => {
                  setStep("phone")
                  setError(null)
                }}
                className="hover:text-white underline cursor-pointer"
              >
                Change Phone
              </button>

              <button
                type="button"
                onClick={handleResend}
                disabled={resendCooldown > 0 || loading}
                className={`cursor-pointer ${
                  resendCooldown > 0 ? "text-white/30 cursor-not-allowed" : "text-cyan-400 hover:text-cyan-300 underline font-semibold"
                }`}
              >
                {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

