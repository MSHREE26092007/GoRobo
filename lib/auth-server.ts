import { cookies } from "next/headers"
import { NextRequest } from "next/server"
import {
  createSupabaseServerClient,
  getSupabaseAdmin,
  isSupabaseCloudConfigured,
  isSupabaseReachable,
} from "@/lib/supabase-server"
import { parseVerifiedUserSessionToken, verifyAdminRequest } from "@/lib/security"
import { getUserProfileFromNeon } from "@/lib/google-auth"

export type AuthenticatedRole = "admin" | "delivery_agent" | "customer"

export interface AuthenticatedSession {
  authenticated: boolean
  userId: string | null
  email: string | null
  phone: string | null
  verifiedEmail?: string | null
  verifiedPhone?: string | null
  name: string | null
  role: AuthenticatedRole | null
  provider: "google" | "supabase" | "phone_otp" | "admin_key" | null
}

function normalizeRole(raw?: unknown): AuthenticatedRole {
  if (raw === "admin") return "admin"
  if (raw === "delivery_agent" || raw === "delivery") return "delivery_agent"
  return "customer"
}

/**
 * Resolves the verified caller session strictly on the server from:
 *  1) Signed httpOnly admin cookie / Authorization / x-admin-key
 *  2) @supabase/ssr verified `supabase.auth.getUser()` (never unverified getSession())
 *  3) Signed httpOnly `gorobo_user_session` OTP token cookie
 *
 * NEVER trusts client-supplied `userId`, `role`, or localStorage payloads.
 */
export async function getAuthenticatedSession(
  req?: NextRequest | Request | null
): Promise<AuthenticatedSession> {
  // 1. Admin credential / session check
  if (req && req instanceof NextRequest && verifyAdminRequest(req)) {
    return {
      authenticated: true,
      userId: "admin",
      email: null,
      phone: null,
      verifiedEmail: null,
      verifiedPhone: null,
      name: "Go-RoBo Admin",
      role: "admin",
      provider: "admin_key",
    }
  }

  // Fallback header/cookie check when called with plain Request
  if (req && !(req instanceof NextRequest)) {
    const reqForAdmin = new NextRequest(req.url, { headers: req.headers })
    if (verifyAdminRequest(reqForAdmin)) {
      return {
        authenticated: true,
        userId: "admin",
        email: null,
        phone: null,
        verifiedEmail: null,
        verifiedPhone: null,
        name: "Go-RoBo Admin",
        role: "admin",
        provider: "admin_key",
      }
    }
  }

  // Read signed httpOnly user session cookie up front so a newer Google/OTP sign-in
  // is never overridden by an older Supabase cookie left in the same browser.
  let signedToken: string | undefined
  try {
    if (req && req instanceof NextRequest) {
      signedToken = req.cookies.get("gorobo_user_session")?.value
    } else {
      const cookieStore = await cookies()
      signedToken = cookieStore.get("gorobo_user_session")?.value
    }
  } catch {
    signedToken = undefined
  }
  const verifiedCustomSession = parseVerifiedUserSessionToken(signedToken)

  // 2. Supabase SSR Auth (only attempt if a Supabase session cookie exists and Supabase is reachable)
  try {
    const cookieList =
      req && req instanceof NextRequest
        ? req.cookies.getAll()
        : (await cookies()).getAll()
    const hasSupabaseCookie = cookieList.some(
      (c) => c.name.startsWith("sb-") && Boolean(c.value)
    )

    if (hasSupabaseCookie && (await isSupabaseReachable()).reachable) {
      const supabase = await createSupabaseServerClient()
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser()

      if (!error && user) {
        const sbSignInMs = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) || 0 : 0
        const customIsNewer =
          Boolean(verifiedCustomSession) &&
          verifiedCustomSession!.issuedAt >= sbSignInMs

        if (!customIsNewer) {
          // Never read role from user_metadata (client-writable). Only trust app_metadata or DB profile.
          let role: AuthenticatedRole = normalizeRole(user.app_metadata?.role)
          let dbName: string | null =
            (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
            (typeof user.user_metadata?.name === "string" && user.user_metadata.name) ||
            null
          let dbPhone: string | null = user.phone || null

          if (isSupabaseCloudConfigured() && (await isSupabaseReachable()).reachable) {
            try {
              const admin = getSupabaseAdmin()
              const { data: profile } = await admin
                .from("users")
                .select("role, name, phone")
                .eq("id", user.id)
                .maybeSingle()

              if (profile) {
                if (profile.role === "admin" || profile.role === "delivery_agent") {
                  role = profile.role
                }
                if (profile.name) dbName = profile.name
                if (profile.phone) dbPhone = profile.phone
              }
            } catch {
              // Graceful fallback if public.users row doesn't exist yet
            }
          }

          const verifiedPhone = user.phone || null
          const verifiedEmail =
            user.email && (Boolean(user.email_confirmed_at) || user.app_metadata?.provider === "google")
              ? user.email
              : null

          return {
            authenticated: true,
            userId: user.id,
            email: user.email || null,
            phone: dbPhone,
            verifiedEmail,
            verifiedPhone,
            name: dbName,
            role,
            provider: "supabase",
          }
        }
      }
    }
  } catch {
    // No valid Supabase SSR cookie session
  }

  // 3. Signed httpOnly session cookie (Google OAuth or Phone OTP)
  try {
    const verified = verifiedCustomSession
    if (verified) {
      let role: AuthenticatedRole = "customer"
      let name: string | null = verified.name || "Go-RoBo Maker"
      let email: string | null = verified.email || null
      let phone: string | null = verified.phone || null
      let userId: string =
        verified.userId ||
        (verified.phone ? `phone:${verified.phone.replace(/\D/g, "").slice(-10)}` : "")

      // Prefer Neon Postgres user record (always live even when Supabase is paused)
      const neonProfile = await getUserProfileFromNeon({
        userId: verified.userId || null,
        email: verified.provider === "google" ? null : verified.email || null,
        phone: verified.provider === "google" ? null : verified.phone || null,
      }).catch(() => null)

      if (neonProfile) {
        userId = neonProfile.id || userId
        role = normalizeRole(neonProfile.role)
        if (neonProfile.name) name = neonProfile.name
        if (neonProfile.email) email = neonProfile.email
        if (neonProfile.phone) phone = neonProfile.phone
      } else if (isSupabaseCloudConfigured() && (await isSupabaseReachable()).reachable) {
        try {
          const admin = getSupabaseAdmin()
          const clean10 = verified.phone.replace(/\D/g, "").slice(-10)
          const query = verified.userId
            ? admin.from("users").select("id, role, name, email, phone").eq("id", verified.userId).maybeSingle()
            : clean10
            ? admin.from("users").select("id, role, name, email, phone").ilike("phone", `%${clean10}`).maybeSingle()
            : null

          if (query) {
            const { data: profile } = await query
            if (profile) {
              role = normalizeRole(profile.role)
              if (profile.name) name = profile.name
              if (profile.email) email = profile.email
              if (profile.phone) phone = profile.phone
            }
          }
        } catch {
          // ignore DB lookup failure
        }
      }

      const provider = verified.provider === "google" ? "google" : "phone_otp"
      return {
        authenticated: true,
        userId,
        email,
        phone,
        verifiedEmail: provider === "google" ? verified.email || null : null,
        verifiedPhone: provider === "phone_otp" ? verified.phone || null : null,
        name,
        role,
        provider,
      }
    }
  } catch {
    // ignore cookie errors
  }

  return {
    authenticated: false,
    userId: null,
    email: null,
    phone: null,
    verifiedEmail: null,
    verifiedPhone: null,
    name: null,
    role: null,
    provider: null,
  }
}

