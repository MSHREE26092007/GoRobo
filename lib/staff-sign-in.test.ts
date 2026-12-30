import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { getAuthenticatedSession, isAuthorizedAdminRequest } from "@/lib/auth-server"
import { createOAuthUserSessionToken, createUserSessionToken } from "@/lib/security"
import { POST as adminAuth } from "@/app/api/admin/auth/route"
import { GET as startGoogle } from "@/app/api/auth/google/route"
import { GET as finishGoogle } from "@/app/api/auth/google/callback/route"
import AdminPage from "@/app/admin/page"

const browser = vi.hoisted(() => ({ session: "" }))
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => (name === "gorobo_user_session" && browser.session ? { name, value: browser.session } : undefined),
    getAll: () => [],
    set: () => {},
  }),
}))
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`sent to ${to}`) } }))
vi.mock("@/app/admin/AdminClientDashboard", () => ({ AdminClientDashboard: () => null }))

const SITE = "https://go-robo.vercel.app"
const OWNER = "owner@example.com"
const DAY = 24 * 60 * 60 * 1000
let users: Record<string, unknown>[] = []

beforeEach(() => {
  vi.stubEnv("STAFF_EMAILS", OWNER)
  vi.stubEnv("DATABASE_URL", "postgresql://user:pass@db.example.invalid/shop")
  vi.stubEnv("GOOGLE_CLIENT_ID", "client.apps.googleusercontent.com")
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret")
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "")
  users = []
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const address = String(url)
    if (address.startsWith("https://db.example.invalid/")) {
      const { query } = JSON.parse(String(init?.body))
      return Response.json({ rows: /FROM public\.users/.test(query) ? users : /INSERT INTO public\.users/.test(query) ? [{ id: "usr_google_1", email: google.email, name: "Someone", role: "customer" }] : [] })
    }
    if (address === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "t" })
    if (address === "https://openidconnect.googleapis.com/v1/userinfo") return Response.json(google)
    throw new Error(`Unexpected request to ${address}`)
  }))
  vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.spyOn(console, "error").mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })

let google = { sub: "1", email: OWNER, email_verified: true, name: "Someone" }
const signedIn = (token: string, path = "/api/admin/components") => new NextRequest(SITE + path, { headers: { cookie: `gorobo_user_session=${token}` } })
const withGoogle = (email: string) => signedIn(createOAuthUserSessionToken({ userId: "usr_google_1", email }))

describe("staff who sign in with Google", () => {
  it("get in when their email is on the list", async () => {
    expect(await isAuthorizedAdminRequest(withGoogle(OWNER))).toBe(true)
    expect(await getAuthenticatedSession(withGoogle(OWNER))).toMatchObject({ role: "admin", provider: "google", verifiedEmail: OWNER })
  })

  it.each([" Owner@Example.com ", "a@example.com, owner@example.com", "a@example.com\nowner@example.com", "a@example.com;owner@example.com"])("may be listed as %j", async (list) => {
    vi.stubEnv("STAFF_EMAILS", list)
    expect(await isAuthorizedAdminRequest(withGoogle(OWNER))).toBe(true)
  })

  it.each([["another address", "stranger@example.com"], ["a longer address", "xowner@example.com"], ["an address that only starts the same", "owner@example.com.evil.test"]])("stay out with %s", async (_, email) => {
    expect(await isAuthorizedAdminRequest(withGoogle(email))).toBe(false)
  })

  it.each(["", " , ", "*", "@example.com", "example.com", "undefined"])("let nobody in when the list is %j", async (list) => {
    vi.stubEnv("STAFF_EMAILS", list)
    expect(await isAuthorizedAdminRequest(withGoogle(OWNER))).toBe(false)
  })

  it("lose access as soon as they are taken off the list", async () => {
    const request = withGoogle(OWNER)
    vi.stubEnv("STAFF_EMAILS", "someone.else@example.com")
    expect(await isAuthorizedAdminRequest(request)).toBe(false)
  })

  it("sign in again after 7 days, like with the password", async () => {
    const token = createOAuthUserSessionToken({ userId: "usr_google_1", email: OWNER })
    const now = Date.now()
    vi.useFakeTimers({ toFake: ["Date"], now: now + 6.9 * DAY })
    expect(await isAuthorizedAdminRequest(signedIn(token))).toBe(true)
    vi.setSystemTime(now + 7.1 * DAY)
    expect(await isAuthorizedAdminRequest(signedIn(token))).toBe(false)
    expect((await getAuthenticatedSession(signedIn(token))).role).toBe("customer")
  })

  it("cannot be copied by a phone customer who saved a staff email in their profile", async () => {
    users = [{ id: "u1", email: OWNER, role: "customer", phone: "+919876543210" }]
    const request = signedIn(createUserSessionToken("+919876543210", "u1"))
    expect(await getAuthenticatedSession(request)).toMatchObject({ role: "customer", provider: "phone_otp" })
    expect(await isAuthorizedAdminRequest(request)).toBe(false)
  })

  it("cannot be copied by changing the cookie", async () => {
    const [time, , signature] = createOAuthUserSessionToken({ userId: "usr_google_1", email: "stranger@example.com" }).split(".")
    const forged = Buffer.from(`gusr:${JSON.stringify({ uid: "usr_google_1", email: OWNER, provider: "google", ts: time })}`).toString("base64url")
    expect(await isAuthorizedAdminRequest(signedIn(`${time}.${forged}.${signature}`))).toBe(false)
  })
})

