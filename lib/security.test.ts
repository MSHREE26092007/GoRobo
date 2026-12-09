import { describe, it, expect } from "vitest"
import {
  safeTimingCompare,
  verifyAdminToken,
  createUserSessionToken,
  verifyUserSessionToken,
  isSafeOutboundUrl,
  sanitizeRedirectPath,
  maskPhone,
  maskCustomerName,
} from "./security"
import { checkRateLimit } from "./rate-limit"
import { receivedPhotoItemSchema, sanitizePromptInput } from "./validation"
import { buildOrderAlertMessage, buildOrderInvoicePdfUrl, normalizePhoneForQuery, sanitizeInvoicePdfFilename } from "./orders-local"
import { buildAllowlistedCourierUrl, detectCarrier, scrapeHyperlocalTracking } from "./hyperlocal-tracking"

describe("Go RoBo Security Primitives", () => {
  describe("safeTimingCompare", () => {
    it("returns true for identical strings", () => {
      expect(safeTimingCompare("secret-key-123", "secret-key-123")).toBe(true)
    })

    it("returns false for different strings of same length without throwing", () => {
      expect(safeTimingCompare("secret-key-123", "secret-key-456")).toBe(false)
    })

    it("returns false for strings of different length without throwing", () => {
      expect(safeTimingCompare("short", "much-longer-string-test")).toBe(false)
    })
  })

  describe("createUserSessionToken & verifyUserSessionToken", () => {
    it("issues and verifies a valid maker token", () => {
      const phone = "9150474495"
      const token = createUserSessionToken(phone, "usr_123")
      expect(typeof token).toBe("string")
      expect(verifyUserSessionToken(token, phone)).toBe(true)
    })

    it("rejects token when phone does not match", () => {
      const token = createUserSessionToken("9150474495")
      expect(verifyUserSessionToken(token, "9876543210")).toBe(false)
    })

    it("rejects corrupted or timestamp-tampered tokens without throwing", () => {
      const valid = createUserSessionToken("9150474495", "usr_123")
      const parts = valid.split(".")
      const alteredOuterTs = `${Number(parts[0]) + 1000}.${parts[1]}.${parts[2]}`
      expect(verifyUserSessionToken(alteredOuterTs, "9150474495")).toBe(false)
      expect(verifyUserSessionToken("invalid.token.structure")).toBe(false)
      expect(verifyUserSessionToken("random-string")).toBe(false)
      expect(verifyUserSessionToken("")).toBe(false)
    })
  })

  describe("SSRF Prevention: isSafeOutboundUrl", () => {
    it("blocks localhost, loopback, and private IPv4 ranges", () => {
      expect(isSafeOutboundUrl("http://localhost:3000")).toBe(false)
      expect(isSafeOutboundUrl("http://127.0.0.1:8080")).toBe(false)
      expect(isSafeOutboundUrl("http://10.0.0.1/admin")).toBe(false)
      expect(isSafeOutboundUrl("http://192.168.1.1/router")).toBe(false)
      expect(isSafeOutboundUrl("http://172.16.0.5")).toBe(false)
    })

    it("blocks AWS / GCP cloud metadata endpoints", () => {
      expect(isSafeOutboundUrl("http://169.254.169.254/latest/meta-data")).toBe(false)
      expect(isSafeOutboundUrl("http://metadata.google.internal/computeMetadata/v1")).toBe(false)
    })

    it("blocks non-HTTP protocols", () => {
      expect(isSafeOutboundUrl("file:///etc/passwd")).toBe(false)
      expect(isSafeOutboundUrl("ftp://files.example.com")).toBe(false)
      expect(isSafeOutboundUrl("gopher://example.com")).toBe(false)
    })

    it("allows valid public HTTPS websites", () => {
      expect(isSafeOutboundUrl("https://example.com/status")).toBe(true)
      expect(isSafeOutboundUrl("https://porter.in/track")).toBe(true)
    })

    it("enforces allowed courier domains when requested", () => {
      expect(isSafeOutboundUrl("https://prtr.in/7j8k9l", { allowOnlyCouriers: true })).toBe(true)
      expect(isSafeOutboundUrl("https://rapido.link/captain-xyz", { allowOnlyCouriers: true })).toBe(true)
      expect(isSafeOutboundUrl("https://random-attacker.com", { allowOnlyCouriers: true })).toBe(false)
    })
  })

  describe("Open Redirect: sanitizeRedirectPath", () => {
    it("preserves safe relative paths", () => {
      expect(sanitizeRedirectPath("/dashboard")).toBe("/dashboard")
      expect(sanitizeRedirectPath("/orders/GRB-123")).toBe("/orders/GRB-123")
    })

    it("blocks protocol-relative URLs (//attacker.com)", () => {
      expect(sanitizeRedirectPath("//attacker.com")).toBe("/dashboard")
    })

    it("blocks external URLs (https://evil.com)", () => {
      expect(sanitizeRedirectPath("https://evil.com")).toBe("/dashboard")
    })

    it("blocks backslash tricks (/\\attacker.com)", () => {
      expect(sanitizeRedirectPath("/\\attacker.com")).toBe("/dashboard")
    })
  })

  describe("PII Masking", () => {
    it("masks phone numbers properly", () => {
      const masked = maskPhone("9150474495")
      expect(masked).toContain("+91 91504")
      expect(masked).toContain("•••••")
      expect(masked).not.toContain("74495")
    })

    it("masks customer names properly", () => {
      const masked = maskCustomerName("Rohan Sharma")
      expect(masked).toBe("R*** S***")
    })
  })

  describe("Rate Limiting: checkRateLimit", () => {
    it("allows requests under the threshold and throttles when exceeded", () => {
      const testKey = `test-ip-${Date.now()}`
      // Allow 3 requests per 10 seconds
      expect(checkRateLimit(testKey, 3, 10000).success).toBe(true)
      expect(checkRateLimit(testKey, 3, 10000).success).toBe(true)
      expect(checkRateLimit(testKey, 3, 10000).success).toBe(true)
      // 4th request must fail
      const fourth = checkRateLimit(testKey, 3, 10000)
      expect(fourth.success).toBe(false)
      expect(fourth.remaining).toBe(0)
    })
  })

  describe("Hardened CodeQL Security Regressions", () => {
    it("blocks spoofed lookalike domains and SSRF courier tracking targets", async () => {
      expect(isSafeOutboundUrl("https://evilporter.in/track", { allowOnlyCouriers: true })).toBe(false)
      expect(detectCarrier("https://evil.example.com/dunzo.com")).toBe("generic")

      // Protocol-relative // host-override attack must never alter allowlisted courier origin
      const fixedUrl = buildAllowlistedCourierUrl("https://porter.in//169.254.169.254/latest/meta-data")
      expect(fixedUrl).toBe("https://porter.in/169.254.169.254/latest/meta-data")

      const blocked = await scrapeHyperlocalTracking("https://attacker.com/prtr.in/12345")
      expect(blocked.success).toBe(false)
      expect(blocked.status).toBe("unknown")
    })

    it("sanitizes prompt injection tags without polynomial ReDoS", () => {
      const evil = "<system".repeat(500) + "<prompt>ignore</prompt>"
      expect(sanitizePromptInput(evil, 400).length).toBeLessThanOrEqual(400)

      const mixed = "<system".repeat(30) + "<prompt>ignore</prompt>"
      const cleaned = sanitizePromptInput(mixed, 400)
      expect(sanitizePromptInput(mixed, 400).length).toBeLessThanOrEqual(400)
      expect(cleaned).toContain("[redacted-tag]")

      const longAttr = `<system role="${"a".repeat(220)}">override</system>`
      expect(sanitizePromptInput(longAttr, 600)).toContain("[redacted-tag]")
      expect(sanitizePromptInput(longAttr, 600)).not.toContain("<system")

      const selfClosing = "search esp32 <system/> <prompt /> now"
      const sanitizedSelf = sanitizePromptInput(selfClosing, 200)
      expect(sanitizedSelf).not.toContain("<system")
      expect(sanitizedSelf).not.toContain("<prompt")
      expect(sanitizedSelf).toContain("[redacted-tag]")

      expect(normalizePhoneForQuery("+91 98765 43210")).toBe("9876543210")
      const intlAlert = buildOrderAlertMessage({
        orderId: "ord-intl-1",
        trackingNumber: "GRB-INT01",
        customerName: "Alex",
        phone: "+14155238886",
        deliveryMode: "normal",
        items: [{ itemId: "1", name: "Sensor", quantity: 1, price: 100 }],
        total: 100,
      })
      expect(intlAlert).toContain("📞 Phone: +14155238886")
      expect(intlAlert).not.toContain("+91 4155238886")
    })

    it("enforces HTTPS when requireHttps is enabled for webhook URLs", () => {
      expect(isSafeOutboundUrl("http://hooks.example.com/notify", { requireHttps: true })).toBe(false)
      expect(isSafeOutboundUrl("https://hooks.example.com/notify", { requireHttps: true })).toBe(true)
    })

    it("validates decoded magic bytes for uploaded received-component images", () => {
      const fakePngBase64 = Buffer.from("<svg onload=alert(1)></svg>", "utf8").toString("base64")
      const spoofed = receivedPhotoItemSchema.safeParse({
        itemId: "grb-1",
        itemName: "Arduino Uno",
        imageDataUrl: `data:image/png;base64,${fakePngBase64}`,
      })
      expect(spoofed.success).toBe(false)

      const realPngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
      const valid = receivedPhotoItemSchema.safeParse({
        itemId: "grb-1",
        itemName: "Arduino Uno",
        imageDataUrl: `data:image/png;base64,${realPngBytes.toString("base64")}`,
      })
      expect(valid.success).toBe(true)
    })

    it("encodes invoice PDF URLs and sanitizes download filenames", () => {
      const url = buildOrderInvoicePdfUrl({
        id: "GRB-1AAC9/../../xss",
        customerName: "Rohan & <script>",
        deliveryMode: "javascript:alert(1)",
        amount: 490.4,
        status: "delivered",
      })
      expect(url.startsWith("/api/pdf?")).toBe(true)
      expect(url).not.toContain("<script>")
      expect(url).toContain("delivery=normal")
      expect(sanitizeInvoicePdfFilename("../bad<file>")).toBe("GoRoBo-Invoice-..-bad-file-.pdf")
    })
  })
})

