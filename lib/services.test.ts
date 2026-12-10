import { describe, expect, it } from "vitest"
import knowledgeBase from "@/lib/knowledgeBase.json"
import { generateInquiryHtml, sendInquiryEmail } from "@/lib/email"
import { initiateMaskedCall, generateSupportTwiML } from "@/lib/twilio"

describe("Go RoBo Knowledge Base Integrity", () => {
  it("contains company information and headquarters in Chennai", () => {
    expect(knowledgeBase.company.name).toBe("Go RoBo")
    expect(knowledgeBase.company.headquarters).toContain("Chennai")
    expect(knowledgeBase.company.supportEmail).toBe("goroboservices@gmail.com")
  })

  it("defines Buzz Delivery and Normal Delivery options", () => {
    const buzz = knowledgeBase.deliveryOptions.find((d) => d.id === "buzz")
    const normal = knowledgeBase.deliveryOptions.find((d) => d.id === "normal")

    expect(buzz).toBeDefined()
    expect(buzz?.name).toContain("Buzz Delivery")
    expect(buzz?.coverage).toContain("Chennai")

    expect(normal).toBeDefined()
    expect(normal?.coverage).toContain("All India")
  })

  it("contains robotics component catalog categories and popular items", () => {
    expect(knowledgeBase.featuredCategories.length).toBeGreaterThan(0)
    const mcuCategory = knowledgeBase.featuredCategories.find((c) =>
      c.category.includes("Microcontrollers")
    )
    expect(mcuCategory).toBeDefined()
    expect(mcuCategory?.popularItems.some((i) => i.name.includes("ESP32"))).toBe(true)
  })
})

describe("Masked Telephony & Call Security", () => {
  it("initiates a masked call session without exposing real destination numbers", async () => {
    const session = await initiateMaskedCall({
      clientIdentity: "test_web_user_1",
      topic: "Drone ESC and Motor Driver Specs",
    })

    expect(session.callId).toBeDefined()
    expect(session.sessionToken).toBeDefined()
    expect(session.agentAlias).toBeDefined()
    expect(session.mode).toBe("webrtc")
    // Verify security: No real phone number in session object
    const sessionStr = JSON.stringify(session)
    expect(sessionStr).not.toContain("9150474495")
    expect(sessionStr).not.toContain("+91")
  })

  it("initiates a masked dual-bridge call when customer phone is provided without leaking admin number", async () => {
    const session = await initiateMaskedCall({
      customerPhone: "+91 98765 00000",
      customerName: "Rohan",
      topic: "Bulk Stepper Motors",
    })

    expect(session.callId).toBeDefined()
    expect(session.mode).toBe("bridge")
    expect(session.status).toBe("queued")
    expect(session.virtualCallerId).toBeDefined()

    // Security Verification: Target number must never be in session payload
    const sessionStr = JSON.stringify(session)
    expect(sessionStr).not.toContain("9150474495")
    expect(session.virtualCallerId).not.toContain("9150474495")
  })

  it("generates valid TwiML audio bridge for Twilio Voice routing with virtual caller ID", () => {
    const twiml = generateSupportTwiML()
    expect(twiml).toContain("<Response>")
    expect(twiml).toContain("<Dial")
    expect(twiml).toContain("callerId=")
    expect(twiml).toContain("</Response>")
  })
})

describe("Admin Email Notifications Service", () => {
  it("generates responsive, clean HTML email with customer inquiry details", () => {
    const html = generateInquiryHtml({
      customerName: "Rohan V.",
      customerEmail: "rohan.maker@gmail.com",
      customerPhone: "+91 98765 43210",
      subject: "ESP32-CAM Bulk Inquiries",
      message: "Need 25 units for university robotics lab symposium.",
      source: "Go RoBo Floating AI Chat Widget",
    })

    expect(html).toContain("Go RoBo AI Notification")
    expect(html).toContain("Rohan V.")
    expect(html).toContain("rohan.maker@gmail.com")
    expect(html).toContain("+91 98765 43210")
    expect(html).toContain("ESP32-CAM Bulk Inquiries")
    expect(html).toContain("Need 25 units for university robotics lab symposium.")
  })

  it("dispatches notification and returns provider confirmation", async () => {
    const prevResend = process.env.RESEND_API_KEY
    const prevSmtpHost = process.env.SMTP_HOST
    const prevSmtpUser = process.env.SMTP_USER
    delete process.env.RESEND_API_KEY
    delete process.env.SMTP_HOST
    delete process.env.SMTP_USER
    try {
      const result = await sendInquiryEmail({
        customerName: "Alex Maker",
        customerEmail: "alex@maker.io",
        message: "Testing inquiry pipeline",
      })

      expect(result.success).toBe(true)
      expect(result.id).toBeDefined()
      expect(["resend", "smtp", "simulated"]).toContain(result.provider)
    } finally {
      if (prevResend === undefined) delete process.env.RESEND_API_KEY
      else process.env.RESEND_API_KEY = prevResend
      if (prevSmtpHost === undefined) delete process.env.SMTP_HOST
      else process.env.SMTP_HOST = prevSmtpHost
      if (prevSmtpUser === undefined) delete process.env.SMTP_USER
      else process.env.SMTP_USER = prevSmtpUser
    }
  })
})
