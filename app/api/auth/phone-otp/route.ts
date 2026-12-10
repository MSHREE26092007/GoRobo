import { NextRequest } from "next/server"
import crypto from "crypto"
import { sendTwilioVerificationCode, checkTwilioVerificationCode, sendTwilioSms, isTelephonyConfigured } from "@/lib/twilio"
import { getSupabaseAdmin, isSupabaseCloudConfigured, isSupabaseReachable } from "@/lib/supabase-server"
import { createUserSessionToken } from "@/lib/security"
import { getAuthenticatedSession, type AuthenticatedSession } from "@/lib/auth-server"
import { guardApiRequest, checkDistributedRateLimit } from "@/lib/api-guard"
import { getClientIp } from "@/lib/rate-limit"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError, phoneOtpActionSchema } from "@/lib/validation"
import { getUserProfileFromNeon, saveUserAddressesInNeon, updateUserNameInNeon } from "@/lib/google-auth"
import { isPostgresConfigured, queryNeon } from "@/lib/postgres-db"
import { readJsonStore, resolveLocalStorePaths, writeJsonStore } from "@/lib/local-store"
import { isZohoCrmConfigured, upsertContactToZohoCrm } from "@/lib/zoho-crm"

/**
 * Go-RoBo Phone OTP Authentication & Saved Delivery Addresses Gateway
 * POST /api/auth/phone-otp
 */
export interface Address {
  id: string
  tag: "Lab / College" | "Home" | "Work" | "Workshop" | "Lab" | "College" | "Other"
  recipientName: string
  phone: string
  addressLine: string
  city: string
  state: string
  pincode: string
  landmark?: string
  mapsUrl?: string
  isDefault?: boolean
}

interface OtpEntry {
  otp: string
  expiresAt: number
  attempts: number
}

const otpCache = new Map<string, OtpEntry>()

function cleanPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2)
  }
  if (digits.length > 10) {
    return digits.slice(-10)
  }
  return digits
}

function getUsersStorePaths() {
  return resolveLocalStorePaths("users_auth.json", "gorobo-users-auth.json")
}

function readLocalUsers(): Record<string, Record<string, unknown>> {
  const { data } = readJsonStore<Record<string, Record<string, unknown>>>(
    getUsersStorePaths(),
    {},
    (v): v is Record<string, Record<string, unknown>> => Boolean(v && typeof v === "object" && !Array.isArray(v))
  )
  return data
}

function writeLocalUsers(data: Record<string, Record<string, unknown>>, required = false): void {
  writeJsonStore(getUsersStorePaths(), data, { required })
}

async function resolveAuthoritativeAddresses(
  session: AuthenticatedSession,
  storageKey: string,
  localUsers: Record<string, Record<string, unknown>>
): Promise<{ foundUser: boolean; addresses: Address[] }> {
  const pgEnabled = isPostgresConfigured()

  if (session.provider === "google") {
    const googleProfile = await getUserProfileFromNeon({
      userId: session.userId,
      throwOnPgError: pgEnabled,
    })
    if (googleProfile && Array.isArray(googleProfile.saved_addresses)) {
      return { foundUser: true, addresses: [...(googleProfile.saved_addresses as Address[])] }
    }
    return { foundUser: Boolean(googleProfile), addresses: [] }
  }

  if (session.provider === "supabase" && session.userId) {
    if (pgEnabled) {
      const existingNeon = await getUserProfileFromNeon({
        userId: session.userId,
        throwOnPgError: true,
      })
      if (existingNeon && Array.isArray(existingNeon.saved_addresses)) {
        return { foundUser: true, addresses: [...(existingNeon.saved_addresses as Address[])] }
      }
    }

    if (isSupabaseCloudConfigured()) {
      try {
        if ((await isSupabaseReachable()).reachable) {
          const admin = getSupabaseAdmin()
          const { data: profile } = await admin
            .from("users")
            .select("saved_addresses")
            .eq("id", session.userId)
            .maybeSingle()
          if (profile && Array.isArray(profile.saved_addresses)) {
            return { foundUser: true, addresses: [...(profile.saved_addresses as Address[])] }
          }
        }
      } catch {
        // fallback to local entry only when Supabase is unreachable
      }
    }
  } else if (session.userId) {
    const neonUser = await getUserProfileFromNeon({
      userId: session.userId,
      phone: session.verifiedPhone || session.phone,
      throwOnPgError: pgEnabled,
    })
    if (neonUser && Array.isArray(neonUser.saved_addresses)) {
      return { foundUser: true, addresses: [...(neonUser.saved_addresses as Address[])] }
    }
  }

  const localEntry = localUsers[storageKey] as { addresses?: Address[] } | undefined
  if (localEntry) {
    return {
      foundUser: true,
      addresses: Array.isArray(localEntry.addresses) ? [...localEntry.addresses] : [],
    }
  }

  return { foundUser: session.provider === "phone_otp" && pgEnabled, addresses: [] }
}

