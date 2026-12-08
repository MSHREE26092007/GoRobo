import crypto from "crypto"
import fs from "fs"
import os from "os"
import path from "path"
import type { NextRequest } from "next/server"
import { isPostgresConfigured, queryNeon } from "@/lib/postgres-db"
import { isSupabaseReachable } from "@/lib/supabase-server"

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

function getPrimarySettingsFile(): string {
  return path.join(process.cwd(), "data", "auth_settings.json")
}

function getTmpSettingsFile(): string {
  return path.join(os.tmpdir(), "gorobo-auth-settings.json")
}

function getPrimaryUsersFile(): string {
  return path.join(process.cwd(), "data", "neon_users_fallback.json")
}

function getTmpUsersFile(): string {
  return path.join(os.tmpdir(), "gorobo-neon-users.json")
}

function readLocalSettings(): Partial<GoogleAuthSettingsRecord> | null {
  for (const file of [getTmpSettingsFile(), getPrimarySettingsFile()]) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        return JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8")) as Partial<GoogleAuthSettingsRecord>
      }
    } catch {
      // try next path
    }
  }
  return null
}

function writeLocalSettings(settings: GoogleAuthSettingsRecord): void {
  const payload = JSON.stringify(settings, null, 2)
  try {
    const primary = getPrimarySettingsFile()
    const dir = path.dirname(primary)
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true })
    }
    fs.writeFileSync(/*turbopackIgnore: true*/ primary, payload, "utf-8")
    return
  } catch {
    // read-only container
  }
  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ getTmpSettingsFile(), payload, "utf-8")
  } catch {
    // ignore
  }
}

function readLocalUsersMap(): Record<string, NeonUserRecord> {
  for (const file of [getTmpUsersFile(), getPrimaryUsersFile()]) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        return JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8")) as Record<string, NeonUserRecord>
      }
    } catch {
      // try next
    }
  }
  return {}
}

