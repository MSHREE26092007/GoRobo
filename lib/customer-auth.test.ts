import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { createUserSessionToken } from "./security"
import { customerDestination } from "./customer-routes"
import { getAuthenticatedSession, isOrderOwnedBySession } from "./auth-server"
import { GOROBO_SUPABASE_URL, supabaseAuthConfig } from "./supabase-config"
import { getSupabaseProviders } from "./supabase-login"
import { invalidateSupabaseReachabilityCache, isSupabaseReachable } from "./supabase-server"
import { requireCustomer } from "./require-customer"
import { GET as startGoogle } from "@/app/api/auth/google/route"
import { POST as startEmail } from "@/app/api/auth/email/route"
import { GET as callback } from "@/app/auth/callback/route"
import { DELETE as signOut } from "@/app/api/auth/session/route"
import { proxy } from "@/proxy"
import { GET as readPhotos, POST as uploadPhotos } from "@/app/api/orders/received-photos/route"
import { syncPendingOrders } from "./order-mirror"

const jar = vi.hoisted(() => new Map<string, string>())
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
    get: (name: string) => jar.has(name) ? { name, value: jar.get(name) } : undefined,
    set: (name: string, value: string) => jar.set(name, value),
  }),
}))

const origin = "https://go-robo.vercel.app"
const cookie = "sb-iftjfycerfievnxmosjy-auth-token"
const user = {
  id: "customer-id", email: "customer@example.invalid",
  email_confirmed_at: "2026-03-10T12:00:00Z",
  app_metadata: { provider: "email" },
  user_metadata: { role: "admin", phone: "919876543210" },
}
const tokens = {
  access_token: "test-access", refresh_token: "test-refresh", token_type: "bearer",
  expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user,
}
const http = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", GOROBO_SUPABASE_URL)
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "")
  vi.stubEnv("SUPABASE_EMAIL_SIGN_IN_ENABLED", "true")
  vi.stubEnv("NEXT_PUBLIC_APP_URL", origin)
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "")
  vi.stubEnv("DATABASE_URL", "")
  vi.stubEnv("GOOGLE_CLIENT_ID", "")
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "")
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "")
  vi.stubGlobal("fetch", http)
  http.mockReset().mockImplementation(async () => {
    throw new Error("Unexpected outbound request")
  })
})

afterEach(() => {
  jar.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  invalidateSupabaseReachabilityCache()
})

