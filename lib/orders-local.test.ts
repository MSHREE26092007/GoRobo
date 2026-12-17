import { describe, expect, it, vi } from "vitest"
import { clearLocalOrders, getLocalOrders, matchesOrderOwner, mergeServerOrders, saveSingleLocalOrder, setActiveOrderCacheScope, type Order } from "@/lib/orders-local"

const makeOrder = (overrides: Partial<Order>): Order => ({
  id: "purchase-1",
  created_at: "2026-12-10T08:00:00.000Z",
  customer_name: "Test Buyer",
  phone: "9876543210",
  delivery_mode: "normal",
  items: [{ itemId: "esp32", name: "ESP32", quantity: 1, price: 350 }],
  subtotal: 350,
  status: "pending",
  tracking_number: "GRB-12345",
  carrier: null,
  notes: null,
  maps_url: null,
  ...overrides,
})

describe("mergeServerOrders", () => {
  it("shows a successful purchase once and keeps its authoritative server details", () => {
    const serverPurchase = makeOrder({ subtotal: 350, status: "confirmed" })
    const staleLocalPurchase = makeOrder({ subtotal: 300, status: "pending" })

    const orders = mergeServerOrders([serverPurchase], [staleLocalPurchase])

    expect(orders).toEqual([serverPurchase])
  })
})

describe("customer order isolation", () => {
  it("uses the account ID even when two customers share delivery details", () => {
    const order = makeOrder({ user_id: "a", customer_email: "b@example.org" })
    expect(matchesOrderOwner(order, { userId: "a" })).toBe(true)
    expect(matchesOrderOwner(order, { userId: "b", phone: order.phone, email: order.customer_email })).toBe(false)
  })

  it("allows verified contact recovery for unlinked orders", () => {
    const order = makeOrder({ customer_email: "buyer@example.org" })
    expect(matchesOrderOwner(order, { phone: "+91 9876543210" })).toBe(true)
    expect(matchesOrderOwner(order, { email: "Buyer@example.org" })).toBe(true)
    expect(matchesOrderOwner(order, { userId: "b" })).toBe(false)
  })

  it("drops late checkout responses from the previous account", () => {
    vi.stubGlobal("window", {})
    try {
      setActiveOrderCacheScope("a")
      const order = makeOrder({ user_id: "a" })
      saveSingleLocalOrder(order)
      expect(getLocalOrders()).toEqual([order])
      setActiveOrderCacheScope("b")
      saveSingleLocalOrder(order)
      expect(getLocalOrders()).toEqual([])
      setActiveOrderCacheScope("a")
      expect(getLocalOrders()).toEqual([])
    } finally {
      clearLocalOrders()
      vi.unstubAllGlobals()
    }
  })
})