function writeLocalUsersMap(users: Record<string, NeonUserRecord>): void {
  const payload = JSON.stringify(users, null, 2)
  try {
    const primary = getPrimaryUsersFile()
    const dir = path.dirname(primary)
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true })
    }
    fs.writeFileSync(/*turbopackIgnore: true*/ primary, payload, "utf-8")
    return
  } catch {
    // read-only FS
  }
  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ getTmpUsersFile(), payload, "utf-8")
  } catch {
    // ignore
  }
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
  const clientId = dbId || envClientId
  const clientSecret = dbSecret || envClientSecret

  let source: MaskedGoogleAuthStatus["source"] = "unconfigured"
  if (clientId && clientSecret) {
    if (dbId && dbSecret) source = "database"
    else if (envClientId && envClientSecret && !dbId && !dbSecret) source = "env"
    else source = "mixed"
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

  const next: GoogleAuthSettingsRecord = input.clear_all
    ? { google_client_id: "", google_client_secret: "", updated_at: now }
    : {
        google_client_id:
          input.google_client_id !== undefined
            ? String(input.google_client_id || "").trim()
            : current.record.google_client_id,
        google_client_secret: input.clear_client_secret
          ? ""
          : input.google_client_secret && input.google_client_secret.trim()
          ? input.google_client_secret.trim()
          : current.record.google_client_secret,
        updated_at: now,
      }

  writeLocalSettings(next)

  if (isPostgresConfigured()) {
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
    `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(googleUser.email)}`

  if (isPostgresConfigured()) {
    await ensureAuthTablesReady()
    const existing = await queryNeon<NeonUserRecord>(
      `SELECT id, google_sub, email, name, phone, avatar_url, role, auth_provider, saved_addresses, created_at, updated_at
       FROM public.users
       WHERE google_sub = $1 OR LOWER(email) = LOWER($2)
       LIMIT 1`,
      [googleUser.sub, googleUser.email]
    )

    if (existing[0]) {
      const row = existing[0]
      const preservedRole =
        row.role === "admin" || row.role === "delivery_agent" ? row.role : "customer"
      const updated = await queryNeon<NeonUserRecord>(
        `UPDATE public.users
         SET google_sub = COALESCE(google_sub, $2),
             email = $3,
             name = COALESCE(NULLIF($4, ''), name),
             avatar_url = COALESCE(NULLIF($5, ''), avatar_url),
             role = $6,
             auth_provider = 'google',
             updated_at = $7::timestamptz
         WHERE id = $1
         RETURNING id, google_sub, email, name, phone, avatar_url, role, auth_provider, saved_addresses, created_at, updated_at`,
        [row.id, googleUser.sub, googleUser.email, displayName, avatar, preservedRole, now]
      )
      return updated[0] || row
    }

    const inserted = await queryNeon<NeonUserRecord>(
      `INSERT INTO public.users (id, google_sub, email, name, avatar_url, role, auth_provider, saved_addresses, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'customer', 'google', '[]'::jsonb, $6::timestamptz, $6::timestamptz)
       RETURNING id, google_sub, email, name, phone, avatar_url, role, auth_provider, saved_addresses, created_at, updated_at`,
      [stableId, googleUser.sub, googleUser.email, displayName, avatar, now]
    )
    if (inserted[0]) return inserted[0]
  }

  const users = readLocalUsersMap()
  const existingLocal =
    Object.values(users).find(
      (u) => u.google_sub === googleUser.sub || u.email?.toLowerCase() === googleUser.email
    ) || null

  const record: NeonUserRecord = existingLocal
    ? {
        ...existingLocal,
        google_sub: existingLocal.google_sub || googleUser.sub,
        email: googleUser.email,
        name: displayName || existingLocal.name,
        avatar_url: avatar || existingLocal.avatar_url,
        role:
          existingLocal.role === "admin" || existingLocal.role === "delivery_agent"
            ? existingLocal.role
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
  writeLocalUsersMap(users)
  return record
}

export async function getUserProfileFromNeon(lookup: {
  userId?: string | null
  email?: string | null
  phone?: string | null
}): Promise<NeonUserRecord | null> {
  const userId = lookup.userId?.trim()
  const email = lookup.email?.trim().toLowerCase()
  const cleanPhone10 = (lookup.phone || "").replace(/\D/g, "").slice(-10)

  if (isPostgresConfigured()) {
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
      }
      if (email) {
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
      if (cleanPhone10.length === 10) {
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
    } catch (err) {
      console.warn("[lib/google-auth] getUserProfileFromNeon error:", err)
    }
  }

  const localUsers = Object.values(readLocalUsersMap())
  return (
    localUsers.find(
      (u) =>
        (userId && u.id === userId) ||
        (email && u.email?.toLowerCase() === email) ||
        (cleanPhone10.length === 10 &&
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
}): Promise<void> {
  const now = new Date().toISOString()
  if (isPostgresConfigured()) {
    await ensureAuthTablesReady()
    const existing = await getUserProfileFromNeon({
      userId: input.userId,
      email: input.email,
      phone: input.phone,
    })
    const targetId = existing?.id || input.userId
    await queryNeon(
      `INSERT INTO public.users (id, email, name, phone, role, auth_provider, saved_addresses, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'customer', $5, $6::jsonb, $7::timestamptz, $7::timestamptz)
       ON CONFLICT (id) DO UPDATE SET
         saved_addresses = EXCLUDED.saved_addresses,
         name = COALESCE(NULLIF(EXCLUDED.name, ''), public.users.name),
         updated_at = EXCLUDED.updated_at`,
      [
        targetId,
        input.email ? input.email.toLowerCase() : null,
        input.name || existing?.name || "Go-RoBo Maker",
        input.phone || existing?.phone || null,
        existing?.auth_provider || "phone_otp",
        JSON.stringify(input.addresses || []),
        now,
      ]
    )
  }

  const users = readLocalUsersMap()
  const prev = users[input.userId]
  users[input.userId] = {
    id: input.userId,
    google_sub: prev?.google_sub || null,
    email: input.email?.toLowerCase() || prev?.email || null,
    name: input.name || prev?.name || "Go-RoBo Maker",
    phone: input.phone || prev?.phone || null,
    avatar_url: prev?.avatar_url || null,
    role: prev?.role || "customer",
    auth_provider: prev?.auth_provider || "phone_otp",
    saved_addresses: input.addresses || [],
    created_at: prev?.created_at || now,
    updated_at: now,
  }
  writeLocalUsersMap(users)
}

export async function updateUserNameInNeon(input: {
  userId: string
  name?: string | null
}): Promise<void> {
  if (!input.name) return
  const now = new Date().toISOString()
  if (isPostgresConfigured()) {
    await ensureAuthTablesReady()
    await queryNeon(
      `UPDATE public.users SET name = $2, updated_at = $3::timestamptz WHERE id = $1`,
      [input.userId, input.name.trim(), now]
    )
  }
  const users = readLocalUsersMap()
  if (users[input.userId]) {
    users[input.userId] = { ...users[input.userId], name: input.name.trim(), updated_at: now }
    writeLocalUsersMap(users)
  }
}