async function persistAuthoritativeAddresses(
  session: AuthenticatedSession,
  storageKey: string,
  localUsers: Record<string, Record<string, unknown>>,
  addresses: Address[],
  fallbackName?: string
): Promise<void> {
  const pgEnabled = isPostgresConfigured()
  const resolvedName = fallbackName || session.name || "Go-RoBo Maker"

  if (session.provider === "google" && session.userId) {
    // Handles both Neon Postgres (when configured) and neon_users_fallback.json (when Postgres is disabled)
    await saveUserAddressesInNeon({
      userId: session.userId,
      email: session.email,
      phone: session.phone,
      name: resolvedName,
      addresses,
      allowCreate: false,
    })
    return
  }

  if (session.provider === "supabase" && session.userId) {
    let supabaseSaved = false
    if (isSupabaseCloudConfigured()) {
      const admin = getSupabaseAdmin()
      const { error } = await admin
        .from("users")
        .update({ saved_addresses: addresses, updated_at: new Date().toISOString() })
        .eq("id", session.userId)
      if (error) {
        throw new Error(error.message)
      }
      supabaseSaved = true
    }

    if (pgEnabled) {
      await saveUserAddressesInNeon({
        userId: session.userId,
        email: null,
        phone: session.phone,
        name: resolvedName,
        addresses,
        allowCreate: false,
      })
    }

    const existing = (localUsers[storageKey] as Record<string, unknown> | undefined) || {
      uid: session.userId,
      phone: session.phone || "",
      name: resolvedName,
      email: session.email || "",
      created_at: new Date().toISOString(),
      role: "customer",
    }
    localUsers[storageKey] = {
      ...existing,
      addresses,
    }
    writeLocalUsers(localUsers, !pgEnabled && !supabaseSaved)
    return
  }

  // Verified phone_otp session — sync both Neon/fallback user store and phone store
  if (session.userId) {
    await saveUserAddressesInNeon({
      userId: session.userId,
      email: null,
      phone: session.verifiedPhone || session.phone,
      name: resolvedName,
      addresses,
      allowCreate: true,
    })
  }

  const existing = (localUsers[storageKey] as Record<string, unknown> | undefined) || {
    uid: session.userId,
    phone: session.verifiedPhone || session.phone || "",
    name: resolvedName,
    email: session.email || "",
    created_at: new Date().toISOString(),
    role: "customer",
  }
  localUsers[storageKey] = {
    ...existing,
    addresses,
  }
  writeLocalUsers(localUsers, false)
}

async function ensureOtpChallengesTable(): Promise<void> {
  await queryNeon(`
    CREATE TABLE IF NOT EXISTS public.phone_otp_challenges (
      phone text PRIMARY KEY,
      otp_hash text NOT NULL,
      expires_at timestamptz NOT NULL,
      attempts integer NOT NULL DEFAULT 0,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `)
}

function hashOtpChallenge(phone: string, otp: string): string {
  return crypto.createHash("sha256").update(`${phone}:${otp}`).digest("hex")
}

