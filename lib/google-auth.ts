import crypto from "crypto"
import type { NextRequest } from "next/server"
import { isPostgresConfigured, queryNeon } from "@/lib/postgres-db"
import { isSupabaseReachable } from "@/lib/supabase-server"
import { readJsonStore, resolveLocalStorePaths, writeJsonStore } from "@/lib/local-store"

export interface GoogleAuthSettingsRecord {
  google_client_id: string
  google_client_secret: string
  updated_at: string
}

export interface MaskedGoogleAuthStatus {
  configured: boolean
  client_id: string
  client_id_preview: string
  has_client_secret: boolean
  source: "database" | "env" | "mixed" | "unconfigured"
  redirect_uri: string
  supabase_fallback_available: boolean
  updated_at: string
}

export interface NeonUserRecord {
  id: string
  google_sub: string | null
  email: string | null
  name: string | null
  phone: string | null
  avatar_url: string | null
  role: "admin" | "delivery_agent" | "customer"
  auth_provider: string
  saved_addresses: unknown[]
  created_at: string
  updated_at: string
}

const KNOWN_PROD_ORIGINS = new Set([
  "https://go-robo.vercel.app",
  "https://gorobo.vercel.app",
  "https://robo-hazel-ten.vercel.app",
  "https://robo-mshree26092007s-projects.vercel.app",
])

let authTablesReadyPromise: Promise<void> | null = null

function getSettingsPaths() {
  return resolveLocalStorePaths("auth_settings.json", "gorobo-auth-settings.json")
}

function getUsersPaths() {
  return resolveLocalStorePaths("neon_users_fallback.json", "gorobo-neon-users.json")
}

function readLocalSettings(): Partial<GoogleAuthSettingsRecord> | null {
  const { exists, data } = readJsonStore<Partial<GoogleAuthSettingsRecord> | null>(
    getSettingsPaths(),
    null,
    (v): v is Partial<GoogleAuthSettingsRecord> => Boolean(v && typeof v === "object" && !Array.isArray(v))
  )
  return exists ? data : null
}

function writeLocalSettings(settings: GoogleAuthSettingsRecord, required = false): void {
  writeJsonStore(getSettingsPaths(), settings, { required })
}

function readLocalUsersMap(): Record<string, NeonUserRecord> {
  const { data } = readJsonStore<Record<string, NeonUserRecord>>(
    getUsersPaths(),
    {},
    (v): v is Record<string, NeonUserRecord> => Boolean(v && typeof v === "object" && !Array.isArray(v))
  )
  return data
}

function writeLocalUsersMap(users: Record<string, NeonUserRecord>, required = false): void {
  writeJsonStore(getUsersPaths(), users, { required })
}

export async function ensureAuthTablesReady(): Promise<void> {
  if (!isPostgresConfigured()) return
  if (!authTablesReadyPromise) {
    authTablesReadyPromise = (async () => {
      await queryNeon(`
        CREATE TABLE IF NOT EXISTS public.auth_settings (
          id TEXT PRIMARY KEY,
          google_client_id TEXT,
          google_client_secret TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `)
      await queryNeon(`
        CREATE TABLE IF NOT EXISTS public.users (
          id TEXT PRIMARY KEY,
          google_sub TEXT UNIQUE,
          email TEXT UNIQUE,
          name TEXT,
          phone TEXT,
          avatar_url TEXT,
          role TEXT NOT NULL DEFAULT 'customer',
          auth_provider TEXT NOT NULL DEFAULT 'google',
          saved_addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `)
    })().catch((err) => {
      authTablesReadyPromise = null
      throw err
    })
  }
  return authTablesReadyPromise
}

export function resetAuthTablesCacheForTests(): void {
  authTablesReadyPromise = null
}