describe("the way through Google", () => {
  const goThrough = async (next: string, answer = "code=abc") => {
    const start = await startGoogle(new NextRequest(`${SITE}/api/auth/google?next=${encodeURIComponent(next)}`, { headers: { "x-forwarded-host": "go-robo.vercel.app" } }))
    const state = new URL(start.headers.get("location")!).searchParams.get("state")
    const cookie = start.cookies.get("gorobo_google_oauth_state")!.value
    const done = await finishGoogle(new NextRequest(`${SITE}/api/auth/google/callback?${answer}&state=${state}`, { headers: { cookie: `gorobo_google_oauth_state=${cookie}` } }))
    return { to: done.headers.get("location")!.replace(/^https?:\/\/[^/]+/, ""), session: done.cookies.get("gorobo_user_session")?.value }
  }

  it("brings staff back to the staff screen, signed in", async () => {
    google = { sub: "1", email: "Owner@Example.com", email_verified: true, name: "Someone" }
    const { to, session } = await goThrough("/admin")
    expect(to).toBe("/admin")
    expect(await isAuthorizedAdminRequest(signedIn(session!))).toBe(true)
  })

  it("does not accept an email that Google has not confirmed", async () => {
    google = { sub: "2", email: OWNER, email_verified: false, name: "Someone" }
    expect(await goThrough("/admin")).toEqual({ to: "/admin/login?problem=google", session: undefined })
  })

  it("brings staff who cancel back to the staff sign-in", async () => {
    expect((await goThrough("/admin", "error=access_denied")).to).toBe("/admin/login?problem=google")
  })

  it("still takes customers only to their own pages", async () => {
    google = { sub: "3", email: "customer@example.com", email_verified: true, name: "Customer" }
    expect((await goThrough("/dashboard/orders")).to).toBe("/dashboard/orders")
    expect((await goThrough("/admin/anything")).to).toBe("/dashboard/orders")
    expect((await goThrough("https://evil.test/admin")).to).toBe("/dashboard/orders")
    expect((await goThrough("/dashboard/orders", "error=access_denied")).to).toBe("/login?auth_error=oauth_denied")
  })
})

describe("opening the staff screen", () => {
  const open = async (email?: string, daysLater = 0) => {
    browser.session = email ? createOAuthUserSessionToken({ userId: "usr_google_1", email }) : ""
    if (daysLater) vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + daysLater * DAY })
    return AdminPage().then(() => "open", (error: Error) => error.message)
  }

  it("works for a listed person", async () => {
    expect(await open(OWNER)).toBe("open")
  })

  it("tells a stranger that the account is not on the list", async () => {
    expect(await open("stranger@example.com")).toBe("sent to /admin/login?problem=not-staff")
  })

  it("does not tell a listed person that, when only their 7 days are over", async () => {
    expect(await open(OWNER, 8)).toBe("sent to /admin/login")
  })

  it("asks anyone else to sign in", async () => {
    expect(await open()).toBe("sent to /admin/login")
  })
})

describe("when Google sign-in is not set up", () => {
  const start = async (next: string) => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "")
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "")
    const res = await startGoogle(new NextRequest(`${SITE}/api/auth/google?next=${encodeURIComponent(next)}`, { headers: { "x-forwarded-host": "go-robo.vercel.app" } }))
    return res.headers.get("location")
  }

  it("keeps staff on the staff sign-in, where the password works", async () => {
    expect(await start("/admin")).toBe(`${SITE}/admin/login?problem=google-off`)
  })

  it("keeps customers on their own sign-in", async () => {
    expect(await start("/dashboard/orders")).toBe(`${SITE}/login?next=%2Fdashboard%2Forders&auth_error=google_not_configured`)
  })
})

describe("signing out of the staff screen", () => {
  const signOut = async (email: string, daysLater = 0) => {
    const token = createOAuthUserSessionToken({ userId: "usr_google_1", email })
    if (daysLater) vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + daysLater * DAY })
    const res = await adminAuth(new NextRequest(`${SITE}/api/admin/auth`, { method: "POST", headers: { cookie: `gorobo_user_session=${token}`, "content-type": "application/json" }, body: JSON.stringify({ action: "logout" }) }))
    return res.cookies.getAll().filter((c) => c.maxAge === 0).map((c) => c.name).sort()
  }

  it("ends a Google sign-in too, or the screen would open again by itself", async () => {
    expect(await signOut(OWNER)).toEqual(["gorobo_admin_session", "gorobo_user_session"])
  })

  it("ends it also when the screen was left open for more than 7 days", async () => {
    expect(await signOut(OWNER, 8)).toEqual(["gorobo_admin_session", "gorobo_user_session"])
  })

  it("leaves a customer's own sign-in alone", async () => {
    expect(await signOut("customer@example.com")).toEqual(["gorobo_admin_session"])
  })
})
