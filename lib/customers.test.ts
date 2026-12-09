import { describe, expect, it } from "vitest"
import {
  buildHistoricalCustomerSeeds,
  getCustomerMatchKey,
  isSyntheticTestCustomerName,
  mergeCustomersWithOrders,
  normalizeOrderItems,
  normalizePhoneDigits,
  type CustomerStoredRecord,
} from "./customers-local"
import type { Order } from "./orders-local"

describe("customers-local helpers", () => {
  it("normalizes Indian phone numbers to trailing 10 digits", () => {
    expect(normalizePhoneDigits("+91 82482 31897")).toBe("8248231897")
    expect(normalizePhoneDigits("918248231897")).toBe("8248231897")
    expect(normalizePhoneDigits("8248231897")).toBe("8248231897")
    expect(normalizePhoneDigits("x")).toBe("")
  })

  it("matches phone-based keys across formatting and falls back to name", () => {
    expect(getCustomerMatchKey("+91 8248231897", "Harshan")).toBe("phone:8248231897")
    expect(getCustomerMatchKey("8248231897", "Harshan B")).toBe("phone:8248231897")
    expect(getCustomerMatchKey("x", "anuradha")).toBe("name:anuradha")
  })

  it("converts legacy unitPrice fields into price cleanly", () => {
    const items = normalizeOrderItems([
      { itemId: "223", quantity: 2, unitPrice: 46 },
      { itemId: "GRB-1753", name: "ESP32 CAM", quantity: 1, price: 199 },
    ])
    expect(items).toEqual([
      { itemId: "223", quantity: 2, price: 46 },
      { itemId: "GRB-1753", name: "ESP32 CAM", quantity: 1, price: 199 },
    ])
  })

  it("deduplicates historical customers sharing a phone number and ignores test fixtures", () => {
    expect(isSyntheticTestCustomerName("Fast Fallback Tester")).toBe(true)
    expect(isSyntheticTestCustomerName("Harshan B")).toBe(false)

    const seeds = buildHistoricalCustomerSeeds([
      {
        id: "1",
        created_at: "2026-09-10T10:00:00Z",
        customer_name: "Gowreesh",
        phone: "8300144343",
        delivery_mode: "normal",
        items: [{ itemId: "8", quantity: 1, price: 89 }],
        subtotal: 89,
        status: "delivered",
        tracking_number: null,
        carrier: null,
        notes: null,
        maps_url: null,
      },
      {
        id: "2",
        created_at: "2026-09-18T10:00:00Z",
        customer_name: "Gowreesh V T",
        phone: "8300144343",
        delivery_mode: "buzz",
        items: [{ itemId: "57", quantity: 2, price: 219 }],
        subtotal: 438,
        status: "delivered",
        tracking_number: null,
        carrier: null,
        notes: null,
        maps_url: null,
      },
      {
        id: "3",
        created_at: "2026-12-07T00:00:00Z",
        customer_name: "Cart Checkout Customer",
        phone: "9150474495",
        delivery_mode: "normal",
        items: [{ itemId: "1", quantity: 1, price: 0 }],
        subtotal: 0,
        status: "pending",
        tracking_number: null,
        carrier: null,
        notes: null,
        maps_url: null,
      },
    ])

    expect(seeds).toHaveLength(1)
    expect(seeds[0].name).toBe("Gowreesh V T")
    expect(seeds[0].historical_orders).toHaveLength(2)
  })

  it("merges custom customer Harshan with both live and historical orders", () => {
    const stored: CustomerStoredRecord[] = [
      {
        id: "11111111-1111-4111-a111-111111111111",
        name: "Harshan (Harshan B)",
        custom_name: "Harshan",
        phone: "8248231897",
        email: null,
        maps_url: "https://share.google/rV1moJYM4mMZFYNcI",
        doorstep_address: null,
        notes: "Order 1 (Sep 9 Buzz ₹490) + Order 2 (Dec 6 Normal ₹388)",
        source: "custom",
        historical_orders: [
          {
            id: "1aac9a13-b7f3-4b2d-8b0a-ad61de4a6473",
            created_at: "2026-09-09T13:30:40.188Z",
            customer_name: "Harshan (Harshan B)",
            phone: "8248231897",
            delivery_mode: "buzz",
            items: [
              { itemId: "GRB-5952", name: "Flame Sensor Module for Fire Detection & Safety Systems", quantity: 2, price: 60 },
              { itemId: "GRB-5263", name: "LM2596 Buck Converter Module DC-DC Step Down Power Supply", quantity: 1, price: 100 },
              { itemId: "GRB-5594", name: "1 Channel 5V Relay Module for Arduino, Raspberry Pi & Microcontrollers", quantity: 1, price: 90 },
              { itemId: "extra-charges", name: "Extra Charges (Buzz Express Delivery & Handling)", quantity: 1, price: 180 },
            ],
            subtotal: 490,
            status: "delivered",
            tracking_number: "GRB-1AAC9",
            carrier: "GoRoBo Express (Electric Scooter)",
            notes: null,
            maps_url: "https://share.google/rV1moJYM4mMZFYNcI",
            is_historical: true,
          },
          {
            id: "06122026-4a75-4c8d-9f1e-824823189702",
            created_at: "2026-12-06T12:00:00.000Z",
            customer_name: "Harshan (Harshan B)",
            phone: "8248231897",
            delivery_mode: "normal",
            items: [
              { itemId: "GRB-1753", name: "ESP32 CAM WiFi Module Programmer board", quantity: 1, price: 100 },
            ],
            subtotal: 100, // Stale archived snapshot overridden by live order subtotal (388)
            status: "processing",
            tracking_number: "GRB-HAR02",
            carrier: "Standard Surface Dispatch",
            notes: null,
            maps_url: "https://share.google/rV1moJYM4mMZFYNcI",
            is_historical: true,
          },
        ],
        created_at: "2026-09-09T13:30:40.188Z",
        updated_at: "2026-12-06T12:00:00.000Z",
      },
      // Duplicate historical archive row arriving AFTER custom row must not hide custom_name or notes
      {
        id: "22222222-2222-4222-a222-222222222222",
        name: "Harshan B",
        custom_name: null,
        phone: "8248231897",
        email: null,
        maps_url: null,
        doorstep_address: null,
        notes: null,
        source: "historical",
        historical_orders: [],
        created_at: "2026-09-09T13:30:40.188Z",
        updated_at: "2026-09-09T13:30:40.188Z",
      },
    ]

    const orders: Order[] = [
      {
        id: "06122026-4a75-4c8d-9f1e-824823189702",
        created_at: "2026-12-06T12:00:00.000Z",
        customer_name: "Harshan (Harshan B)",
        phone: "8248231897",
        delivery_mode: "normal",
        items: [
          { itemId: "GRB-1753", name: "ESP32 CAM WiFi Module Programmer board", quantity: 1, price: 199 },
          { itemId: "GRB-4554", name: "TowerPro SG90 180 Servo Motor Ideal for Arduino, Robots & DIY Projects", quantity: 1, price: 189 },
        ],
        subtotal: 388,
        status: "delivered",
        tracking_number: "GRB-HAR02",
        carrier: "Standard Surface Dispatch",
        notes: null,
        maps_url: "https://share.google/rV1moJYM4mMZFYNcI",
        is_historical: false,
      },
    ]

    const merged = mergeCustomersWithOrders(stored, orders)
    expect(merged).toHaveLength(1)
    expect(merged[0].custom_name).toBe("Harshan")
    expect(merged[0].notes).toContain("Order 1")
    expect(merged[0].order_count).toBe(2)
    expect(merged[0].buzz_order_count).toBe(1)
    expect(merged[0].total_spent).toBe(878)
    expect(merged[0].orders[0].tracking_number).toBe("GRB-HAR02")
    expect(merged[0].orders[0].subtotal).toBe(388)
    expect(merged[0].orders[1].tracking_number).toBe("GRB-1AAC9")
  })

  it("keeps cancelled-only customer total_spent at zero", () => {
    const merged = mergeCustomersWithOrders([], [
      {
        id: "cancel-only-1",
        created_at: "2026-12-07T10:00:00Z",
        customer_name: "Cancelled Buyer",
        phone: "9876543210",
        delivery_mode: "bolt",
        items: [{ itemId: "1", name: "Sensor", quantity: 1, price: 250 }],
        subtotal: 250,
        status: "cancelled",
        tracking_number: "GRB-CAN01",
        carrier: null,
        notes: null,
        maps_url: null,
        is_historical: false,
      },
    ])

    expect(merged).toHaveLength(1)
    expect(merged[0].total_spent).toBe(0)
  })

  it("keeps distinct 6-digit phone customers separate instead of colliding by name", () => {
    expect(getCustomerMatchKey("234567", "Alex")).toBe("phone:234567")
    expect(getCustomerMatchKey("345678", "Alex")).toBe("phone:345678")

    const merged = mergeCustomersWithOrders(
      [
        {
          id: "cust-6-1",
          name: "Alex",
          custom_name: "Alex A",
          phone: "234567",
          source: "custom",
          historical_orders: [],
          created_at: "2026-12-01T00:00:00Z",
          updated_at: "2026-12-01T00:00:00Z",
        },
        {
          id: "cust-6-2",
          name: "Alex",
          custom_name: "Alex B",
          phone: "345678",
          source: "custom",
          historical_orders: [],
          created_at: "2026-12-01T00:00:00Z",
          updated_at: "2026-12-01T00:00:00Z",
        },
      ],
      []
    )
    expect(merged).toHaveLength(2)
  })

  it("preserves admin-cleared null fields while allowing unset fields to inherit fallbacks", () => {
    const merged = mergeCustomersWithOrders(
      [
        {
          id: "cust-clear-1",
          name: "Priya",
          custom_name: "Priya Labs",
          phone: "9876543211",
          email: null,
          maps_url: null,
          doorstep_address: null,
          cleared_fields: ["email", "maps_url"],
          source: "custom",
          historical_orders: [],
          created_at: "2026-12-01T00:00:00Z",
          updated_at: "2026-12-02T00:00:00Z",
        },
      ],
      [
        {
          id: "ord-clear-1",
          created_at: "2026-12-03T10:00:00Z",
          customer_name: "Priya",
          customer_email: "old-priya@example.com",
          phone: "9876543211",
          delivery_mode: "normal",
          items: [{ itemId: "1", name: "Sensor", quantity: 1, price: 150 }],
          subtotal: 150,
          status: "delivered",
          tracking_number: "GRB-CLR1",
          carrier: null,
          notes: null,
          maps_url: "https://maps.google.com/?q=chennai",
          doorstep_address: "Anna Nagar, Chennai",
          is_historical: false,
        },
      ]
    )

    expect(merged).toHaveLength(1)
    expect(merged[0].email).toBeNull()
    expect(merged[0].maps_url).toBeNull()
    expect(merged[0].doorstep_address).toBe("Anna Nagar, Chennai")
  })

  it("deduplicates order IDs across buckets when a custom customer changes phone numbers", () => {
    const movedOrder: Order = {
      id: "ord-moved-1",
      created_at: "2026-12-05T10:00:00Z",
      customer_name: "Kiran",
      phone: "9000011111",
      delivery_mode: "buzz",
      items: [{ itemId: "1", name: "ESP32", quantity: 1, price: 450 }],
      subtotal: 450,
      status: "delivered",
      tracking_number: "GRB-MOV1",
      carrier: null,
      notes: null,
      maps_url: null,
      is_historical: false,
    }

    const merged = mergeCustomersWithOrders(
      [
        {
          id: "cust-moved-1",
          name: "Kiran",
          custom_name: "Kiran Studio",
          phone: "9000022222",
          source: "custom",
          historical_orders: [{ ...movedOrder, subtotal: 400 }],
          created_at: "2026-12-01T00:00:00Z",
          updated_at: "2026-12-06T00:00:00Z",
        },
      ],
      [movedOrder]
    )

    expect(merged).toHaveLength(1)
    expect(merged[0].phone).toBe("9000022222")
    expect(merged[0].order_count).toBe(1)
    expect(merged[0].total_spent).toBe(450)
  })
})
