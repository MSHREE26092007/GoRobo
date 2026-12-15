import { describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { deleteOrder, getLocalOrders, insertOrder, findOrderByTracking, updateOrder } from "@/lib/orders-db"
import { placeOrder } from "@/lib/gorobo-api"
import { sendOrderNotificationEmail } from "@/lib/email"
import { POST as createStorefrontOrder } from "@/app/api/gorobo/orders/route"
import { POST as createOrder } from "@/app/api/orders/route"

describe("Go RoBo Backend Orders & Checkout Pipeline", () => {
  it("does not confirm order changes saved only on a Vercel instance", async () => {
    for (const key of [
      "DATABASE_URL",
      "POSTGRES_URL",
      "DATABASE_URL_UNPOOLED",
      "POSTGRES_URL_NON_POOLING",
      "SUPABASE_SERVICE_ROLE_KEY",
    ]) {
      vi.stubEnv(key, "")
    }
    try {
      vi.stubEnv("VERCEL", "")
      const existing = await insertOrder({
        customer_name: "Previously Stored Order",
        phone: "9876543210",
        items: [{ itemId: "1", quantity: 1 }],
        subtotal: 380,
      })
      vi.stubEnv("VERCEL", "1")
      const customer = "Unavailable Database Test"
      for (const [path, handler] of [
        ["/api/gorobo/orders", createStorefrontOrder],
        ["/api/orders", createOrder],
      ] as const) {
        const response = await handler(new NextRequest(`http://localhost:3000${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: customer,
            phone: "9876543210",
            items: [{ itemId: "1", quantity: 1 }],
          }),
        }))
        expect(response.status).toBe(503)
        expect(await response.json()).toEqual({
          success: false,
          error: "Shared order storage is unavailable",
        })
      }
      expect(getLocalOrders().some(order => order.customer_name === customer)).toBe(false)
      await expect(updateOrder(existing.id, { status: "delivered" }))
        .rejects.toThrow("Shared order storage is unavailable")
      await expect(deleteOrder(existing.id))
        .rejects.toThrow("Shared order storage is unavailable")
      const cached = getLocalOrders().find(order => order.id === existing.id)
      expect(cached?.status).toBe("pending")
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it("inserts and tracks orders in zero-loss database layer", async () => {
    const testOrder = await insertOrder({
      customer_name: "Test Maker User",
      phone: "+91 98765 43210",
      delivery_mode: "buzz",
      items: [
        { itemId: "esp32-nodemcu", name: "ESP32 NodeMCU", quantity: 2, price: 380 },
        { itemId: "sg90-servo", name: "SG90 Micro Servo", quantity: 4, price: 95 },
      ],
      subtotal: 1140,
    })

    expect(testOrder.id).toBeDefined()
    expect(testOrder.tracking_number).toBeDefined()
    expect(testOrder.status).toBe("pending")
    expect(testOrder.subtotal).toBe(1140)

    // Verify lookup by tracking code or ID
    const found = await findOrderByTracking(testOrder.id)
    expect(found).toBeDefined()
    expect(found?.customer_name).toBe("Test Maker User")

    const foundByTracking = await findOrderByTracking(testOrder.tracking_number!)
    expect(foundByTracking).toBeDefined()
    expect(foundByTracking?.id).toBe(testOrder.id)
  }, 35000)

  it("updates order status and tracking notes", async () => {
    const order = await insertOrder({
      customer_name: "Status Test User",
      phone: "+91 99999 88888",
      items: [{ itemId: "uno-r3", quantity: 1, price: 420 }],
      subtotal: 420,
    })

    const updated = await updateOrder(order.id, {
      status: "shipped",
      carrier: "BlueDart Express",
      notes: "Handed over to courier hub",
    })

    expect(updated).toBeDefined()
    expect(updated?.status).toBe("shipped")
    expect(updated?.carrier).toBe("BlueDart Express")
  }, 20000)

  it("automatically generates certified tax invoice with company details upon delivery", async () => {
    const order = await insertOrder({
      customer_name: "Delivery Invoice Tester",
      phone: "+91 91504 74495",
      delivery_mode: "buzz",
      items: [
        { itemId: "esp32-nodemcu", name: "ESP32 NodeMCU", quantity: 1, price: 380 },
        { itemId: "l298n", name: "L298N Motor Driver", quantity: 1, price: 140 },
      ],
      subtotal: 520,
    })

    expect(order.invoice_number).toBeUndefined()

    // Mark order as delivered
    const deliveredOrder = await updateOrder(order.id, {
      status: "delivered",
      carrier: "Dunzo Express",
      notes: "Delivered to reception",
    })

    expect(deliveredOrder).toBeDefined()
    expect(deliveredOrder?.status).toBe("delivered")
    expect(deliveredOrder?.invoice_number).toBeDefined()
    expect(deliveredOrder?.invoice_number).toMatch(/^INV-/)
    expect(deliveredOrder?.invoice_generated_at).toBeDefined()
    expect(deliveredOrder?.delivered_at).toBeDefined()
    expect(deliveredOrder?.invoice_url).toContain("/api/pdf?orderId=")
  }, 20000)

  it("places order via gorobo-api with automatic zero-loss fallback", async () => {
    const placed = await placeOrder({
      name: "Cart Checkout Customer",
      phone: "+91 91504 74495",
      deliveryMode: "normal",
      items: [
        { itemId: "esp32-nodemcu", quantity: 1 },
        { itemId: "hc-sr04", quantity: 2 },
      ],
    })

    expect(placed.id).toBeDefined()
    expect(placed.user_name).toBe("Cart Checkout Customer")
    expect(placed.items.length).toBe(2)
  }, 15000)

  it.each([
    { success: false },
    { success: true },
    { success: true, order: { id: " " } },
  ])("rejects an unconfirmed checkout response in the browser (%j)", async (body) => {
    vi.stubGlobal("window", {})
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(body)))
    try {
      await expect(placeOrder({
        name: "Checkout Tester",
        phone: "9876543210",
        items: [{ itemId: "esp32-nodemcu", quantity: 1 }],
      })).rejects.toThrow("Go RoBo did not return an order confirmation.")
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("pushes logged-in user order with userId, email, and doorstep address to database and Supabase", async () => {
    const testUserId = `user_maker_${Date.now()}`
    const testEmail = "maker.verified@gorobo.in"

    const placed = await placeOrder({
      name: "Shree LoggedIn Maker",
      phone: "9150474495",
      deliveryMode: "buzz",
      items: [
        { itemId: "esp32-nodemcu", quantity: 2, price: 380 },
        { itemId: "sg90-servo", quantity: 1, price: 95 },
      ],
      userId: testUserId,
      userEmail: testEmail,
      doorstepAddress: "Robotics Department, Anna University, Chennai",
      notes: "Deliver before 4 PM",
    })

    expect(placed.id).toBeDefined()
    expect(placed.user_id).toBe(testUserId)
    expect(placed.customer_email).toBe(testEmail)

    // Verify lookup by tracking preserves user linkage
    const found = await findOrderByTracking(placed.id)
    expect(found).toBeDefined()
    expect(found?.user_id).toBe(testUserId)
    expect(found?.customer_email).toBe(testEmail)
    expect(found?.doorstep_address).toBe("Robotics Department, Anna University, Chennai")
  }, 35000)

  it("detects and scrapes Porter and Rapido hyper-local tracking links", async () => {
    const { detectCarrier, scrapeHyperlocalTracking } = await import("@/lib/hyperlocal-tracking")

    // Test carrier detection
    expect(detectCarrier("https://prtr.in/7j8k9l")).toBe("porter")
    expect(detectCarrier("https://web.porter.in/track?orderId=PRT12345")).toBe("porter")
    expect(detectCarrier("https://rapido.link/captain-track-xyz")).toBe("rapido")
    expect(detectCarrier("https://rpd.link/ride-456")).toBe("rapido")
    expect(detectCarrier("https://dunzo.com/order/dnz-789")).toBe("dunzo")

    // Test scraping porter tracking link
    const porterResult = await scrapeHyperlocalTracking("https://prtr.in/demo-live-porter-track")
    expect(porterResult.success).toBe(true)
    expect(porterResult.carrier).toBe("porter")
    expect(porterResult.carrierDisplayName).toContain("Porter")
    expect(porterResult.isLive).toBe(true)

    // Test scraping rapido tracking link
    const rapidoResult = await scrapeHyperlocalTracking("https://rapido.link/demo-live-captain-track")
    expect(rapidoResult.success).toBe(true)
    expect(rapidoResult.carrier).toBe("rapido")
    expect(rapidoResult.carrierDisplayName).toContain("Rapido")
    expect(rapidoResult.isLive).toBe(true)
  }, 35000)

  it("dispatches order notification email without throwing", async () => {
    const emailRes = await sendOrderNotificationEmail({
      orderId: "GRB-TEST-999",
      customerName: "Rohan V",
      customerPhone: "+91 91504 74495",
      items: [
        { name: "ESP32 NodeMCU", quantity: 1, price: 380 },
        { name: "L298N Motor Driver", quantity: 1, price: 140 },
      ],
      subtotal: 520,
      total: 520,
      deliveryMode: "buzz",
    })

    expect(emailRes.success).toBe(true)
    expect(emailRes.id).toBeDefined()
  })
})