describe("Go RoBo customer access", () => {
  it.each(["/dashboard", "/dashboard/orders", "/dashboard/billing", "/received-photos?code=GRB-456"])(
    "requires a verified session for %s and preserves the return path", async path => {
      jar.set("gorobo_user_session", "invalid")
      await expect(requireCustomer(path)).rejects.toMatchObject({
        digest: expect.stringContaining("/login?next=" + encodeURIComponent(path)),
      })
      expect(http).not.toHaveBeenCalled()
    }
  )

  it.each(["//outside.invalid", "https://outside.invalid", "/admin", "/login", "/\\outside.invalid", "/%2foutside"])(
    "rejects unsafe or unrelated destinations %s", path => {
      expect(customerDestination(path)).toBe("/dashboard/orders")
    }
  )

  it("allows an existing signed mobile session during a Supabase outage", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "")
    jar.set("gorobo_user_session", createUserSessionToken("9876543210", "usr_phone_9876543210"))
    const session = await requireCustomer("/dashboard")
    expect(session.provider).toBe("phone_otp")
    expect(isOrderOwnedBySession(session, { user_id: "different" })).toBe(false)
    expect(http).not.toHaveBeenCalled()
  })

  it("blocks signed-out photo reads and uploads before looking up the order", async () => {
    const url = origin + "/api/orders/received-photos?code=GRB-123"
    expect((await readPhotos(new NextRequest(url))).status).toBe(401)
    expect((await uploadPhotos(new NextRequest(url, { method: "POST" }))).status).toBe(401)
    expect(http).not.toHaveBeenCalled()
  })

  it("does not trust cookie data when the Auth server rejects the token", async () => {
    jar.set(cookie, JSON.stringify(tokens))
    http.mockResolvedValue(Response.json({ message: "session not found" }, { status: 401 }))
    await expect(requireCustomer("/dashboard")).rejects.toMatchObject({ digest: expect.stringContaining("/login?next=") })
    expect(String(http.mock.calls[0][0])).toBe(GOROBO_SUPABASE_URL + "/auth/v1/user")
  })

  it("requires a confirmed, non-anonymous user and ignores editable roles and phone numbers", async () => {
    jar.set(cookie, JSON.stringify(tokens))
    for (const invalid of [{ ...user, is_anonymous: true }, { ...user, email_confirmed_at: null }]) {
      http.mockResolvedValueOnce(Response.json(invalid))
      expect((await getAuthenticatedSession()).authenticated).toBe(false)
    }
    http.mockResolvedValueOnce(Response.json(user))
    const session = await requireCustomer("/dashboard/orders")
    expect(session).toMatchObject({ userId: user.id, role: "customer", verifiedPhone: null, provider: "supabase" })
    expect(isOrderOwnedBySession(session, { user_id: "other", customer_email: user.email })).toBe(false)
    expect(isOrderOwnedBySession(session, { phone: "9876543210" })).toBe(false)
    expect(isOrderOwnedBySession(session, { user_id: user.id })).toBe(true)
  })

  it("keeps the existing Google client when it already owns the storefront accounts", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "test.apps.googleusercontent.com")
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-only")
    const response = await startGoogle(new NextRequest(origin + "/api/auth/google?next=/dashboard"))
    const url = new URL(response.headers.get("location")!)
    expect(url.origin).toBe("https://accounts.google.com")
    expect(response.cookies.get("gorobo_google_oauth_state")?.httpOnly).toBe(true)
    expect(http).not.toHaveBeenCalled()
  })

  it("uses one project and a fixed callback for Google PKCE", async () => {
    http.mockResolvedValueOnce(Response.json({ external: { google: true } }))
    const response = await startGoogle(new NextRequest(origin + "/api/auth/google?next=/dashboard/billing"))
    const url = new URL(response.headers.get("location")!)
    expect(url.origin).toBe(GOROBO_SUPABASE_URL)
    expect(url.searchParams.get("redirect_to")).toBe(origin + "/auth/callback")
    expect(url.searchParams.get("provider")).toBe("google")
    expect(url.searchParams.has("code_challenge")).toBe(true)
    expect(jar.has(cookie + "-code-verifier")).toBe(true)
    expect(response.cookies.get("gorobo_auth_return")?.value).toBe("/dashboard/billing")
  })

  it("completes a passwordless callback with the real SSR cookie adapter and mocked Auth transport", async () => {
    http.mockResolvedValueOnce(Response.json({ external: { email: true } }))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json(tokens))
    const sent = await startEmail(new NextRequest(origin + "/api/auth/email", {
      method: "POST", headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({ email: user.email, next: "/received-photos?code=GRB-123" }),
    }))
    expect(sent.status).toBe(200)
    expect(new URL(String(http.mock.calls[1][0])).searchParams.get("redirect_to")).toBe(origin + "/auth/callback")
    const req = new NextRequest(origin + "/auth/callback?code=one-time-code")
    req.cookies.set("gorobo_auth_return", sent.cookies.get("gorobo_auth_return")!.value)
    req.cookies.set(cookie + "-code-verifier", jar.get(cookie + "-code-verifier")!)
    const response = await callback(req)
    expect(response.headers.get("location")).toBe(origin + "/received-photos?code=GRB-123")
    expect(response.headers.get("cache-control")).toContain("no-store")
    expect(response.cookies.get(cookie)).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" })
    expect(response.cookies.get("gorobo_user_session")?.maxAge).toBe(0)
    expect(response.cookies.get("gorobo_auth_return")?.maxAge).toBe(0)
  })

  it("rejects a cross-origin request before requesting a magic link", async () => {
    const res = await startEmail(new NextRequest(origin + "/api/auth/email", {
      method: "POST",
      headers: { origin: "https://outside.invalid", "Content-Type": "application/json" },
      body: JSON.stringify({ email: user.email }),
    }))
    expect(res.status).toBe(403)
    expect(http).not.toHaveBeenCalled()
  })

  it("does not set a session or leave the storefront when a callback fails", async () => {
    const res = await callback(new NextRequest(origin + "/auth/callback?error=denied&next=//outside.invalid"))
    const location = new URL(res.headers.get("location")!)
    expect(location.origin).toBe(origin)
    expect(location.pathname).toBe("/login")
    expect(location.searchParams.get("next")).toBe("/dashboard/orders")
    expect(res.cookies.has(cookie)).toBe(false)
    expect(res.headers.get("cache-control")).toContain("no-store")
    expect(http).not.toHaveBeenCalled()
  })

  it("does not expose delivery data to a customer requesting the admin listing", async () => {
    const request = new NextRequest(origin + "/api/orders/received-photos?all=1")
    request.cookies.set("gorobo_user_session", createUserSessionToken("9876543210", "usr_phone_9876543210"))
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "")
    expect((await readPhotos(request)).status).toBe(403)
  })

  it("keeps refreshed cookies private even when browsing a public page", async () => {
    const req = new NextRequest(origin + "/track")
    req.cookies.set(cookie, JSON.stringify({ ...tokens, expires_at: 1 }))
    http.mockResolvedValueOnce(Response.json(tokens))
    const response = await proxy(req)
    expect(response.cookies.get(cookie)?.httpOnly).toBe(true)
    expect(response.headers.get("Cache-Control")).toContain("no-store")
    expect(response.headers.get("Pragma")).toBe("no-cache")
  })

  it("clears local session cookies on sign-out even when Supabase is unavailable", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "")
    const req = new NextRequest(origin + "/api/auth/session", { method: "DELETE" })
    req.cookies.set(cookie + ".0", "part1")
    req.cookies.set(cookie + ".1", "part2")
    const res = await signOut(req)
    for (const name of [cookie + ".0", cookie + ".1", "gorobo_user_session", "gorobo_admin_session"]) {
      expect(res.cookies.get(name)?.maxAge).toBe(0)
    }
  })

  it("keeps private pages out of caches without requiring a sign-in on catalog pages", async () => {
    const page = await proxy(new NextRequest(origin + "/dashboard"))
    expect(page.headers.get("Cache-Control")).toContain("no-store")
    const catalog = await proxy(new NextRequest(origin))
    expect(catalog.headers.get("location")).toBeNull()
    expect(http).not.toHaveBeenCalled()
  })

  it("does not contact a different hosted project, even for the order mirror", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://unrelated.supabase.co")
    vi.stubEnv("GOROBO_ORDER_MIRROR_TOKEN", "test-only")
    expect(supabaseAuthConfig()).toBeNull()
    expect((await isSupabaseReachable()).reachable).toBe(false)
    expect(await getSupabaseProviders()).toEqual({ email: false, google: false })
    expect(await syncPendingOrders()).toBe(false)
    expect(http).not.toHaveBeenCalled()
  })

  it("does not report a rejected API key as healthy", async () => {
    http.mockResolvedValueOnce(new Response("", { status: 401 }))
    expect((await isSupabaseReachable(true)).reachable).toBe(false)
  })
})
