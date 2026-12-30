"use client"

import React, { use, useState } from "react"
import { ShieldCheck, Lock, Loader2, AlertCircle } from "lucide-react"

const PROBLEMS: Record<string, string> = {
  "not-staff": "This Google account is not on the staff list. Choose another account, or ask the shop owner to add this email.",
  google: "The Google sign-in was not finished. Try again.",
  "google-off": "Google sign-in is not set up. Use the staff password.",
}

export default function AdminLoginPage({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const { problem } = use(searchParams)
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(PROBLEMS[problem ?? ""] ?? null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "login", password: password.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        window.location.assign("/admin")
        return
      }
      setError(data.error || "Invalid operator credentials")
    } catch {
      setError("Network error communicating with authentication gateway")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-card/80 p-7 shadow-2xl backdrop-blur-md">
        <div className="flex items-center gap-3 mb-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground">Go RoBo staff sign-in</h1>
            <p className="text-xs text-muted-foreground">For Go RoBo staff only</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => window.location.assign("/api/auth/google?next=/admin")}
          className="flex w-full cursor-pointer items-center justify-center rounded-xl bg-white py-2.5 text-sm font-semibold text-black transition hover:bg-slate-200"
        >
          Sign in with Google
        </button>
        <p className="mt-2 text-xs text-muted-foreground">Use an email that is on the staff list.</p>

        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-white/10" /> or with the password <span className="h-px flex-1 bg-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-secret" className="block text-xs font-medium text-muted-foreground mb-1.5">
              Staff password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                id="admin-secret"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Enter the staff password"
                className="w-full rounded-xl border border-white/15 bg-background/70 pl-9 pr-3 py-2.5 text-sm text-foreground outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !password.trim()}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 py-2.5 text-sm font-semibold text-black transition cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            <span>{loading ? "Signing in…" : "Sign in"}</span>
          </button>
        </form>
      </div>
    </div>
  )
}
