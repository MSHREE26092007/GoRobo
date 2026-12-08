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
        name: "Go-RoBo Admin",
        role: "admin",
        provider: "admin_key",
      }
    }
  }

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

        return {
          authenticated: true,
          userId: user.id,
          email: user.email || null,
          phone: dbPhone,
          name: dbName,
          role,
          provider: "supabase",
        }
      }
    }
  } catch {
    // No valid Supabase SSR cookie session
  }

  // 3. Signed httpOnly session cookie (Google OAuth or Phone OTP)
  try {
    let token: string | undefined
    if (req && req instanceof NextRequest) {
      token = req.cookies.get("gorobo_user_session")?.value
    } else {
      const cookieStore = await cookies()
      token = cookieStore.get("gorobo_user_session")?.value
    }

    const verified = parseVerifiedUserSessionToken(token)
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
        email: verified.email || null,
        phone: verified.phone || null,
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

      return {
        authenticated: true,
        userId,
        email,
        phone,
        name,
        role,
        provider: verified.provider === "google" ? "google" : "phone_otp",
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
    name: null,
    role: null,
    provider: null,
  }
}
