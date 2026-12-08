import { afterEach, describe, expect, it, vi } from "vitest"
import { buildOrderAlertMessage, resolveOrderItemName } from "./orders-local"
import {
  buildMaskedNotificationStatus,
  normalizeToE164,
  type NotificationSettingsRecord,
} from "./notifications"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("order alert formatting & item name resolution", () => {
  it("resolves generic or SKU-only order item names from catalog map cleanly", () => {
    const map = new Map<string, string>([
      ["grb-1753", "ESP32 CAM WiFi Module Programmer board"],
      ["grb-4554", "TowerPro SG90 180 Servo Motor Ideal for Arduino, Robots & DIY Projects"],
    ])

    expect(
      resolveOrderItemName({ itemId: "GRB-1753", name: "Electronic Component", quantity: 1 }, map)
    ).toBe("ESP32 CAM WiFi Module Programmer board")

    expect(
      resolveOrderItemName({ itemId: "GRB-4554", quantity: 2 }, map)
    ).toBe("TowerPro SG90 180 Servo Motor Ideal for Arduino, Robots & DIY Projects")

    expect(
      resolveOrderItemName(
        {
          itemId: "GRB-5594",
          name: "1 Channel 5V Relay Module for Arduino, Raspberry Pi & Microcontrollers",
          quantity: 1,
        },
        map
      )
    ).toBe("1 Channel 5V Relay Module for Arduino, Raspberry Pi & Microcontrollers")
  })

  it("builds a full-detail WhatsApp Order Came alert message without truncating names", () => {
    const msg = buildOrderAlertMessage({
      orderId: "06122026-4a75-4c8d-9f1e-824823189702",
      trackingNumber: "GRB-HAR02",
      customerName: "Harshan (Harshan B)",
      phone: "8248231897",
      deliveryMode: "buzz",
      items: [
        {
          itemId: "GRB-5594",
          name: "1 Channel 5V Relay Module for Arduino, Raspberry Pi & Microcontrollers",
          quantity: 2,
          price: 90,
        },
      ],
      total: 180,
      mapsUrl: "https://share.google/rV1moJYM4mMZFYNcI",
      appUrl: "https://go-robo.vercel.app",
    })

    expect(msg).toContain("Order Came! Go RoBo (#GRB-HAR02)")
    expect(msg).toContain("Harshan (Harshan B)")
    expect(msg).toContain("+91 8248231897")
    expect(msg).toContain("Buzz Delivery")
    expect(msg).toContain("1 Channel 5V Relay Module for Arduino, Raspberry Pi & Microcontrollers x 2 — ₹180")
    expect(msg).toContain("https://go-robo.vercel.app/admin")
  })
})

describe("WhatsApp agent settings helpers", () => {
  it("normalizes Indian and international phone numbers to E.164", () => {
    expect(normalizeToE164("9150474495")).toBe("+919150474495")
    expect(normalizeToE164("+91 91504 74495")).toBe("+919150474495")
    expect(normalizeToE164("+14155238886")).toBe("+14155238886")
  })

  it("masks credentials and accurately detects configured WhatsApp channels", () => {
    const base: NotificationSettingsRecord = {
      admin_whatsapp_phone: "9150474495",
      callmebot_api_key: "",
      twilio_whatsapp_from: "",
      meta_phone_number_id: "",
      meta_access_token: "",
      webhook_url: "",
      twilio_sms_enabled: false,
      email_enabled: true,
      updated_at: "2026-12-08T00:00:00.000Z",
    }

    const unconfigured = buildMaskedNotificationStatus(base)
    expect(unconfigured.whatsapp_configured).toBe(false)
    expect(unconfigured.admin_whatsapp_phone_masked).toContain("4495")

    const withCallMeBot = buildMaskedNotificationStatus({
      ...base,
      callmebot_api_key: "secret-key-123",
    })
    expect(withCallMeBot.whatsapp_configured).toBe(true)
    expect(withCallMeBot.has_callmebot_key).toBe(true)
    expect(withCallMeBot.active_channels).toContain("CallMeBot WhatsApp")
    expect(JSON.stringify(withCallMeBot)).not.toContain("secret-key-123")
  })
})