export function resolveSafeGoogleOrigin(req?: NextRequest | Request): string {
  const configuredAppUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim()
  let configuredOrigin = ""
  if (configuredAppUrl.startsWith("https://") || configuredAppUrl.startsWith("http://localhost")) {
    try {
      configuredOrigin = new URL(configuredAppUrl).origin
    } catch {
      configuredOrigin = ""
    }
  }

  const isProd = process.env.NODE_ENV === "production"
  if (req) {
    try {
      const urlOrigin = new URL(req.url).origin
      const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase()
      const fwdProto = (req.headers.get("x-forwarded-proto") || "https").split(",")[0]?.trim()

      if (!isProd && (urlOrigin.startsWith("http://localhost:") || urlOrigin.startsWith("http://127.0.0.1:"))) {
        return urlOrigin
      }

      if (fwdHost) {
        const candidate = `${fwdProto === "http" && fwdHost.startsWith("localhost") ? "http" : "https"}://${fwdHost}`
        if (
          candidate === configuredOrigin ||
          KNOWN_PROD_ORIGINS.has(candidate) ||
          (isProd && /^https:\/\/robo-[a-z0-9-]+-mshree26092007s-projects\.vercel\.app$/.test(candidate))
        ) {
          return candidate
        }
      }

      if (urlOrigin === configuredOrigin || KNOWN_PROD_ORIGINS.has(urlOrigin)) {
        return urlOrigin
      }
    } catch {
      // fall back below
    }
  }

  return configuredOrigin || (isProd ? "https://go-robo.vercel.app" : "http://localhost:3000")
}

export function getGoogleCallbackUrl(req?: NextRequest | Request): string {
  return `${resolveSafeGoogleOrigin(req)}/api/auth/google/callback`
}

export function maskClientId(clientId: string): string {
  const clean = clientId.trim()
  if (!clean) return ""
  if (clean.length <= 24) return `${clean.slice(0, 6)}...`
  return `${clean.slice(0, 12)}...${clean.slice(-26)}`
}