/**
 * Checks whether an authenticated session owns a target order using verified credentials only
 * (never editable profile phone/email fields).
 */
export function isOrderOwnedBySession(
  session: AuthenticatedSession,
  order: { user_id?: string | null; phone?: string | null; customer_email?: string | null }
): boolean {
  if (!session.authenticated || !session.userId) return false
  if (session.role === "admin") return true
  if (order.user_id && order.user_id === session.userId) return true

  const verifiedDigits = (session.verifiedPhone || "").replace(/\D/g, "")
  const orderDigits = (order.phone || "").replace(/\D/g, "")
  if (verifiedDigits && orderDigits) {
    if (verifiedDigits === orderDigits) return true
    if (verifiedDigits.slice(-10).length === 10 && verifiedDigits.slice(-10) === orderDigits.slice(-10)) {
      return true
    }
  }

  if (
    session.verifiedEmail &&
    order.customer_email &&
    session.verifiedEmail.trim().toLowerCase() === order.customer_email.trim().toLowerCase()
  ) {
    return true
  }

  return false
}

/**
 * Checks whether a request belongs to an authorized administrator either via
 * operator key/admin session (`verifyAdminRequest`) or a verified Supabase/Neon admin session.
 */
export async function isAuthorizedAdminRequest(
  req?: NextRequest | Request | null
): Promise<boolean> {
  if (req && req instanceof NextRequest && verifyAdminRequest(req)) {
    return true
  }
  const session = await getAuthenticatedSession(req)
  return Boolean(session.authenticated && session.role === "admin")
}