async function persistOtpChallenge(phone: string, otp: string, expiresAtMs: number): Promise<void> {
  otpCache.set(phone, { otp, expiresAt: expiresAtMs, attempts: 0 })
  if (isPostgresConfigured()) {
    try {
      await ensureOtpChallengesTable()
      await queryNeon(
        `INSERT INTO public.phone_otp_challenges (phone, otp_hash, expires_at, attempts, updated_at)
         VALUES ($1, $2, $3::timestamptz, 0, now())
         ON CONFLICT (phone) DO UPDATE SET
           otp_hash = EXCLUDED.otp_hash,
           expires_at = EXCLUDED.expires_at,
           attempts = 0,
           updated_at = now()`,
        [phone, hashOtpChallenge(phone, otp), new Date(expiresAtMs).toISOString()]
      )
    } catch (err) {
      console.warn("[phone-otp] Persist OTP challenge warning:", err)
    }
  }
}

async function consumeAndVerifyLocalOtp(
  phone: string,
  enteredOtp: string
): Promise<{ lockedOut: boolean; valid: boolean }> {
  if (isPostgresConfigured()) {
    try {
      await ensureOtpChallengesTable()
      const rows = await queryNeon<{ otp_hash: string; expires_at: string; attempts: number }>(
        `SELECT otp_hash, expires_at, attempts FROM public.phone_otp_challenges WHERE phone = $1 LIMIT 1`,
        [phone]
      )
      if (rows[0]) {
        const attempts = Number(rows[0].attempts || 0)
        if (attempts >= 5) {
          await queryNeon(`DELETE FROM public.phone_otp_challenges WHERE phone = $1`, [phone])
          otpCache.delete(phone)
          return { lockedOut: true, valid: false }
        }
        const expiresAt = new Date(rows[0].expires_at).getTime()
        if (!Number.isNaN(expiresAt) && expiresAt > Date.now() && rows[0].otp_hash === hashOtpChallenge(phone, enteredOtp)) {
          await queryNeon(`DELETE FROM public.phone_otp_challenges WHERE phone = $1`, [phone])
          otpCache.delete(phone)
          return { lockedOut: false, valid: true }
        }
        await queryNeon(
          `UPDATE public.phone_otp_challenges SET attempts = attempts + 1, updated_at = now() WHERE phone = $1`,
          [phone]
        )
      }
    } catch (err) {
      console.warn("[phone-otp] Verify OTP challenge warning:", err)
    }
  }

  const cached = otpCache.get(phone)
  if (cached && cached.attempts >= 5) {
    otpCache.delete(phone)
    return { lockedOut: true, valid: false }
  }
  if (cached && cached.otp === enteredOtp && cached.expiresAt > Date.now()) {
    otpCache.delete(phone)
    return { lockedOut: false, valid: true }
  }
  if (cached) cached.attempts += 1
  return { lockedOut: false, valid: false }
}