export async function getEffectiveGoogleAuthSettings(): Promise<{
  record: GoogleAuthSettingsRecord
  source: MaskedGoogleAuthStatus["source"]
}> {
  const envClientId = (process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim()
  const envClientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim()

  let dbRow: Partial<GoogleAuthSettingsRecord> | null = null
  if (isPostgresConfigured()) {
    try {
      await ensureAuthTablesReady()
      const rows = await queryNeon<Partial<GoogleAuthSettingsRecord>>(
        `SELECT google_client_id, google_client_secret, updated_at
         FROM public.auth_settings
         WHERE id = 'google_oauth'
         LIMIT 1`
      )
      if (rows[0]) dbRow = rows[0]
    } catch (err) {
      console.warn("[lib/google-auth] Neon read failed, using env/local:", err)
    }
  }

  if (!dbRow) {
    dbRow = readLocalSettings()
  }

  const dbId = String(dbRow?.google_client_id || "").trim()
  const dbSecret = String(dbRow?.google_client_secret || "").trim()
  const hasStoredRow = Boolean(dbRow)

  // Resolve stored DB credentials and environment defaults as matched pairs so
  // clearing or updating one field never pairs a DB client ID with an env secret.
  let clientId = ""
  let clientSecret = ""
  let source: MaskedGoogleAuthStatus["source"] = "unconfigured"

  if (hasStoredRow && (dbId || dbSecret)) {
    clientId = dbId
    clientSecret = dbSecret
    if (clientId && clientSecret) source = "database"
  } else if (!hasStoredRow && envClientId && envClientSecret) {
    clientId = envClientId
    clientSecret = envClientSecret
    source = "env"
  }

  return {
    record: {
      google_client_id: clientId,
      google_client_secret: clientSecret,
      updated_at: dbRow?.updated_at || "",
    },
    source,
  }
}

export async function saveGoogleAuthSettings(input: {
  google_client_id?: string | null
  google_client_secret?: string | null
  clear_client_secret?: boolean
  clear_all?: boolean
}): Promise<{
  record: GoogleAuthSettingsRecord
  source: MaskedGoogleAuthStatus["source"]
}> {
  const current = await getEffectiveGoogleAuthSettings()
  const now = new Date().toISOString()

  let next: GoogleAuthSettingsRecord
  if (input.clear_all) {
    next = { google_client_id: "", google_client_secret: "", updated_at: now }
  } else {
    const nextClientId =
      input.google_client_id !== undefined
        ? String(input.google_client_id || "").trim()
        : current.record.google_client_id
    const idChanged = Boolean(nextClientId && nextClientId !== current.record.google_client_id)
    const suppliedSecret = input.google_client_secret ? input.google_client_secret.trim() : ""

    if (idChanged && !suppliedSecret && !input.clear_client_secret) {
      throw new Error("CLIENT_SECRET_REQUIRED_FOR_NEW_CLIENT_ID")
    }

    const nextClientSecret = input.clear_client_secret
      ? ""
      : suppliedSecret
      ? suppliedSecret
      : idChanged
      ? ""
      : current.record.google_client_secret

    next = {
      google_client_id: nextClientId,
      google_client_secret: nextClientSecret,
      updated_at: now,
    }
  }

  const pgEnabled = isPostgresConfigured()
  if (pgEnabled) {
    await ensureAuthTablesReady()
    await queryNeon(
      `INSERT INTO public.auth_settings (id, google_client_id, google_client_secret, updated_at)
       VALUES ('google_oauth', $1, $2, $3::timestamptz)
       ON CONFLICT (id) DO UPDATE SET
         google_client_id = EXCLUDED.google_client_id,
         google_client_secret = EXCLUDED.google_client_secret,
         updated_at = EXCLUDED.updated_at`,
      [next.google_client_id || null, next.google_client_secret || null, next.updated_at]
    )
  }

  writeLocalSettings(next, !pgEnabled)

  return getEffectiveGoogleAuthSettings()
}

export async function getMaskedGoogleAuthStatus(
  req?: NextRequest | Request
): Promise<MaskedGoogleAuthStatus> {
  const [{ record, source }, supa] = await Promise.all([
    getEffectiveGoogleAuthSettings(),
    isSupabaseReachable().catch(() => ({ configured: false, reachable: false })),
  ])

  const configured = Boolean(record.google_client_id && record.google_client_secret)
  return {
    configured,
    client_id: record.google_client_id,
    client_id_preview: maskClientId(record.google_client_id),
    has_client_secret: Boolean(record.google_client_secret),
    source,
    redirect_uri: getGoogleCallbackUrl(req),
    supabase_fallback_available: Boolean(supa.configured && supa.reachable),
    updated_at: record.updated_at,
  }
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString("base64url")
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url")
  return { codeVerifier, codeChallenge }
}

export function buildGoogleAuthorizeUrl(params: {
  clientId: string
  redirectUri: string
  state: string
  codeChallenge: string
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth")
  url.searchParams.set("client_id", params.clientId)
  url.searchParams.set("redirect_uri", params.redirectUri)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("scope", "openid email profile")
  url.searchParams.set("state", params.state)
  url.searchParams.set("code_challenge", params.codeChallenge)
  url.searchParams.set("code_challenge_method", "S256")
  url.searchParams.set("prompt", "select_account")
  return url.toString()
}

export interface GoogleUserInfo {
  sub: string
  email: string
  email_verified: boolean
  name?: string
  picture?: string
}

export async function exchangeGoogleCodeForUser(params: {
  code: string
  codeVerifier: string
  redirectUri: string
  clientId: string
  clientSecret: string
}): Promise<GoogleUserInfo> {
  const form = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
    code_verifier: params.codeVerifier,
  })

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  })

  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string
    error?: string
    error_description?: string
  }

  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(tokenJson.error_description || tokenJson.error || `Google token exchange failed (${tokenRes.status})`)
  }

  const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    method: "GET",
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    signal: AbortSignal.timeout(8_000),
    cache: "no-store",
  })

  const userInfo = (await userRes.json().catch(() => ({}))) as Partial<GoogleUserInfo>
  if (!userRes.ok || !userInfo.sub || !userInfo.email) {
    throw new Error("Failed to read Google user profile")
  }
  if (!userInfo.email_verified) {
    throw new Error("Your Google email address is not verified")
  }

  return {
    sub: String(userInfo.sub),
    email: String(userInfo.email).trim().toLowerCase(),
    email_verified: true,
    name: typeof userInfo.name === "string" ? userInfo.name.trim() : undefined,
    picture: typeof userInfo.picture === "string" ? userInfo.picture.trim() : undefined,
  }
}

