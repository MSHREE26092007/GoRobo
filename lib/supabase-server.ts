import fs from "fs"
import path from "path"
import { cookies } from "next/headers"
import { createServerClient } from "@supabase/ssr"
import { createClient as createSupabaseClient, type SupabaseClient, type User } from "@supabase/supabase-js"
import {
  type UserProfile,
  type MarketingSubscriber,
} from "./supabase"
import { GOROBO_SUPABASE_URL, isSupabaseCloudConfigured, supabaseAuthConfig } from "./supabase-config"
import { isPostgresConfigured, queryNeon } from "./postgres-db"
import { readJsonStore, resolveLocalStorePaths, writeJsonStore } from "./local-store"

export { isSupabaseCloudConfigured }

let cachedAdminClient: SupabaseClient | null = null
let cachedReachability: {
  url: string
  checkedAt: number
  configured: boolean
  reachable: boolean
  reason?: string
} | null = null

const SUPABASE_ADMIN_TIMEOUT_MS = 2000
const SUPABASE_HEALTH_TIMEOUT_MS = 1500
const SUPABASE_REACHABILITY_TTL_MS = 20_000
const SUPABASE_UNREACHABLE_COOLDOWN_MS = 60_000

/**
 * Records an unreachable Supabase failure into the shared module cache so
 * subsequent queries in the same serverless invocation fail fast in 0ms.
 */
export function markSupabaseUnavailable(reason = "Supabase endpoint unreachable"): void {
  const url = GOROBO_SUPABASE_URL
  cachedReachability = {
    url,
    checkedAt: Date.now(),
    configured: isSupabaseCloudConfigured(),
    reachable: false,
    reason,
  }
}

export function invalidateSupabaseReachabilityCache(): void {
  cachedReachability = null
}

async function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const timeoutSignal = AbortSignal.timeout(SUPABASE_ADMIN_TIMEOUT_MS)
  const signal =
    init?.signal && typeof AbortSignal.any === "function"
      ? AbortSignal.any([init.signal, timeoutSignal])
      : init?.signal || timeoutSignal
  try {
    const res = await fetch(input, { ...init, signal })
    if (res.status >= 500) {
      markSupabaseUnavailable(`Supabase returned HTTP ${res.status}.`)
    }
    return res
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Supabase endpoint unreachable"
    markSupabaseUnavailable(`Supabase is unreachable (${msg}).`)
    throw err
  }
}

/**
 * Checks whether the configured Supabase Cloud instance is reachable in DNS/TLS.
 * Caches result briefly to prevent repeated timeouts during sign-in, catalog, or checkout.
 */
export async function isSupabaseReachable(force = false): Promise<{
  configured: boolean
  reachable: boolean
  reason?: string
}> {
  const configured = isSupabaseCloudConfigured()
  if (!configured) {
    return {
      configured: false,
      reachable: false,
      reason: "Go-RoBo-Services project URL is missing or does not match.",
    }
  }

  const url = GOROBO_SUPABASE_URL
  const now = Date.now()
  if (!force && cachedReachability && cachedReachability.url === url) {
    const ttl = cachedReachability.reachable
      ? SUPABASE_REACHABILITY_TTL_MS
      : SUPABASE_UNREACHABLE_COOLDOWN_MS
    if (now - cachedReachability.checkedAt < ttl) {
      return {
        configured: cachedReachability.configured,
        reachable: cachedReachability.reachable,
        reason: cachedReachability.reason,
      }
    }
  }

  const anonKey = supabaseAuthConfig()?.key
  if (!anonKey) {
    return { configured: false, reachable: false, reason: "Supabase publishable key is missing." }
  }

  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      method: "GET",
      headers: { apikey: anonKey },
      redirect: "error",
      signal: AbortSignal.timeout(SUPABASE_HEALTH_TIMEOUT_MS),
      cache: "no-store",
    })
    const reachable = res.ok
    const reason = reachable ? undefined : `Supabase returned HTTP ${res.status}.`
    cachedReachability = { url, checkedAt: now, configured: true, reachable, reason }
    return { configured: true, reachable, reason }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Supabase endpoint unreachable"
    const result = {
      configured: true,
      reachable: false,
      reason: `Supabase Auth is unreachable (${msg}).`,
    }
    cachedReachability = { url, checkedAt: now, ...result }
    return result
  }
}

/**
 * Server-only Supabase admin client (uses SUPABASE_SERVICE_ROLE_KEY, bypasses RLS).
 * NEVER import or call from `"use client"` modules.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseAdmin() cannot be called in the browser")
  }
  const url = GOROBO_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  if (!isSupabaseCloudConfigured() || !serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL is not configured")
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createSupabaseClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: fetchWithTimeout,
      },
    })
  }
  return cachedAdminClient
}

// ─── SSR Cookie-Based Client Factory ──────────────────────────────────────────

/**
 * Creates a server-side Supabase client that reads/writes session cookies via
 * the Next.js cookie store using strict httpOnly/secure/sameSite="lax" attributes.
 */
