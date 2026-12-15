import { afterEach, describe, expect, it, vi } from "vitest"
import { placeOrder } from "@/lib/gorobo-api"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("placeOrder", () => {
  it("rejects a malformed success response instead of reporting an unsaved order", async () => {
    vi.stubGlobal("window", {})
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, order: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    )

    await expect(
      placeOrder({
        name: "Test Buyer",
        phone: "9876543210",
        items: [{ itemId: "test-item", quantity: 1 }],
      }),
    ).rejects.toThrow("Go RoBo did not return an order confirmation.")
  })
})
