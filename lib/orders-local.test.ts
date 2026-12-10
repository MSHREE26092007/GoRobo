import { describe, expect, it } from "vitest"
import { mergeServerOrders, type Order } from "@/lib/orders-local"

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