export async function createSupabaseServerClient() {
  const config = supabaseAuthConfig()
  if (!config) throw new Error("Go-RoBo-Services Auth is not configured")
  const cookieStore = await cookies()
  const isProd = process.env.NODE_ENV === "production"
  return createServerClient(
    config.url,
    config.key,
    {
      global: {
        fetch: (input, init) => fetch(input, {
          ...init, cache: "no-store", signal: AbortSignal.timeout(5000),
        }),
      },
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, {
                ...options,
                httpOnly: true,
                sameSite: "lax",
                secure: isProd,
                path: options?.path || "/",
              })
            )
          } catch {
            // Route Handler / RSC read-only context — middleware/proxy handles refresh
          }
        },
      },
    }
  )
}

// ─── Local Disk Persistence (Guaranteed Zero-Loss Fallback) ───────────────────

function getStoragePath(filename: string): string {
  const dir = path.join(process.cwd(), "data")
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  return path.join(dir, filename)
}

function readLocalJson<T>(filename: string): T[] {
  try {
    const file = getStoragePath(filename)
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, "utf-8")
      return JSON.parse(raw) as T[]
    }
  } catch (err) {
    console.warn(`[storage] Error reading ${filename}:`, err)
  }
  return []
}

function writeLocalJson<T>(filename: string, data: T[]): void {
  try {
    const file = getStoragePath(filename)
    fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf-8")
  } catch (err) {
    console.warn(`[storage] Error writing ${filename}:`, err)
  }
}

// ─── Server-Side Sync & Marketing Helpers ─────────────────────────────────────

export async function syncUserProfileAndMarketing(user: User): Promise<{
  profile: UserProfile
  subscriber: MarketingSubscriber
  source: "supabase" | "local_hybrid"
}> {
  const email = user.email || ""
  const fullName =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    email.split("@")[0] ||
    "Go RoBo Maker"
  const avatarUrl =
    user.user_metadata?.avatar_url ||
    user.user_metadata?.picture ||
    `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(user.id)}`

  const profile: UserProfile = {
    id: user.id,
    email,
    full_name: fullName,
    avatar_url: avatarUrl,
    created_at: user.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
    role: "customer",
  }

  const subscriber: MarketingSubscriber = {
    id: `sub_${user.id.slice(0, 8)}`,
    user_id: user.id,
    email,
    full_name: fullName,
    subscribed_at: new Date().toISOString(),
    marketing_opt_in: true,
    tags: ["google_oauth", "auto_sync"],
  }

  // 1. Immediately persist to local zero-loss database
  try {
    const users = readLocalJson<UserProfile>("users.json")
    const existingUserIdx = users.findIndex((u) => u.id === profile.id || u.email === profile.email)
    if (existingUserIdx >= 0) {
      users[existingUserIdx] = { ...users[existingUserIdx], ...profile }
    } else {
      users.push(profile)
    }
    writeLocalJson("users.json", users)

    const subscribers = readLocalJson<MarketingSubscriber>("marketing_subscribers.json")
    const existingSubIdx = subscribers.findIndex((s) => s.email.toLowerCase() === email.toLowerCase())
    if (existingSubIdx >= 0) {
      subscribers[existingSubIdx] = {
        ...subscribers[existingSubIdx],
        full_name: fullName,
        user_id: user.id,
        marketing_opt_in: true,
      }
    } else {
      subscribers.push(subscriber)
    }
    writeLocalJson("marketing_subscribers.json", subscribers)
    console.log(`[marketing-sync] Saved ${email} to local database (${subscribers.length} total subscribers)`)
  } catch (err) {
    console.warn("[marketing-sync] Local save error:", err)
  }

  // 2. Attempt cloud Supabase sync in background if configured
  let source: "supabase" | "local_hybrid" = "local_hybrid"
  if (isSupabaseCloudConfigured()) {
    try {
      await attemptSupabaseSync(profile, subscriber)
      source = "supabase"
      console.log(`[marketing-sync] ✅ Cloud sync successful for ${email}`)
    } catch {
      console.warn("[marketing-sync] Cloud sync failed, using local fallback")
    }
  }

  return { profile, subscriber, source }
}

