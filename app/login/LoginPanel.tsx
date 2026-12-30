"use client"

import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { ArrowLeft, LockKeyhole, Phone } from "lucide-react"
import { useAuth } from "@/components/auth-context"
import { GoogleLogoIcon } from "@/components/GoogleSignInButton"

export function LoginPanel({ next, error, emailEnabled }: {
  next: string
  error?: string
  emailEnabled: boolean
}) {
  const { openAuthModal, isAuthenticated, isLoading, signInWithGoogle } = useAuth()
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed">("idle")

  useEffect(() => {
    if (!isLoading && isAuthenticated) window.location.replace(next)
  }, [isAuthenticated, isLoading, next])

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = new FormData(event.currentTarget).get("email")
    setStatus("sending")
    const result = await fetch("/api/auth/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, next }),
    }).catch(() => null)
    setStatus(result?.ok ? "sent" : "failed")
  }

  return (
    <main className="mx-auto flex min-h-[75vh] max-w-md items-center px-5 py-12">
      <section className="w-full rounded-3xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
        <LockKeyhole className="mx-auto mb-4 size-8 text-emerald-600" aria-hidden />
        <h1 className="text-2xl font-bold tracking-tight">Sign in to Go RoBo</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {next.startsWith("/received-photos")
            ? "Use the account you ordered with to confirm your delivery."
            : "Access your orders, invoices and saved addresses."}
        </p>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-600">
            {error === "google_not_configured" ? "Google sign-in is unavailable. Try another method."
              : error === "oauth_denied" ? "Sign-in was cancelled."
              : "We couldn’t complete sign-in. Please try again."}
          </p>
        )}
        <div className="mt-6 grid gap-3 text-sm font-semibold">
          <button type="button" onClick={() => void signInWithGoogle()}
            className="flex items-center justify-center gap-3 rounded-xl border border-border bg-white p-3 text-neutral-900 hover:bg-neutral-100">
            <GoogleLogoIcon className="size-5" /> Continue with Google
          </button>
          <button type="button" onClick={openAuthModal}
            className="flex items-center justify-center gap-3 rounded-xl border border-border p-3 hover:bg-muted">
            <Phone className="size-4" /> Continue with mobile
          </button>
        </div>
        {emailEnabled && (
          <form onSubmit={sendLink} className="mt-6 grid gap-2 border-t border-border pt-5 text-left text-sm">
            <label htmlFor="login-email" className="font-medium">Email address</label>
            <input type="email" id="login-email" name="email" autoComplete="email" required maxLength={254}
              className="rounded-xl border border-border bg-background px-3 py-2.5" />
            <button disabled={status === "sending" || status === "sent"}
              className="rounded-xl bg-emerald-700 p-3 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
              {status === "sending" ? "Sending…" : "Email me a sign-in link"}
            </button>
            {status === "sent" && <p role="status">Check your email. Open the link in this browser to finish signing in.</p>}
            {status === "failed" && <p role="alert">We couldn’t send a link. Please try again later.</p>}
          </form>
        )}
        <Link href="/" className="mt-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:underline">
          <ArrowLeft className="size-4" /> Back to the shop
        </Link>
      </section>
    </main>
  )
}
