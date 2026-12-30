import { NextRequest } from "next/server"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { DELIVERY_CHARGE_NOTE, DISCOUNT_NOTE, FAULT_NOTE, INVOICE_NOTE } from "@/lib/store-facts"

async function answer(question: string): Promise<string> {
  const { POST } = await import("@/app/api/chat/route")
  const res = await POST(
    new NextRequest("https://shop.test/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: question }] }),
    })
  )
  expect(res.status).toBe(200)
  return (await res.json()).content
}

describe("what the assistant says about the shop's terms when no AI service is set up", () => {
  beforeAll(() => {
    for (const key of ["GEMINI_API_KEY", "GOOGLE_API_KEY", "OPENAI_API_KEY"]) vi.stubEnv(key, "")
  })

  it.each([
    ["what is the delivery charge", DELIVERY_CHARGE_NOTE],
    ["is delivery free", DELIVERY_CHARGE_NOTE],
    ["how much for shipping", DELIVERY_CHARGE_NOTE],
    ["any discount for bulk orders", DISCOUNT_NOTE],
    ["do you have a promo code or coupon", DISCOUNT_NOTE],
    ["do you give a gst invoice", INVOICE_NOTE],
    ["what is your return policy", FAULT_NOTE],
    ["My order was delivered damaged. Can I return it?", FAULT_NOTE],
    ["the sensor was delivered broken", FAULT_NOTE],
    ["Where is my order? It says delivered.", "How to Track Your Go RoBo Order"],
    ["can I track my buzz delivery", "How to Track Your Go RoBo Order"],
  ])("%s", async (question, fact) => {
    expect(await answer(question)).toContain(fact)
  })

  it.each([
    ["what is the delivery charge", DELIVERY_CHARGE_NOTE],
    ["my part was delivered broken", FAULT_NOTE],
    ["the board was shipped to me with a defect", FAULT_NOTE],
  ])("on a phone call: %s", async (question, fact) => {
    const { generateVoiceReply } = await import("@/lib/voice-bot")
    expect(await generateVoiceReply(question, [])).toContain(fact)
  })
})
