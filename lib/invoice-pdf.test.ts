import { NextRequest } from "next/server"
import { beforeAll, describe, expect, it, vi } from "vitest"

const SECRET = "invoice-pdf-test-secret"

async function invoiceText(order: Record<string, unknown>): Promise<string> {
  const { POST } = await import("@/app/api/pdf/route")
  const res = await POST(
    new NextRequest("https://shop.test/api/pdf", {
      method: "POST",
      headers: { "content-type": "application/json", "x-admin-key": SECRET },
      body: JSON.stringify({
        id: "ord-1",
        tracking_number: "GRB-1",
        customer_name: "Test Buyer",
        phone: "9840123456",
        subtotal: 100,
        items: [{ itemId: "sku-1", name: "Sensor", quantity: 1, price: 100 }],
        ...order,
      }),
    })
  )
  expect(res.status).toBe(200)
  return Buffer.from(await res.arrayBuffer()).toString("latin1")
}

describe("the invoice PDF", () => {
  beforeAll(() => {
    process.env.ADMIN_SECRET_KEY = SECRET
  })

  it("never says more about an order than its status does", async () => {
    expect(await invoiceText({ status: "delivered" })).toContain("(ORDER DELIVERED)")
    expect(await invoiceText({ status: "pending" })).toContain("(ORDER RECEIVED)")
    const cancelled = await invoiceText({ status: "cancelled" })
    expect(cancelled).toContain("(ORDER CANCELLED)")
    expect(cancelled).not.toContain("ORDER CONFIRMED")
  })

  it("does not call itself certified or verified, because nothing signs it", async () => {
    expect(await invoiceText({ status: "delivered" })).not.toMatch(/certified|verified/i)
  })

  it("prints the whole delivery name, with the confirmed time on its own line", async () => {
    const unconfirmed = await invoiceText({ delivery_mode: "buzz" })
    expect(unconfirmed).toContain("Buzz Delivery \\(Chennai\\)")

    vi.resetModules()
    vi.doMock("@/lib/store-facts", async (original) => ({
      ...(await original<typeof import("@/lib/store-facts")>()),
      confirmedDeliveryTime: () => "60 to 90 minutes",
    }))
    const confirmed = await invoiceText({ delivery_mode: "buzz" })
    vi.doUnmock("@/lib/store-facts")
    vi.resetModules()
    expect(confirmed).toContain("Buzz Delivery \\(Chennai\\)")
    expect(confirmed).toContain("(60 to 90 minutes)")
  })
})