function normalizeUserRole(raw?: unknown): NeonUserRecord["role"] {
  if (raw === "admin") return "admin"
  if (raw === "delivery_agent" || raw === "delivery") return "delivery_agent"
  return "customer"
}

export async function upsertGoogleUserInNeon(googleUser: GoogleUserInfo): Promise<NeonUserRecord> {
  const now = new Date().toISOString()
  const stableId = `usr_google_${crypto
    .createHash("sha256")
    .update(googleUser.sub)
    .digest("hex")
    .slice(0, 20)}`
  const displayName = googleUser.name || googleUser.email.split("@")[0] || "Go-RoBo Maker"
  const avatar =
    googleUser.picture ||
    `https://api.dicebear.com/7.x/bottts/svg?seed=${crypto
      .createHash("sha256")
      .update(googleUser.sub)
      .digest("hex")
      .slice(0, 16)}`

  const pgEnabled = isPostgresConfigured()
  if (pgEnabled) {
    await ensureAuthTablesReady()
    try {
      const upserted = await queryNeon<NeonUserRecord>(
        `INSERT INTO public.users (id, google_sub, email, name, avatar_url, role, auth_provider, saved_addresses, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 'customer', 'google', '[]'::jsonb, $6::timestamptz, $6::timestamptz)
         ON CONFLICT (google_sub) DO UPDATE SET
           email = EXCLUDED.email,
           name = COALESCE(NULLIF(public.users.name, ''), EXCLUDED.name),
           avatar_url = COALESCE(NULLIF(EXCLUDED.avatar_url, ''), public.users.avatar_url),
           auth_provider = 'google',
           updated_at = EXCLUDED.updated_at
         RETURNING id, google_sub, email, name, phone, avatar_url, role, auth_provider, saved_addresses, created_at, updated_at`,
        [stableId, googleUser.sub, googleUser.email, displayName, avatar, now]
      )
      if (upserted[0]) {
        const record: NeonUserRecord = {
          ...upserted[0],
          role: normalizeUserRole(upserted[0].role),
          saved_addresses: Array.isArray(upserted[0].saved_addresses)
            ? upserted[0].saved_addresses
            : [],
        }
        const localUsers = readLocalUsersMap()
        localUsers[record.id] = record
        writeLocalUsersMap(localUsers, false)
        return record
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      if (/users_email_key|duplicate key value violates unique constraint/i.test(msg)) {
        throw new Error("EMAIL_BOUND_TO_OTHER_ACCOUNT")
      }
      throw err
    }
  }

  const users = readLocalUsersMap()
  const existingBySub =
    Object.values(users).find((u) => u.google_sub === googleUser.sub) || null

  if (!existingBySub) {
    const emailConflict = Object.values(users).find(
      (u) => u.email?.toLowerCase() === googleUser.email && u.google_sub !== googleUser.sub
    )
    if (emailConflict) {
      throw new Error("EMAIL_BOUND_TO_OTHER_ACCOUNT")
    }
  }

  const record: NeonUserRecord = existingBySub
    ? {
        ...existingBySub,
        google_sub: googleUser.sub,
        email: googleUser.email,
        name: existingBySub.name && existingBySub.name.trim() ? existingBySub.name : displayName,
        avatar_url: avatar || existingBySub.avatar_url,
        role:
          existingBySub.role === "admin" || existingBySub.role === "delivery_agent"
            ? existingBySub.role
            : "customer",
        auth_provider: "google",
        updated_at: now,
      }
    : {
        id: stableId,
        google_sub: googleUser.sub,
        email: googleUser.email,
        name: displayName,
        phone: null,
        avatar_url: avatar,
        role: "customer",
        auth_provider: "google",
        saved_addresses: [],
        created_at: now,
        updated_at: now,
      }

  users[record.id] = record
  writeLocalUsersMap(users, !pgEnabled)
  return record
}

export async function getUserProfileFromNeon(lookup: {
  userId?: string | null
  email?: string | null
  phone?: string | null
  throwOnPgError?: boolean
}): Promise<NeonUserRecord | null> {
  const userId = lookup.userId?.trim()
  const email = lookup.email?.trim().toLowerCase()
  const cleanPhone10 = (lookup.phone || "").replace(/\D/g, "").slice(-10)
  const isGoogleId = Boolean(userId && userId.startsWith("usr_google_"))

  const pgEnabled = isPostgresConfigured()
  if (pgEnabled) {
    try {
      await ensureAuthTablesReady()
      if (userId) {
        const rows = await queryNeon<NeonUserRecord>(
          `SELECT id, google_sub, email, name, phone, avatar_url, role, auth_provider, saved_addresses, created_at, updated_at
           FROM public.users
           WHERE id = $1
           LIMIT 1`,
          [userId]
        )
        if (rows[0]) {
          return {
            ...rows[0],
            role: normalizeUserRole(rows[0].role),
            saved_addresses: Array.isArray(rows[0].saved_addresses) ? rows[0].saved_addresses : [],
          }
        }
        if (isGoogleId) return null
      }
      if (!userId && email) {
        const rows = await queryNeon<NeonUserRecord>(
          `SELECT id, google_sub, email, name, phone, avatar_url, role, auth_provider, saved_addresses, created_at, updated_at
           FROM public.users
           WHERE LOWER(email) = $1
           LIMIT 1`,
          [email]
        )
        if (rows[0]) {
          return {
            ...rows[0],
            role: normalizeUserRole(rows[0].role),
            saved_addresses: Array.isArray(rows[0].saved_addresses) ? rows[0].saved_addresses : [],
          }
        }
      }
      if (!userId && cleanPhone10.length === 10) {
        const rows = await queryNeon<NeonUserRecord>(
          `SELECT id, google_sub, email, name, phone, avatar_url, role, auth_provider, saved_addresses, created_at, updated_at
           FROM public.users
           WHERE RIGHT(REGEXP_REPLACE(COALESCE(phone, ''), '\\D', '', 'g'), 10) = $1
           LIMIT 1`,
          [cleanPhone10]
        )
        if (rows[0]) {
          return {
            ...rows[0],
            role: normalizeUserRole(rows[0].role),
            saved_addresses: Array.isArray(rows[0].saved_addresses) ? rows[0].saved_addresses : [],
          }
        }
      }
      return null
    } catch (err) {
      if (lookup.throwOnPgError) throw err
      console.warn("[lib/google-auth] getUserProfileFromNeon error:", err)
      return null
    }
  }

  const localUsers = Object.values(readLocalUsersMap())
  return (
    localUsers.find(
      (u) =>
        (userId && u.id === userId) ||
        (!isGoogleId && !userId && email && u.email?.toLowerCase() === email) ||
        (!isGoogleId &&
          !userId &&
          cleanPhone10.length === 10 &&
          (u.phone || "").replace(/\D/g, "").slice(-10) === cleanPhone10)
    ) || null
  )
}

export async function saveUserAddressesInNeon(input: {
  userId: string
  email?: string | null
  phone?: string | null
  name?: string | null
  addresses: unknown[]
  allowCreate?: boolean
}): Promise<void> {
  const now = new Date().toISOString()
  const pgEnabled = isPostgresConfigured()
  const isGoogleUser = input.userId.startsWith("usr_google_")
  const allowCreate = input.allowCreate ?? !isGoogleUser

  if (pgEnabled) {
    await ensureAuthTablesReady()
    if (isGoogleUser) {
      const rows = await queryNeon<{ id: string; google_sub: string | null }>(
        `SELECT id, google_sub FROM public.users WHERE id = $1 LIMIT 1`,
        [input.userId]
      )
      if (!rows[0] || !rows[0].google_sub) {
        throw new Error("GOOGLE_REAUTH_REQUIRED")
      }
      await queryNeon(
        `UPDATE public.users
         SET saved_addresses = $2::jsonb,
             name = COALESCE(NULLIF(name, ''), NULLIF($3, '')),
             updated_at = $4::timestamptz
         WHERE id = $1`,
        [input.userId, JSON.stringify(input.addresses || []), input.name || "", now]
      )
    } else if (!allowCreate) {
      await queryNeon(
        `UPDATE public.users
         SET saved_addresses = $2::jsonb,
             updated_at = $3::timestamptz
         WHERE id = $1`,
        [input.userId, JSON.stringify(input.addresses || []), now]
      )
    } else {
      await queryNeon(
        `INSERT INTO public.users (id, email, name, phone, role, auth_provider, saved_addresses, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'customer', 'phone_otp', $5::jsonb, $6::timestamptz, $6::timestamptz)
         ON CONFLICT (id) DO UPDATE SET
           saved_addresses = EXCLUDED.saved_addresses,
           name = COALESCE(NULLIF(public.users.name, ''), NULLIF(EXCLUDED.name, '')),
           updated_at = EXCLUDED.updated_at`,
        [
          input.userId,
          null,
          input.name || "Go-RoBo Maker",
          input.phone || null,
          JSON.stringify(input.addresses || []),
          now,
        ]
      )
    }
  }

  const users = readLocalUsersMap()
  const prev = users[input.userId]
  if (!pgEnabled && isGoogleUser && !prev) {
    throw new Error("GOOGLE_REAUTH_REQUIRED")
  }
  if (!allowCreate && !prev) {
    return
  }

  users[input.userId] = {
    id: input.userId,
    google_sub: prev?.google_sub || null,
    email: prev?.email ?? (isGoogleUser ? input.email?.toLowerCase() || null : null),
    name: prev?.name || input.name || "Go-RoBo Maker",
    phone: input.phone || prev?.phone || null,
    avatar_url: prev?.avatar_url || null,
    role: prev?.role || "customer",
    auth_provider: prev?.auth_provider || (isGoogleUser ? "google" : "phone_otp"),
    saved_addresses: input.addresses || [],
    created_at: prev?.created_at || now,
    updated_at: now,
  }
  writeLocalUsersMap(users, !pgEnabled)
}

export async function updateUserNameInNeon(input: {
  userId: string
  name?: string | null
  phone?: string | null
}): Promise<void> {
  if (!input.name) return
  const trimmedName = input.name.trim()
  if (!trimmedName) return
  const now = new Date().toISOString()
  const pgEnabled = isPostgresConfigured()
  const isGoogleUser = input.userId.startsWith("usr_google_")

  if (pgEnabled) {
    await ensureAuthTablesReady()
    if (isGoogleUser) {
      const updated = await queryNeon<{ id: string }>(
        `UPDATE public.users
         SET name = $2, updated_at = $3::timestamptz
         WHERE id = $1 AND google_sub IS NOT NULL
         RETURNING id`,
        [input.userId, trimmedName, now]
      )
      if (updated.length === 0) {
        throw new Error("GOOGLE_REAUTH_REQUIRED")
      }
    } else {
      await queryNeon(
        `INSERT INTO public.users (id, phone, name, role, auth_provider, saved_addresses, created_at, updated_at)
         VALUES ($1, $2, $3, 'customer', 'phone_otp', '[]'::jsonb, $4::timestamptz, $4::timestamptz)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           updated_at = EXCLUDED.updated_at`,
        [input.userId, input.phone || null, trimmedName, now]
      )
    }
  }

  const users = readLocalUsersMap()
  const prev = users[input.userId]
  if (prev) {
    users[input.userId] = { ...prev, name: trimmedName, updated_at: now }
    writeLocalUsersMap(users, !pgEnabled)
  } else if (!pgEnabled) {
    if (isGoogleUser) {
      throw new Error("GOOGLE_REAUTH_REQUIRED")
    }
    users[input.userId] = {
      id: input.userId,
      google_sub: null,
      email: null,
      name: trimmedName,
      phone: input.phone || null,
      avatar_url: null,
      role: "customer",
      auth_provider: "phone_otp",
      saved_addresses: [],
      created_at: now,
      updated_at: now,
    }
    writeLocalUsersMap(users, true)
  }
}