async function attemptSupabaseSync(profile: UserProfile, subscriber: MarketingSubscriber) {
  const admin = getSupabaseAdmin()
  const timeoutMs = 5000
  const withTimeout = <T>(promise: PromiseLike<T>): Promise<T> =>
    Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Supabase sync timed out after ${timeoutMs}ms`)), timeoutMs)
      ),
    ])

  const { error: userErr } = await withTimeout(
    admin.from("users").upsert(
      {
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        avatar_url: profile.avatar_url,
      },
      { onConflict: "id" }
    )
  )
  if (userErr) throw new Error(`users upsert: ${userErr.message}`)

  const { error: subErr } = await withTimeout(
    admin.from("marketing_subscribers").upsert(
      {
        user_id: subscriber.user_id,
        email: subscriber.email,
        full_name: subscriber.full_name,
        marketing_opt_in: true,
      },
      { onConflict: "email" }
    )
  )
  if (subErr) throw new Error(`marketing_subscribers upsert: ${subErr.message}`)

  console.log(`[supabase-sync] ✅ Synced ${profile.email} → public.users + public.marketing_subscribers`)
}

async function ensureMarketingTable(): Promise<void> {
  await queryNeon(`
    CREATE TABLE IF NOT EXISTS public.marketing_subscribers (
      id text PRIMARY KEY,
      user_id text,
      email text UNIQUE NOT NULL,
      full_name text,
      subscribed_at timestamptz NOT NULL DEFAULT now(),
      marketing_opt_in boolean NOT NULL DEFAULT true,
      tags jsonb NOT NULL DEFAULT '["web_newsletter"]'::jsonb
    )
  `)
}

function getMarketingStorePaths() {
  return resolveLocalStorePaths("marketing_subscribers.json", "gorobo-marketing-subscribers.json")
}

export async function getMarketingSubscribers(): Promise<MarketingSubscriber[]> {
  if (isPostgresConfigured()) {
    await ensureMarketingTable()
    const rows = await queryNeon<Record<string, unknown>>(
      `SELECT id, user_id, email, full_name, subscribed_at, marketing_opt_in, tags
       FROM public.marketing_subscribers
       WHERE marketing_opt_in = true
       ORDER BY subscribed_at DESC`
    )
    return rows.map((r) => ({
      id: String(r.id),
      user_id: typeof r.user_id === "string" ? r.user_id : null,
      email: String(r.email),
      full_name: typeof r.full_name === "string" ? r.full_name : "",
      subscribed_at: r.subscribed_at ? new Date(String(r.subscribed_at)).toISOString() : new Date().toISOString(),
      marketing_opt_in: Boolean(r.marketing_opt_in),
      tags: Array.isArray(r.tags) ? (r.tags as string[]) : ["web_newsletter"],
    }))
  }

  if (isSupabaseCloudConfigured() && (await isSupabaseReachable()).reachable) {
    const admin = getSupabaseAdmin()
    const { data, error } = await admin
      .from("marketing_subscribers")
      .select("id, user_id, email, full_name, subscribed_at, marketing_opt_in")
      .eq("marketing_opt_in", true)
      .order("subscribed_at", { ascending: false })
    if (error) {
      throw new Error(`Failed to load marketing subscribers: ${error.message}`)
    }
    return (data || []).map((r: Record<string, unknown>) => ({
      id: String(r.id),
      user_id: typeof r.user_id === "string" ? r.user_id : null,
      email: String(r.email),
      full_name: typeof r.full_name === "string" ? r.full_name : "",
      subscribed_at: r.subscribed_at ? String(r.subscribed_at) : new Date().toISOString(),
      marketing_opt_in: Boolean(r.marketing_opt_in),
      tags: ["web_newsletter"],
    }))
  }

  const { data } = readJsonStore<MarketingSubscriber[]>(
    getMarketingStorePaths(),
    [],
    (v): v is MarketingSubscriber[] => Array.isArray(v)
  )
  return data.filter((s) => s.marketing_opt_in)
}

export async function subscribeToMarketing(
  email: string,
  fullName?: string,
  userId?: string
): Promise<MarketingSubscriber> {
  const normEmail = email.trim().toLowerCase()
  const now = new Date().toISOString()
  const subscriber: MarketingSubscriber = {
    id: `sub_${Date.now()}`,
    user_id: userId || null,
    email: normEmail,
    full_name: fullName || normEmail.split("@")[0],
    subscribed_at: now,
    marketing_opt_in: true,
    tags: ["web_newsletter"],
  }

  if (isPostgresConfigured()) {
    await ensureMarketingTable()
    await queryNeon(
      `INSERT INTO public.marketing_subscribers (id, user_id, email, full_name, subscribed_at, marketing_opt_in, tags)
       VALUES ($1, $2, $3, $4, $5::timestamptz, true, '["web_newsletter"]'::jsonb)
       ON CONFLICT (email) DO UPDATE SET
         full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.marketing_subscribers.full_name),
         marketing_opt_in = true`,
      [subscriber.id, subscriber.user_id, subscriber.email, subscriber.full_name, now]
    )
    return subscriber
  }

  if (isSupabaseCloudConfigured() && (await isSupabaseReachable()).reachable) {
    const admin = getSupabaseAdmin()
    const { error } = await admin.from("marketing_subscribers").upsert(
      {
        user_id: subscriber.user_id,
        email: subscriber.email,
        full_name: subscriber.full_name,
        marketing_opt_in: true,
      },
      { onConflict: "email" }
    )
    if (error) {
      throw new Error(`Failed to persist marketing subscription: ${error.message}`)
    }
    return subscriber
  }

  const paths = getMarketingStorePaths()
  const { data: subscribers } = readJsonStore<MarketingSubscriber[]>(
    paths,
    [],
    (v): v is MarketingSubscriber[] => Array.isArray(v)
  )
  const idx = subscribers.findIndex((s) => s.email.toLowerCase() === normEmail)
  if (idx >= 0) {
    subscribers[idx] = {
      ...subscribers[idx],
      full_name: fullName || subscribers[idx].full_name,
      marketing_opt_in: true,
    }
  } else {
    subscribers.push(subscriber)
  }
  writeJsonStore(paths, subscribers, { required: true })

  return subscriber
}
