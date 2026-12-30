import { NextRequest } from "next/server"
import { getAuthenticatedSession } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { getUserProfileFromNeon } from "@/lib/google-auth"
import { readJsonStore, resolveLocalStorePaths } from "@/lib/local-store"
import { canonicalizePhoneIdentity } from "@/lib/orders-local"
import { createSupabaseServerClient, getSupabaseAdmin, isSupabaseCloudConfigured, isSupabaseReachable } from "@/lib/supabase-server"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, DELETE, OPTIONS")
}

/**
 * Returns the currently verified server session DTO (derived exclusively from
 * httpOnly Supabase SSR or HMAC user cookies, never localStorage).
 */
export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "auth-session",
    maxRequests: 120,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  const session = await getAuthenticatedSession(req)
  if (!session.authenticated || !session.userId) {
    return jsonWithCors(
      req,
      { authenticated: false, user: null },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    )
  }

  let savedAddresses: unknown[] = []
  let avatarUrl: string | undefined

  if (session.userId !== "admin") {
    const neonProfile = await getUserProfileFromNeon({
      userId: session.userId,
      email: session.verifiedEmail,
      phone: session.verifiedPhone,
    }).catch(() => null)

    if (neonProfile) {
      if (Array.isArray(neonProfile.saved_addresses)) {
        savedAddresses = neonProfile.saved_addresses
      }
      if (typeof neonProfile.avatar_url === "string" && neonProfile.avatar_url) {
        avatarUrl = neonProfile.avatar_url
      }
    } else if (isSupabaseCloudConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const health = await isSupabaseReachable()
        if (health.reachable) {
          const admin = getSupabaseAdmin()
          const { data: profile } = await admin
            .from("users")
            .select("saved_addresses, avatar_url")
            .eq("id", session.userId)
            .maybeSingle()
          if (profile && Array.isArray(profile.saved_addresses)) {
            savedAddresses = profile.saved_addresses
          }
          if (profile && typeof profile.avatar_url === "string") {
            avatarUrl = profile.avatar_url
          }
        }
      } catch {
        // ignore optional profile enrichment failures
      }
    }

    if (savedAddresses.length === 0) {
      const { data: localPhoneUsers } = readJsonStore<
        Record<string, { uid?: string; phone?: string; addresses?: unknown[] }>
      >(
        resolveLocalStorePaths("users_auth.json", "gorobo-users-auth.json"),
        {},
        (v): v is Record<string, { uid?: string; phone?: string; addresses?: unknown[] }> =>
          Boolean(v && typeof v === "object" && !Array.isArray(v))
      )
      const sessionPhoneKey = session.verifiedPhone ? canonicalizePhoneIdentity(session.verifiedPhone) : ""
      const directMatch =
        (sessionPhoneKey ? localPhoneUsers[sessionPhoneKey] : undefined) ||
        Object.values(localPhoneUsers).find(
          (rec) =>
            (rec?.uid && rec.uid === session.userId) ||
            (sessionPhoneKey && rec?.phone && canonicalizePhoneIdentity(rec.phone) === sessionPhoneKey)
        )
      if (directMatch && Array.isArray(directMatch.addresses)) {
        savedAddresses = directMatch.addresses
      }
    }
  }

  return jsonWithCors(
    req,
    {
      authenticated: true,
      user: {
        uid: session.userId,
        name: session.name || "Go-RoBo Maker",
        email: session.email || undefined,
        phone: session.phone || undefined,
        avatarUrl,
        role: session.role || "customer",
        authProvider: session.provider,
        savedAddresses,
      },
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  )
}

/**
 * Signs out the user and clears all session cookies server-side.
 */
export async function DELETE(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "auth-logout",
    maxRequests: 30,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const supabase = await createSupabaseServerClient()
    await supabase.auth.signOut({ scope: "local" })
  } catch {
    // proceed to expire cookies even if Supabase call errors
  }

  const res = jsonWithCors(req, { ok: true })
  const isProd = process.env.NODE_ENV === "production"

  res.cookies.set("gorobo_user_session", "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  })
  res.cookies.set("gorobo_google_oauth_state", "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  })
  res.cookies.set("gorobo_admin_session", "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  })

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

  return res
}
