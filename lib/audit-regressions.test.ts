import crypto from "crypto"
import fs from "fs"
import os from "os"
import path from "path"
import { NextRequest } from "next/server"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"

const TEST_TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "gorobo-audit-reg-"))
process.env.GOROBO_TEST_DATA_DIR = TEST_TEMP_DIR

afterAll(() => {
  try {
    fs.rmSync(TEST_TEMP_DIR, { recursive: true, force: true })
  } catch {
    // ignore cleanup issues in temp dir
  }
})

function computeTwilioSig(authToken: string, url: string, params: Record<string, string>): string {
  const sortedKeys = Object.keys(params).sort()
  let data = url
  for (const k of sortedKeys) {
    data += k + params[k]
  }
  return crypto.createHmac("sha1", authToken).update(Buffer.from(data, "utf-8")).digest("base64")
}

describe("CodeRabbit audit regression coverage", () => {
  const envBackup = { ...process.env }
  const hadWindow = "window" in globalThis
  const origWindow = (globalThis as { window?: unknown }).window

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (!(key in envBackup)) delete process.env[key]
    }
    Object.assign(process.env, envBackup)
    if (hadWindow) {
      ;(globalThis as { window?: unknown }).window = origWindow
    } else {
      delete (globalThis as { window?: unknown }).window
    }
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it("fails closed on empty admin token secrets (Arch #1 / #87)", async () => {
    ;(process.env as Record<string, string>).NODE_ENV = "production"
    delete process.env.ADMIN_SECRET_KEY
    delete process.env.ADMIN_PASSWORD
    delete process.env.ADMIN_TOKEN_SECRET
    delete process.env.SUPABASE_SERVICE_ROLE_KEY

    const sec = await import("./security")
    expect(sec.getAdminTokenSigningSecret()).toBe("")
    expect(() => sec.createAdminSessionToken()).toThrow()
    expect(sec.verifyAdminToken("")).toBe(false)
    expect(sec.verifyAdminToken("0000000000000.abcdef123456")).toBe(false)

    process.env.ADMIN_TOKEN_SECRET = "unit-test-admin-secret-xyz"
    vi.resetModules()
    const secAuthed = await import("./security")
    const valid = secAuthed.createAdminSessionToken()
    expect(secAuthed.verifyAdminToken(valid)).toBe(true)

    delete process.env.ADMIN_TOKEN_SECRET
    expect(secAuthed.verifyAdminToken(valid)).toBe(false)
  })

  it("enforces country-code-safe phone matching, CSV escaping, public tracking masking, and SSRF IP blocks", async () => {
    const ordersLocal = await import("./orders-local")
    const custLocal = await import("./customers-local")
    const sec = await import("./security")

    expect(ordersLocal.phonesMatchCanonically("+91 98401 23456", "9840123456")).toBe(true)
    expect(ordersLocal.phonesMatchCanonically("09840123456", "919840123456")).toBe(true)
    expect(ordersLocal.phonesMatchCanonically("+14155550199", "+914155550199")).toBe(false)
    expect(ordersLocal.canonicalizePhoneIdentity("+14155550199")).not.toBe(
      ordersLocal.canonicalizePhoneIdentity("+914155550199")
    )

    expect(custLocal.normalizePhoneDigits("+91 98401 23456")).toBe("9840123456")
    expect(custLocal.normalizePhoneDigits("+1 415 555 0199")).toBe("14155550199")
    expect(custLocal.normalizePhoneDigits("+44 7700 900077")).toBe("447700900077")

    expect(ordersLocal.sanitizeCsvCell('=cmd|" /C calc"!A0')).toBe('"\'=cmd|"" /C calc""!A0"')
    expect(ordersLocal.sanitizeCsvCell("+1234")).toBe('"\'+1234"')
    expect(ordersLocal.sanitizeCsvCell("-1+1")).toBe('"\'-1+1"')
    expect(ordersLocal.sanitizeCsvCell("@SUM(A1:A2)")).toBe('"\'@SUM(A1:A2)"')
    expect(ordersLocal.sanitizeCsvCell("\tfoo")).toBe('"\'\tfoo"')
    expect(ordersLocal.sanitizeCsvCell("Normal Name")).toBe('"Normal Name"')

    expect(ordersLocal.sanitizePublicTrackingNumber("https://prtr.in/secret-token")).toBe("GRB-DISPATCH")
    expect(ordersLocal.sanitizePublicTrackingNumber("https://prtr.in/secret-token", "ord99")).toBe("GRB-ORD99")
    expect(ordersLocal.sanitizePublicTrackingNumber("GRB-91XZ2")).toBe("GRB-91XZ2")

    expect(sec.isPublicIpAddress("127.0.0.1")).toBe(false)
    expect(sec.isPublicIpAddress("169.254.169.254")).toBe(false)
    expect(sec.isPublicIpAddress("100.64.0.1")).toBe(false)
    expect(sec.isPublicIpAddress("::1")).toBe(false)
    expect(sec.isPublicIpAddress("::ffff:127.0.0.1")).toBe(false)
    expect(sec.isPublicIpAddress("1.1.1.1")).toBe(true)
    expect(sec.isPublicIpAddress("2606:4700:4700::1111")).toBe(true)
  })

  it("isolates order session caches per account scope and clears on logout", async () => {
    ;(globalThis as { window?: unknown }).window = {}
    const ordersLocal = await import("./orders-local")
    const makeOrder = (id: string) => ({
      id,
      created_at: new Date().toISOString(),
      customer_name: "Scoped User",
      phone: "9840123456",
      delivery_mode: "normal" as const,
      items: [{ itemId: "1", name: "Item", quantity: 1, price: 100 }],
      subtotal: 100,
      status: "pending" as const,
      tracking_number: null,
      carrier: null,
      notes: null,
      maps_url: null,
    })

    ordersLocal.setActiveOrderCacheScope("user-alpha")
    ordersLocal.clearLocalOrders()
    ordersLocal.saveLocalOrders([makeOrder("ord-alpha-1")])
    expect(ordersLocal.getLocalOrders().map((o) => o.id)).toEqual(["ord-alpha-1"])

    ordersLocal.setActiveOrderCacheScope("user-beta")
    expect(ordersLocal.getLocalOrders()).toEqual([])

    ordersLocal.setActiveOrderCacheScope("user-alpha")
    ordersLocal.clearLocalOrders()
    expect(ordersLocal.getLocalOrders()).toEqual([])
  })

  it("checks Twilio webhook HMAC fail-closed, escapes TwiML XML, and preserves voice session on mail failure", async () => {
    process.env.TELEPHONY_AUTH_TOKEN = "twilio-test-auth-token-999"
    process.env.TWILIO_AUTH_TOKEN = "twilio-test-auth-token-999"
    process.env.ADMIN_PHONE_NUMBER = '+91<98401>"12345'
    process.env.TELEPHONY_VIRTUAL_NUMBER = "+1555&'999"
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline test"))

    try {
      const twilioLib = await import("./twilio")
      const voiceBot = await import("./voice-bot")

      const twiml = twilioLib.generateSupportTwiML()
      expect(twiml).not.toContain("<98401>")
      expect(twiml).toContain("&lt;98401&gt;")
      expect(twiml).toContain("&amp;&apos;999")

      // Clear after twilioLib.generateSupportTwiML() (whose syncEnvFromLocalFile may hydrate missing env keys from .env.local)
      delete process.env.RESEND_API_KEY

      const url = "https://go-robo.vercel.app/api/voice/status-callback"
      const formParams = { CallSid: "CA_TEST_HMAC_01", CallStatus: "completed" }
      const sig = computeTwilioSig(process.env.TWILIO_AUTH_TOKEN, url, formParams)

      const validReq = new NextRequest(url, {
        method: "POST",
        headers: { "x-twilio-signature": sig },
      })
      expect(twilioLib.verifyTwilioWebhookRequest(validReq, formParams)).toBe(true)

      const forgedReq = new NextRequest(url, {
        method: "POST",
        headers: { "x-twilio-signature": "invalid-signature-xyz" },
      })
      expect(twilioLib.verifyTwilioWebhookRequest(forgedReq, formParams)).toBe(false)

      // Fail-closed transcript send when RESEND_API_KEY missing
      const session = voiceBot.getOrCreateSession("CA_TEST_HMAC_01", "+919840123456")
      voiceBot.appendTurn("CA_TEST_HMAC_01", "caller", "Do you stock ESP32?")
      await voiceBot.persistVoiceSession(session)
      const sent = await voiceBot.sendCallTranscriptEmail(session)
      expect(sent).toBe(false)

      // Status callback should return 500 & retain session so Twilio can retry
      const { POST: statusCallbackPost } = await import("../app/api/voice/status-callback/route")
      const body = new URLSearchParams(formParams).toString()
      const callbackReq = new NextRequest(url, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "x-twilio-signature": sig,
        },
        body,
      })
      const cbRes = await statusCallbackPost(callbackReq)
      expect(cbRes.status).toBe(500)
      expect(await voiceBot.loadVoiceSession("CA_TEST_HMAC_01")).toBeDefined()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it("supports qty alias in schema and exact paise arithmetic in pricing", async () => {
    const { checkoutItemSchema } = await import("./validation")
    const parsed = checkoutItemSchema.safeParse({ itemId: "1", qty: 3 })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.quantity).toBe(3)
    }

    vi.doMock("./products-db", () => ({
      getLiveProducts: async () => ({
        source: "postgres",
        items: [
          {
            id: "frac-1",
            name: "Fractional Resistor Pack",
            category: "Components",
            description: "Precision resistor pack",
            price: 2.5,
            image: "/img.png",
            inStock: true,
          },
        ],
      }),
    }))

    const { computeAuthoritativeOrderPricing } = await import("./order-pricing")
    const res = await computeAuthoritativeOrderPricing([{ itemId: "frac-1", qty: 3 }])
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.subtotal).toBe(7.5)
      expect(res.total).toBe(7.5)
    }
  })

  it("paginates multi-page invoices, removes phantom 2% discount, and reflects payment_status", async () => {
    process.env.ADMIN_SECRET_KEY = "pdf-test-admin-secret"
    const { POST: pdfPost } = await import("../app/api/pdf/route")

    const items = Array.from({ length: 22 }, (_, i) => ({
      itemId: `sku-${i + 1}`,
      name: `Robotics Module Item ${i + 1}`,
      quantity: 1,
      price: 100,
    }))

    const req = new NextRequest("https://go-robo.vercel.app/api/pdf", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-key": process.env.ADMIN_SECRET_KEY,
      },
      body: JSON.stringify({
        id: "ord-pdf-multi",
        tracking_number: "GRB-PDF22",
        customer_name: "PDF Regression Tester",
        phone: "9840123456",
        status: "delivered",
        payment_status: "pending",
        subtotal: 2200,
        items,
      }),
    })

    const res = await pdfPost(req)
    expect(res.status).toBe(200)
    const pdfText = Buffer.from(await res.arrayBuffer()).toString("latin1")
    const pageMatches = pdfText.match(/\/Type \/Page\b/g) || []
    expect(pageMatches.length).toBeGreaterThan(1)
    expect(pdfText).toContain("Robotics Module Item 1")
    expect(pdfText).toContain("Robotics Module Item 22")
    expect(pdfText).toContain("Payment: Pending / COD")
    expect(pdfText).toContain("(Total without delivery:)")
    expect(pdfText).toContain("(INR 2200)")
    expect(pdfText).not.toContain("2% Online")
  })

  it("uses create-only endpoint for Zoho test leads and enforces monotonic webhook status transitions", async () => {
    process.env.ZOHO_CLIENT_ID = "zoho-id"
    process.env.ZOHO_CLIENT_SECRET = "zoho-sec"
    process.env.ZOHO_REFRESH_TOKEN = "zoho-ref"
    process.env.ZOHO_WEBHOOK_SECRET = "zoho-hook-secret"

    const calls: string[] = []
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
      calls.push(url)
      if (url.includes("/oauth/v2/token")) {
        return new Response(JSON.stringify({ access_token: "tok-123", expires_in: 3600 }), { status: 200 })
      }
      return new Response(
        JSON.stringify({ data: [{ code: "SUCCESS", status: "success", action: "insert", details: { id: "z1" } }] }),
        { status: 200 }
      )
    })

    const zoho = await import("./zoho-crm")
    zoho.resetZohoTokenCacheForTests()
    const createRes = await zoho.syncLeadToZohoCrm(
      { name: "Smoke Test", email: "real-customer@example.com", source: "Admin Smoke Test" },
      { createOnly: true }
    )
    expect(createRes.synced).toBe(true)
    expect(calls.some((u) => u.endsWith("/crm/v8/Leads"))).toBe(true)
    expect(calls.some((u) => u.endsWith("/crm/v8/Leads/upsert"))).toBe(false)

    // Webhook regression test: delivered order should ignore regressive pending update
    const ordersDb = await import("./orders-db")
    const seeded = await ordersDb.insertOrder({
      customer_name: "Webhook Tester",
      phone: "9840123456",
      delivery_mode: "normal",
      items: [{ itemId: "1", name: "Soldering Iron", quantity: 1, price: 280 }],
      subtotal: 280,
    })
    await ordersDb.updateOrder(seeded.id, { status: "delivered" })

    const { POST: webhookPost } = await import("../app/api/webhooks/zoho-crm/route")
    const hookReq = new NextRequest("https://go-robo.vercel.app/api/webhooks/zoho-crm", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-zoho-webhook-secret": "zoho-hook-secret",
      },
      body: JSON.stringify({ orderId: seeded.id, status: "pending" }),
    })
    const hookRes = await webhookPost(hookReq)
    expect(hookRes.status).toBe(200)
    const hookJson = await hookRes.json()
    expect(hookJson.status).toBe("delivered")
    expect(hookJson.ignored).toBe(true)
  })

  it("keeps DHT11 intact in quotation parser and avoids false Arduino board classification", async () => {
    const { parseQuotationList } = await import("./quotation")
    const {
      classifyControllerIdentity,
      generateArduinoFirmware,
      generatePinoutConnections,
      inferComponentSpec,
      inferRoleFromProduct,
    } = await import("./project-simulator")

    const parsed = parseQuotationList("DHT11\n2x HC-SR04 Ultrasonic")
    expect(parsed[0]).toEqual({ rawItem: "DHT11", quantity: 1 })
    expect(parsed[1]).toEqual({ rawItem: "HC-SR04 Ultrasonic", quantity: 2 })

    const adapterProd = {
      id: "adp-1",
      name: "12V 1A Power Adapter Reliable DC Adaptor for Arduino & DIY Electronics",
      category: "Power Supply & Converters",
      description: "DC adapter for Arduino",
      price: 149,
      image: "/img.png",
      inStock: true,
    }
    const relayProd = {
      id: "rel-1",
      name: "1 Channel 5V Relay Module for Arduino, Raspberry Pi & Microcontrollers",
      category: "Relays",
      description: "Relay module",
      price: 59,
      image: "/img.png",
      inStock: true,
    }
    const esp32Prod = {
      id: "esp-1",
      name: "ESP32 WROOM DEVIKIT V1 30 Pins",
      category: "ESP Boards & Shields",
      description: "Dual core MCU",
      price: 365,
      image: "/img.png",
      inStock: true,
    }
    const sonarProd = {
      id: "son-1",
      name: "HC-SR04 Ultrasonic sensor for Arduino/Raspberry Pi",
      category: "Sensors & Modules",
      description: "Ultrasonic sensor",
      price: 74,
      image: "/img.png",
      inStock: true,
    }

    expect(classifyControllerIdentity(adapterProd)).toBeNull()
    expect(inferRoleFromProduct(adapterProd)).toBe("power")
    expect(inferComponentSpec(adapterProd).isMcuOrFc).not.toBe(true)

    expect(classifyControllerIdentity(relayProd)).toBeNull()
    expect(inferRoleFromProduct(relayProd)).toBe("driver")
    expect(inferComponentSpec(relayProd).isMcuOrFc).not.toBe(true)

    expect(classifyControllerIdentity(esp32Prod)).toBe("esp32")

    const espBuild = [
      {
        instanceId: "b1",
        slotId: "s1",
        role: "brain" as const,
        roleLabel: "MCU",
        product: esp32Prod,
        qty: 1,
        spec: inferComponentSpec(esp32Prod, "brain"),
        pinHint: "GPIO",
      },
      {
        instanceId: "s1",
        slotId: "s2",
        role: "sensor" as const,
        roleLabel: "Sensor",
        product: sonarProd,
        qty: 1,
        spec: inferComponentSpec(sonarProd, "sensor"),
        pinHint: "TRIG/ECHO",
      },
    ]
    const pinouts = generatePinoutConnections("rover", espBuild)
    const firmware = generateArduinoFirmware("ESP Rover", "rover", espBuild)
    const sonarRow = pinouts.find((r) => r.toModule.includes("HC-SR04"))
    expect(sonarRow?.fromPin).toBe("GPIO 5 / GPIO 18")
    expect(firmware).toContain("const int TRIG_PIN = 5;")
    expect(firmware).toContain("const int ECHO_PIN = 18;")
  })

  it("deduplicates retried received-component photo batches by photo UUID", async () => {
    vi.doMock("./postgres-db", () => ({
      isPostgresConfigured: () => false,
      queryNeon: vi.fn(),
    }))
    const { saveReceivedPhotosWithStats } = await import("./received-photos-db")
    const retryUuid = crypto.randomUUID()
    const payload = {
      orderId: "ord-retry-test",
      trackingNumber: "GRB-RETRY",
      customerName: "Retry Tester",
      photos: [
        {
          id: retryUuid,
          itemId: "sku-1",
          itemName: "ESP32",
          imageDataUrl:
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        },
      ],
    }

    const first = await saveReceivedPhotosWithStats(payload)
    expect(first.insertedCount).toBe(1)
    expect(first.records).toHaveLength(1)

    const second = await saveReceivedPhotosWithStats(payload)
    expect(second.insertedCount).toBe(0)
    expect(second.records).toHaveLength(1)
    expect(second.records[0]?.id).toBe(retryUuid)
  })

  it("normalizes bare/SMS courier tracking URLs on admin order updates while keeping SSRF guards enforced", async () => {
    const { normalizeTrackingUrlInput } = await import("./orders-local")
    const { isSafeOutboundUrl, createAdminSessionToken } = await import("./security")

    expect(normalizeTrackingUrlInput("  ")).toBeNull()
    expect(normalizeTrackingUrlInput("Track live: https://prtr.in/abc123.")).toBe("https://prtr.in/abc123")
    expect(normalizeTrackingUrlInput("prtr.in/xyz789")).toBe("https://prtr.in/xyz789")
    expect(isSafeOutboundUrl(normalizeTrackingUrlInput("javascript:alert(1)")!)).toBe(false)
    expect(isSafeOutboundUrl(normalizeTrackingUrlInput("169.254.169.254/latest/meta-data/")!)).toBe(false)

    vi.doMock("./postgres-db", () => ({
      isPostgresConfigured: () => false,
      queryNeon: vi.fn(),
    }))
    const { insertOrder } = await import("./orders-db")
    const { PATCH: patchOrderById } = await import("@/app/api/orders/[id]/route")

    const seeded = await insertOrder({
      customer_name: "Admin Patch Tester",
      phone: "9876501234",
      delivery_mode: "buzz",
      items: [{ itemId: "sku-patch-1", name: "ESP32", quantity: 1, price: 399 }],
      subtotal: 399,
    })

    const unauthReq = new NextRequest(`http://localhost:3000/api/orders/${seeded.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "delivered" }),
    })
    const unauthRes = await patchOrderById(unauthReq, { params: Promise.resolve({ id: seeded.id }) })
    expect(unauthRes.status).toBe(401)

    const adminCookie = `gorobo_admin_session=${createAdminSessionToken()}`

    const ssrfReq = new NextRequest(`http://localhost:3000/api/orders/${seeded.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({ status: "delivered", carrier_tracking_url: "127.0.0.1:8080/admin" }),
    })
    const ssrfRes = await patchOrderById(ssrfReq, { params: Promise.resolve({ id: seeded.id }) })
    expect(ssrfRes.status).toBe(400)

    const okReq = new NextRequest(`http://localhost:3000/api/orders/${seeded.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({
        status: "delivered",
        carrier: "Porter Hyper-Local Express",
        carrier_tracking_url: "prtr.in/live-pack-01",
        notes: "Handed to customer",
      }),
    })
    const okRes = await patchOrderById(okReq, { params: Promise.resolve({ id: seeded.id }) })
    expect(okRes.status).toBe(200)
    const okJson = await okRes.json()
    expect(okJson.order.status).toBe("delivered")
    expect(okJson.order.carrier_tracking_url).toBe("https://prtr.in/live-pack-01")
    expect(okJson.order.invoice_number).toMatch(/^INV-/)
  })

  it("restricts Porter scraping to time only, gates ETA until admin input, and exposes order price", async () => {
    vi.doMock("./postgres-db", () => ({
      isPostgresConfigured: () => false,
      queryNeon: vi.fn(),
    }))

    const { createAdminSessionToken } = await import("./security")
    const { insertOrder } = await import("./orders-db")
    const { scrapeHyperlocalTracking } = await import("./hyperlocal-tracking")
    const { PATCH: patchOrderById } = await import("@/app/api/orders/[id]/route")
    const { GET: trackGet } = await import("@/app/api/track/route")

    const porterHtmlWithAllNoise = `
      <!doctype html>
      <html>
        <head><title>Porter Live Trip</title></head>
        <body>
          <div>Pickup: T. Nagar Warehouse, Chennai</div>
          <div>Drop: Adyar Main Rd, Chennai</div>
          <div>Driver: Ramesh Kumar TN09AB1234</div>
          <a href="https://maps.google.com/?q=13.0827,80.2707">Open Live Map</a>
          <script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
            props: {
              pageProps: {
                trip: {
                  eta: "22 mins",
                  pickupAddress: "T. Nagar Warehouse, Chennai",
                  dropAddress: "Adyar Main Rd, Chennai",
                  liveMapUrl: "https://maps.google.com/?q=13.0827,80.2707",
                  driverName: "Ramesh Kumar",
                  vehicleNumber: "TN09AB1234",
                },
              },
            },
          })}</script>
        </body>
      </html>
    `

    const porterHtmlWithoutEta = `
      <!doctype html>
      <html>
        <body>
          <div>Pickup: Velachery Hub</div>
          <div>Drop: Guindy Industrial Estate</div>
          <a href="https://maps.google.com/?q=13.0,80.2">Map</a>
        </body>
      </html>
    `

    let nextHtml = porterHtmlWithAllNoise
    const mockFetch = vi.fn(async () => {
      return new Response(nextHtml, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    })
    vi.stubGlobal("fetch", mockFetch)

    try {
      const scrapedWithEta = await scrapeHyperlocalTracking("https://prtr.in/testorder99")
      expect(scrapedWithEta.eta).toBe("22 mins")
      expect(scrapedWithEta).not.toHaveProperty("liveMapUrl")
      expect(scrapedWithEta).not.toHaveProperty("pickupAddress")
      expect(scrapedWithEta).not.toHaveProperty("dropAddress")
      expect(scrapedWithEta).not.toHaveProperty("driver")

      nextHtml = porterHtmlWithoutEta
      const scrapedWithoutEta = await scrapeHyperlocalTracking("https://prtr.in/no-eta-yet")
      expect(scrapedWithoutEta.eta).toBeUndefined()
      expect(scrapedWithoutEta).not.toHaveProperty("liveMapUrl")
      expect(scrapedWithoutEta).not.toHaveProperty("pickupAddress")
      expect(scrapedWithoutEta).not.toHaveProperty("dropAddress")
      expect(scrapedWithoutEta).not.toHaveProperty("driver")

      const seeded = await insertOrder({
        customer_name: "Time Gate Tester",
        phone: "9876543219",
        delivery_mode: "buzz",
        items: [{ itemId: "sku-gate-1", name: "Raspberry Pi 5", quantity: 1, price: 1299 }],
        subtotal: 1299,
      })

      const trackCode = seeded.tracking_number || seeded.id
      const preRes = await trackGet(new NextRequest(`http://localhost:3000/api/track?code=${trackCode}`))
      expect(preRes.status).toBe(200)
      const preJson = await preRes.json()
      expect(preJson.tracking.subtotal).toBe(1299)
      expect(preJson.tracking.estimated_delivery).toBeNull()
      expect(preJson.tracking.delivery_estimate).toBe("ETA unavailable")
      expect(preJson.tracking.carrier_tracking_url).toBeNull()

      nextHtml = porterHtmlWithAllNoise
      const adminCookie = `gorobo_admin_session=${createAdminSessionToken()}`
      const patchReq = new NextRequest(`http://localhost:3000/api/orders/${seeded.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({
          status: "shipped",
          carrier: "Porter Hyper-Local Express",
          carrier_tracking_url: "prtr.in/testorder99",
        }),
      })
      const patchRes = await patchOrderById(patchReq, { params: Promise.resolve({ id: seeded.id }) })
      expect(patchRes.status).toBe(200)
      const patchJson = await patchRes.json()
      expect(patchJson.order.carrier_tracking_url).toBe("https://prtr.in/testorder99")
      expect(patchJson.order.estimated_delivery).toBe("22 mins")

      const postRes = await trackGet(new NextRequest(`http://localhost:3000/api/track?code=${trackCode}`))
      expect(postRes.status).toBe(200)
      const postJson = await postRes.json()
      expect(postJson.tracking.subtotal).toBe(1299)
      expect(postJson.tracking.carrier_tracking_url).toBeNull()
      expect(postJson.tracking.maps_url).toBeNull()
      expect(postJson.tracking.estimated_delivery).toMatch(/^22 mins?$/)
      expect(postJson.tracking.delivery_estimate).toMatch(/^Estimated delivery: 22 mins?$/)
      expect(postJson.tracking.hyperlocal_tracking?.eta).toMatch(/^22 mins?$/)
      expect(postJson.tracking.hyperlocal_tracking).not.toHaveProperty("liveMapUrl")
      expect(postJson.tracking.hyperlocal_tracking).not.toHaveProperty("pickupAddress")
      expect(postJson.tracking.hyperlocal_tracking).not.toHaveProperty("dropAddress")
      expect(postJson.tracking.hyperlocal_tracking).not.toHaveProperty("driver")

      const followupPatchReq = new NextRequest(`http://localhost:3000/api/orders/${seeded.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({ notes: "Ring doorbell twice" }),
      })
      const followupRes = await patchOrderById(followupPatchReq, { params: Promise.resolve({ id: seeded.id }) })
      expect(followupRes.status).toBe(200)
      const followupJson = await followupRes.json()
      expect(followupJson.order.notes).toBe("Ring doorbell twice")
      expect(followupJson.order.carrier_tracking_url).toBe("https://prtr.in/testorder99")
      expect(followupJson.order.estimated_delivery).toBe("22 mins")
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("never writes non-existent carrier_tracking_url column to Neon Postgres in pgUpdateOrder", async () => {
    vi.doUnmock("./postgres-db")
    vi.resetModules()
    process.env.DATABASE_URL = "postgres://user:pass@ep-test.neon.tech/neondb"
    const capturedQueries: string[] = []
    const orderId = "11111111-1111-4111-8111-111111111111"
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}"))
        capturedQueries.push(String(body.query || ""))
        return new Response(
          JSON.stringify({
            rows: [
              {
                id: orderId,
                created_at: new Date().toISOString(),
                customer_name: "PG Guard",
                phone: "9876543210",
                delivery_mode: "buzz",
                items: [],
                subtotal: 500,
                status: "shipped",
                tracking_number: "GRB-PG01",
                carrier: "Go RoBo",
                notes: "{}",
                maps_url: null,
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      })
    )
    try {
      const { pgUpdateOrder } = await import("./postgres-db")
      const res = await pgUpdateOrder(orderId, {
        status: "shipped",
        carrier_tracking_url: "https://prtr.in/should-stay-in-notes",
        notes: "{}",
      })
      expect(res?.status).toBe("shipped")
      expect(capturedQueries).toHaveLength(1)
      expect(capturedQueries[0]).not.toContain("carrier_tracking_url")
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