async function deleteOtpChallenge(phone: string): Promise<void> {
  otpCache.delete(phone)
  if (isPostgresConfigured()) {
    try {
      await ensureOtpChallengesTable()
      await queryNeon(`DELETE FROM public.phone_otp_challenges WHERE phone = $1`, [phone])
    } catch {
      // ignore cleanup error
    }
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "POST, OPTIONS")
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "phone-otp-gateway",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = phoneOtpActionSchema.safeParse(rawBody)

    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const body = parsed.data
    const isProd = process.env.NODE_ENV === "production"
    const isDev = process.env.NODE_ENV === "development"

    // 1. LOGOUT
    if (body.action === "logout") {
      const res = jsonWithCors(req, { success: true, message: "Signed out" })
      res.cookies.set("gorobo_user_session", "", {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      })
      return res
    }

    // 2. SEND OTP
    if (body.action === "send-otp") {
      const ip = getClientIp(req)
      const phone = cleanPhone(body.phone)

      if (phone.length !== 10) {
        return jsonWithCors(
          req,
          { success: false, error: "Please enter a valid 10-digit mobile number." },
          { status: 400 }
        )
      }

      const rl = await checkDistributedRateLimit(`otp:send:${ip}:${phone}`, 5, 10 * 60 * 1000)
      if (!rl.allowed) {
        return jsonWithCors(
          req,
          { success: false, error: "Too many OTP requests. Please wait before trying again." },
          { status: 429 }
        )
      }

      // Cryptographically secure 6-digit OTP persisted across workers when Postgres is configured
      const otp = crypto.randomInt(100000, 1000000).toString()
      const expiresAt = Date.now() + 5 * 60 * 1000
      await persistOtpChallenge(phone, otp, expiresAt)

      const verifyResult = await sendTwilioVerificationCode(phone)
      let smsResult: { success: boolean; sid?: string; simulated?: boolean } = verifyResult
      if (!verifyResult.success || verifyResult.simulated) {
        const smsMessage = `Your Go-RoBo verification code is ${otp}. Valid for 5 minutes. Do not share this code.`
        smsResult = await sendTwilioSms(phone, smsMessage)
      }

      if (!isDev && (!smsResult.success || smsResult.simulated)) {
        await deleteOtpChallenge(phone)
        return jsonWithCors(
          req,
          {
            success: false,
            error: "SMS OTP delivery is currently unavailable. Please sign in with Google or try again shortly.",
          },
          { status: 503 }
        )
      }

      return jsonWithCors(req, {
        success: true,
        message: `Verification code sent to +91 ${phone.slice(0, 5)} ${phone.slice(5)}.`,
        phone,
        expiresInSeconds: 300,
        devHint: isDev ? `(Dev Test OTP: ${otp})` : undefined,
        simulated: smsResult.simulated,
      })
    }

    // 3. VERIFY OTP
    if (body.action === "verify-otp") {
      const ip = getClientIp(req)
      const phone = cleanPhone(body.phone)
      const enteredOtp = body.otp.trim()
      const customerName = String(body.name || "").trim()

      if (phone.length !== 10) {
        return jsonWithCors(
          req,
          { success: false, error: "Valid 10-digit phone number is required." },
          { status: 400 }
        )
      }

      if (!customerName) {
        return jsonWithCors(
          req,
          { success: false, error: "Full name is required to set up your maker profile." },
          { status: 400 }
        )
      }

      const verifyRl = await checkDistributedRateLimit(`otp:verify:${ip}:${phone}`, 10, 10 * 60 * 1000)
      if (!verifyRl.allowed) {
        return jsonWithCors(
          req,
          { success: false, error: "Too many verification attempts. Please request a new OTP later." },
          { status: 429 }
        )
      }

      let isApproved = false
      const verifyCheck = await checkTwilioVerificationCode(phone, enteredOtp)
      if (verifyCheck.success && verifyCheck.approved) {
        isApproved = true
        await deleteOtpChallenge(phone)
      }

      const isMasterDevCode =
        isDev && !isTelephonyConfigured() && enteredOtp === "123456"
      let isLocalOtpValid = false
      if (!isApproved && !isMasterDevCode) {
        const localVerify = await consumeAndVerifyLocalOtp(phone, enteredOtp)
        if (localVerify.lockedOut) {
          return jsonWithCors(
            req,
            { success: false, error: "Too many incorrect attempts. Please request a fresh OTP." },
            { status: 429 }
          )
        }
        isLocalOtpValid = localVerify.valid
      } else if (isMasterDevCode) {
        await deleteOtpChallenge(phone)
      }

      if (!isApproved && !isLocalOtpValid && !isMasterDevCode) {
        return jsonWithCors(
          req,
          { success: false, error: "Invalid or expired verification code. Please check and try again." },
          { status: 400 }
        )
      }

      const userId = `usr_phone_${phone}`
      const userEmail = `${phone}@gorobo.in`
      const avatarSeed = crypto.createHash("sha256").update(userId).digest("hex").slice(0, 16)
      const avatarUrl = `https://api.dicebear.com/7.x/bottts/svg?seed=${avatarSeed}`

      const localUsers = readLocalUsers()
      const existing = (localUsers[phone] as {
        uid: string
        phone: string
        name: string
        email: string
        avatar_url: string
        created_at: string
        role: "customer"
        addresses: Address[]
      }) || {
        uid: userId,
        phone,
        name: customerName,
        email: userEmail,
        avatar_url: avatarUrl,
        created_at: new Date().toISOString(),
        role: "customer" as const,
        addresses: [],
      }

      if (customerName) {
        existing.name = customerName
      }
      // Never allow privilege escalation on phone login
      existing.role = "customer"

      await saveUserAddressesInNeon({
        userId: existing.uid,
        email: null,
        phone,
        name: existing.name,
        addresses: existing.addresses || [],
        allowCreate: true,
      }).catch(() => {})

      localUsers[phone] = existing
      writeLocalUsers(localUsers)

      if (isSupabaseCloudConfigured() && (await isSupabaseReachable()).reachable) {
        try {
          const admin = getSupabaseAdmin()
          const { data: list } = await admin.auth.admin.listUsers()
          const found = list?.users?.find(
            (u) =>
              u.email === userEmail ||
              u.phone === `+91${phone}` ||
              u.user_metadata?.phone === phone
          )

          if (!found) {
            await admin.auth.admin.createUser({
              email: userEmail,
              phone: `+91${phone}`,
              email_confirm: true,
              phone_confirm: true,
              app_metadata: { role: "customer" },
              user_metadata: {
                full_name: existing.name,
                phone,
                addresses: existing.addresses || [],
              },
            })
          } else if (Array.isArray(found.user_metadata?.addresses)) {
            existing.addresses = found.user_metadata.addresses as Address[]
            localUsers[phone] = existing
            writeLocalUsers(localUsers)
          }
        } catch {
          // Safe fallback if optional Supabase sync fails
        }
      }

      if (isZohoCrmConfigured()) {
        await upsertContactToZohoCrm({
          name: existing.name,
          phone: existing.phone,
          email: existing.email,
          source: "Phone OTP Sign-In",
        }).catch(() => {})
      }

      const token = createUserSessionToken(phone, userId)
      const res = jsonWithCors(
        req,
        {
          success: true,
          message: "Successfully verified and signed in.",
          user: existing,
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      )

      // Clear any stale Supabase auth cookies so the newly verified OTP session owns auth
      for (const cookie of req.cookies.getAll()) {
        if (cookie.name.startsWith("sb-")) {
          res.cookies.set(cookie.name, "", {
            httpOnly: true,
            secure: isProd,
            sameSite: "lax",
            path: "/",
            maxAge: 0,
          })
        }
      }

      res.cookies.set("gorobo_user_session", token, {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge: 30 * 24 * 60 * 60,
      })

      return res
    }

    // 4. AUTHENTICATED PROFILE & ADDRESS MUTATIONS (STRICTLY bound to verified session ID/phone!)
    const session = await getAuthenticatedSession(req)
    if (!session.authenticated || !session.userId) {
      return jsonWithCors(
        req,
        { success: false, error: "Authentication required to manage profile or delivery addresses." },
        { status: 401 }
      )
    }

    // Never trust top-level body.phone as an account lookup key for Google or Supabase accounts.
    const rawSessionPhone = session.verifiedPhone || session.phone || ""
    const sessionPhone = rawSessionPhone ? cleanPhone(rawSessionPhone) : ""
    if (session.provider === "phone_otp" && sessionPhone.length !== 10) {
      return jsonWithCors(
        req,
        { success: false, error: "Unauthorized session for this phone number." },
        { status: 403 }
      )
    }

    const storageKey =
      session.provider === "phone_otp" ? sessionPhone : session.userId
    const pgEnabled = isPostgresConfigured()

    if (body.action === "save-address") {
      const addressData = body.address
      const localUsers = readLocalUsers()
      const { addresses } = await resolveAuthoritativeAddresses(session, storageKey, localUsers)
      const recipientNameFallback =
        session.name || addressData.recipientName || addressData.fullName || "Maker"
      const recipientPhone = cleanPhone(addressData.phone || sessionPhone || "")

      const addressId =
        addressData.id || `addr_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`

      const isFirst = addresses.length === 0
      const newAddress: Address = {
        id: addressId,
        tag: addressData.tag || "Home",
        recipientName: (addressData.recipientName || addressData.fullName || recipientNameFallback).trim(),
        phone: recipientPhone,
        addressLine: (addressData.addressLine || addressData.addressLine1 || "").trim(),
        city: addressData.city.trim(),
        state: addressData.state.trim(),
        pincode: addressData.pincode.trim(),
        landmark: (addressData.landmark || "").trim(),
        mapsUrl: (addressData.mapsUrl || "").trim(),
        isDefault: addressData.isDefault ?? isFirst,
      }

      if (newAddress.isDefault) {
        addresses.forEach((a) => (a.isDefault = false))
      }

      const existingIdx = addresses.findIndex((a) => a.id === addressId)
      if (existingIdx >= 0) {
        addresses[existingIdx] = newAddress
      } else {
        addresses.unshift(newAddress)
      }

      await persistAuthoritativeAddresses(session, storageKey, localUsers, addresses, recipientNameFallback)

      return jsonWithCors(req, {
        success: true,
        message: "Address saved successfully.",
        address: newAddress,
        addresses,
      })
    }

    if (body.action === "delete-address") {
      const localUsers = readLocalUsers()
      const { foundUser, addresses } = await resolveAuthoritativeAddresses(session, storageKey, localUsers)
      if (!foundUser) {
        return jsonWithCors(req, { success: false, error: "User not found." }, { status: 404 })
      }

      const nextAddresses = addresses.filter((a) => a.id !== body.addressId)
      await persistAuthoritativeAddresses(session, storageKey, localUsers, nextAddresses)

      return jsonWithCors(req, {
        success: true,
        message: "Address removed.",
        addresses: nextAddresses,
      })
    }

    if (body.action === "set-default-address") {
      const localUsers = readLocalUsers()
      const { foundUser, addresses } = await resolveAuthoritativeAddresses(session, storageKey, localUsers)
      if (!foundUser) {
        return jsonWithCors(req, { success: false, error: "User not found." }, { status: 404 })
      }

      const nextAddresses = addresses.map((a) => ({
        ...a,
        isDefault: a.id === body.addressId,
      }))
      await persistAuthoritativeAddresses(session, storageKey, localUsers, nextAddresses)

      return jsonWithCors(req, {
        success: true,
        message: "Default address updated.",
        addresses: nextAddresses,
      })
    }

    if (body.action === "update-profile") {
      if (body.name && session.provider === "google") {
        await updateUserNameInNeon({
          userId: session.userId,
          name: body.name,
        })
        return jsonWithCors(req, { success: true, message: "Profile updated." })
      }

      if (body.name && pgEnabled && session.provider === "phone_otp") {
        await updateUserNameInNeon({
          userId: session.userId,
          name: body.name,
          phone: sessionPhone || null,
        })
      }

      if (isSupabaseCloudConfigured() && session.provider === "supabase") {
        const admin = getSupabaseAdmin()
        const updateFields: Record<string, unknown> = { updated_at: new Date().toISOString() }
        if (body.name) updateFields.name = body.name
        const { error } = await admin.from("users").update(updateFields).eq("id", session.userId)
        if (error) {
          throw new Error(error.message)
        }
        if (body.name && pgEnabled) {
          await updateUserNameInNeon({
            userId: session.userId,
            name: body.name,
            phone: session.phone,
          }).catch(() => {})
        }
      }

      const localUsers = readLocalUsers()
      const existingUser = (localUsers[storageKey] as Record<string, unknown>) || {
        uid: session.userId,
        phone: sessionPhone || session.phone || "",
      }
      if (body.name) existingUser.name = body.name
      if (body.email && session.provider === "phone_otp") existingUser.email = body.email
      localUsers[storageKey] = existingUser
      writeLocalUsers(localUsers, !pgEnabled && session.provider !== "supabase")

      return jsonWithCors(req, { success: true, message: "Profile updated." })
    }

    return jsonWithCors(req, { success: false, error: "Unknown action" }, { status: 400 })
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "GOOGLE_REAUTH_REQUIRED") {
      return jsonWithCors(
        req,
        { success: false, error: "Google profile session needs refresh. Please sign in with Google again." },
        { status: 401 }
      )
    }
    console.error("[phone-otp route error]:", err)
    return jsonWithCors(req, { success: false, error: "Internal server error" }, { status: 500 })
  }
}
