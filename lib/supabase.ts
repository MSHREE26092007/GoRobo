import { createBrowserClient } from "@supabase/ssr"
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  ""

let cachedBrowserClient: SupabaseClient | null = null

/**
 * Client-safe Supabase client backed by `@supabase/ssr` cookie storage (never localStorage
 * for auth tokens in browsers, and NEVER holds SUPABASE_SERVICE_ROLE_KEY).
 */
export function getSupabase(): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be configured")
  }

  if (typeof window !== "undefined") {
    if (!cachedBrowserClient) {
      cachedBrowserClient = createBrowserClient(supabaseUrl, supabaseAnonKey)
    }
    return cachedBrowserClient
  }

  return createSupabaseClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })
}

// Lazy proxy so module imports at build time never throw if env vars are only injected at runtime.
export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getSupabase()
    const value = Reflect.get(client, prop)
    return typeof value === "function" ? value.bind(client) : value
  },
})

// ─── Types ───────────────────────────────────────────────────────────────────

export interface UserProfile {
  id: string
  email: string
  full_name: string | null
  avatar_url: string | null
  created_at: string
  updated_at?: string
  role?: "customer" | "delivery_agent" | "admin"
}

export interface MarketingSubscriber {
  id: string
  user_id: string | null
  email: string
  full_name: string | null
  subscribed_at: string
  marketing_opt_in: boolean
  tags?: string[]
}

export function isSupabaseCloudConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
  return (
    url.length > 0 &&
    url.startsWith("https://") &&
    url.includes(".supabase.co") &&
    !url.includes("placeholder") &&
    !url.includes("your-project")
  )
}

// ─── Google Social Login Setup ───────────────────────────────────────────────

/**
 * Initiates Google OAuth Social Login via Supabase PKCE + `@supabase/ssr`.
 * Redirects to `/auth/callback`, which verifies the code and issues httpOnly cookies.
 */
export async function signInWithGoogle(redirectTo?: string): Promise<{ data: unknown; error: unknown }> {
  const client = getSupabase()
  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  const targetRedirect = redirectTo || `${origin}/auth/callback`

  return client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: targetRedirect,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  })
}

/**
 * Clears Supabase session cookies (both browser client and httpOnly server cookies).
 */
export async function signOut(): Promise<{ error: unknown }> {
  try {
    await fetch("/api/auth/session", { method: "DELETE" })
  } catch {
    // ignore network failure during signout cleanup
  }
  const client = getSupabase()
  return client.auth.signOut()
}

/**
 * Client-safe subscriber helper (delegates to rate-limited API route).
 */
export async function syncUserProfileAndMarketing(user: {
  id?: string
  email?: string | null
  user_metadata?: { full_name?: string; name?: string }
}): Promise<void> {
  if (!user?.email) return
  try {
    const fullName = user.user_metadata?.full_name || user.user_metadata?.name || ""
    await fetch("/api/marketing/subscribers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: user.email, name: fullName }),
    })
  } catch (err) {
    console.warn("[supabase:client] sync failed:", err)
  }
}
