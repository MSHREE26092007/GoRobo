import fs from "fs"
import os from "os"
import path from "path"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "gorobo-google-auth-test-"))
process.env.GOROBO_TEST_DATA_DIR = TEST_DIR

vi.mock("./postgres-db", () => ({
  isPostgresConfigured: () => false,
  queryNeon: vi.fn(),
}))

import {
  buildGoogleAuthorizeUrl,
  generatePkcePair,
  getMaskedGoogleAuthStatus,
  getUserProfileFromNeon,
  maskClientId,
  resetAuthTablesCacheForTests,
  resolveSafeGoogleOrigin,
  saveGoogleAuthSettings,
  saveUserAddressesInNeon,
  upsertGoogleUserInNeon,
} from "./google-auth"
import {
  createOAuthUserSessionToken,
  createSignedEphemeralToken,
  parseSignedEphemeralToken,
  parseVerifiedUserSessionToken,
} from "./security"

afterEach(() => {
  resetAuthTablesCacheForTests()
  try {
    for (const entry of fs.readdirSync(TEST_DIR, { withFileTypes: true })) {
      const target = path.join(TEST_DIR, entry.name)
      fs.rmSync(target, { recursive: true, force: true })
    }
  } catch {
    // ignore cleanup failures inside temp dir
  }
})

afterAll(() => {
  try {
    fs.rmSync(TEST_DIR, { recursive: true, force: true })
  } catch {
    // ignore
  }
})

describe("direct Google OAuth tokens & security helpers", () => {
  it("issues and parses signed OAuth user session tokens cleanly", () => {
    const token = createOAuthUserSessionToken({
      userId: "usr_google_abc123",
      email: "Maker@Example.com",
      name: "Rohan Maker",
      provider: "google",
    })

    const parsed = parseVerifiedUserSessionToken(token)
    expect(parsed).not.toBeNull()
    expect(parsed?.provider).toBe("google")
    expect(parsed?.userId).toBe("usr_google_abc123")
    expect(parsed?.email).toBe("maker@example.com")
    expect(parsed?.name).toBe("Rohan Maker")

    // Tampered token must fail verification
    const broken = token.slice(0, -4) + "0000"
    expect(parseVerifiedUserSessionToken(broken)).toBeNull()
  })

  it("signs and verifies short-lived PKCE OAuth state tokens", () => {
    const token = createSignedEphemeralToken({
      state: "xyz-state",
      codeVerifier: "verifier-123",
      next: "/dashboard/orders",
    })

    const parsed = parseSignedEphemeralToken<{
      state: string
      codeVerifier: string
      next: string
    }>(token)

    expect(parsed?.state).toBe("xyz-state")
    expect(parsed?.codeVerifier).toBe("verifier-123")
    expect(parsed?.next).toBe("/dashboard/orders")

    // Expired window must reject
    expect(parseSignedEphemeralToken(token, -1)).toBeNull()
  })

  it("generates S256 PKCE pairs and valid Google authorize URLs", () => {
    const pkce = generatePkcePair()
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(32)
    expect(pkce.codeChallenge.length).toBeGreaterThanOrEqual(32)
    expect(pkce.codeChallenge).not.toBe(pkce.codeVerifier)

    const authUrl = new URL(
      buildGoogleAuthorizeUrl({
        clientId: "123456.apps.googleusercontent.com",
        redirectUri: "https://go-robo.vercel.app/api/auth/google/callback",
        state: "state-token",
        codeChallenge: pkce.codeChallenge,
      })
    )

    expect(authUrl.origin).toBe("https://accounts.google.com")
    expect(authUrl.searchParams.get("client_id")).toBe("123456.apps.googleusercontent.com")
    expect(authUrl.searchParams.get("code_challenge_method")).toBe("S256")
    expect(authUrl.searchParams.get("scope")).toBe("openid email profile")
  })

  it("defends resolveSafeGoogleOrigin against malicious X-Forwarded-Host headers", () => {
    const req = new Request("https://go-robo.vercel.app/api/auth/google", {
      headers: {
        "x-forwarded-host": "evil-phishing.example.com",
        "x-forwarded-proto": "https",
      },
    })
    const safeOrigin = resolveSafeGoogleOrigin(req)
    expect(safeOrigin).not.toContain("evil-phishing.example.com")
    expect(safeOrigin).toBe("https://go-robo.vercel.app")
  })
})

describe("Google OAuth settings & Neon user storage", () => {
  it("persists and masks client credentials without returning secrets", async () => {
    await saveGoogleAuthSettings({
      google_client_id: "9988776655-abcdef.apps.googleusercontent.com",
      google_client_secret: "GOCSPX-super-secret-value",
    })

    const status = await getMaskedGoogleAuthStatus()
    expect(status.configured).toBe(true)
    expect(status.has_client_secret).toBe(true)
    expect(status.client_id).toBe("9988776655-abcdef.apps.googleusercontent.com")
    expect(status.client_id_preview).toContain("9988776655")
    expect(JSON.stringify(status)).not.toContain("GOCSPX-super-secret-value")
    expect(maskClientId("9988776655-abcdef.apps.googleusercontent.com")).toContain("...")
  })

  it("upserts Google user profile and saved addresses without privilege escalation", async () => {
    const user = await upsertGoogleUserInNeon({
      sub: "google-sub-123456",
      email: "student@iitm.ac.in",
      email_verified: true,
      name: "Student Maker",
      picture: "https://example.com/avatar.png",
    })

    expect(user.role).toBe("customer")
    expect(user.email).toBe("student@iitm.ac.in")

    await saveUserAddressesInNeon({
      userId: user.id,
      email: user.email,
      name: user.name,
      addresses: [
        {
          id: "addr_1",
          tag: "Lab / College",
          recipientName: "Student Maker",
          phone: "9840112233",
          addressLine: "IIT Madras Robotics Lab",
          city: "Chennai",
          state: "Tamil Nadu",
          pincode: "600036",
          isDefault: true,
        },
      ],
    })

    const fetched = await getUserProfileFromNeon({ userId: user.id })
    expect(fetched).not.toBeNull()
    expect(fetched?.saved_addresses).toHaveLength(1)
  })
})
