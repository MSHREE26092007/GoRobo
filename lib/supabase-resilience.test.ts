import { GOROBO_SUPABASE_URL } from "./supabase-config"
import { afterEach, describe, expect, it, vi } from "vitest"
import { getLiveProducts, invalidateLiveProductsCache } from "@/lib/products-db"
import {
  invalidateSupabaseReachabilityCache,
  isSupabaseReachable,
  markSupabaseUnavailable,
} from "@/lib/supabase-server"
import { insertOrder, findOrderByTracking } from "@/lib/orders-db"
import { isPostgresConfigured, mapPostgresOrderRow, mapPostgresProductRow } from "@/lib/postgres-db"

describe("Supabase fallback and reachability resilience", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const originalAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const originalDbUrl = process.env.DATABASE_URL
  const originalDbUnpooledUrl = process.env.DATABASE_URL_UNPOOLED
  const originalPgUrl = process.env.POSTGRES_URL
  const originalPgNonPoolingUrl = process.env.POSTGRES_URL_NON_POOLING

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl
    if (originalAnon === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnon
    if (originalServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey
    if (originalDbUrl === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = originalDbUrl
    if (originalDbUnpooledUrl === undefined) delete process.env.DATABASE_URL_UNPOOLED
    else process.env.DATABASE_URL_UNPOOLED = originalDbUnpooledUrl
    if (originalPgUrl === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = originalPgUrl
    if (originalPgNonPoolingUrl === undefined) delete process.env.POSTGRES_URL_NON_POOLING
    else process.env.POSTGRES_URL_NON_POOLING = originalPgNonPoolingUrl
    vi.restoreAllMocks()
    invalidateLiveProductsCache()
    invalidateSupabaseReachabilityCache()
  })

  it("reports unconfigured Supabase without throwing", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    const status = await isSupabaseReachable(true)
    expect(status.configured).toBe(false)
    expect(status.reachable).toBe(false)
  })

  it("detects unreachable Supabase health endpoint gracefully", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = GOROBO_SUPABASE_URL
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key"
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("ENOTFOUND"))

    const status = await isSupabaseReachable(true)
    expect(status.configured).toBe(true)
    expect(status.reachable).toBe(false)
    expect(status.reason).toContain("ENOTFOUND")
  })

  it("short-circuits subsequent reachability probes when marked unavailable", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = GOROBO_SUPABASE_URL
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    markSupabaseUnavailable("DNS ENOTFOUND")
    const status = await isSupabaseReachable()

    expect(status.configured).toBe(true)
    expect(status.reachable).toBe(false)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("falls back rapidly to bundled catalog without hanging", async () => {
    delete process.env.DATABASE_URL
    delete process.env.DATABASE_URL_UNPOOLED
    delete process.env.POSTGRES_URL
    delete process.env.POSTGRES_URL_NON_POOLING
    markSupabaseUnavailable("Supabase Auth is unreachable (fetch failed).")
    const start = Date.now()
    const result = await getLiveProducts()
    const elapsed = Date.now() - start

    expect(result.source).toBe("bundled")
    expect(result.items.length).toBeGreaterThan(0)
    expect(elapsed).toBeLessThan(2000)
  })

  it("accepts and retrieves checkout orders rapidly when Supabase is unreachable", async () => {
    delete process.env.DATABASE_URL
    delete process.env.DATABASE_URL_UNPOOLED
    delete process.env.POSTGRES_URL
    delete process.env.POSTGRES_URL_NON_POOLING
    process.env.NEXT_PUBLIC_SUPABASE_URL = GOROBO_SUPABASE_URL
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key"
    markSupabaseUnavailable("Supabase Auth is unreachable (fetch failed).")
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    const start = Date.now()
    const order = await insertOrder({
      customer_name: "Fast Fallback Tester",
      phone: "9876543210",
      delivery_mode: "normal",
      items: [{ itemId: "1", name: "60W soldering iron with temperature control", quantity: 1, price: 380 }],
      subtotal: 380,
    })
    const found = await findOrderByTracking(order.tracking_number!)
    const elapsed = Date.now() - start

    expect(order.id).toBeDefined()
    expect(order.tracking_number).toMatch(/^GRB-/)
    expect(found?.id).toBe(order.id)
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(elapsed).toBeLessThan(500)
  })

  it("normalizes Postgres order rows and detects configured DATABASE_URL", () => {
    process.env.DATABASE_URL = "postgresql://user:pass@ep-example.neon.tech/neondb?sslmode=require"
    expect(isPostgresConfigured()).toBe(true)

    const mapped = mapPostgresOrderRow({
      id: "11111111-1111-4111-8111-111111111111",
      created_at: new Date("2026-12-06T10:00:00.000Z"),
      customer_name: "Neon Tester",
      phone: "9876543210",
      delivery_mode: "buzz",
      courier_tracking_url: "https://prtr.in/live-123",
      items: JSON.stringify([{ itemId: "1", name: "Arduino Uno", quantity: 1, price: 450 }]),
      subtotal: "450",
      status: "pending",
      tracking_number: "GRB-TEST1",
      notes: JSON.stringify({
        userId: "u_1",
        customerEmail: "maker@gorobo.in",
        doorstepAddress: "Chennai",
        customNote: "Ring bell",
      }),
    })

    expect(mapped.subtotal).toBe(450)
    expect(mapped.items).toHaveLength(1)
    expect(mapped.user_id).toBe("u_1")
    expect(mapped.customer_email).toBe("maker@gorobo.in")
    expect(mapped.doorstep_address).toBe("Chennai")
    expect(mapped.carrier_tracking_url).toBe("https://prtr.in/live-123")
    expect(mapped.notes).toBe("Ring bell")
    expect(mapped.is_historical).toBe(false)
  })

  it("normalizes Postgres catalog product rows cleanly", () => {
    const prod = mapPostgresProductRow({
      id: "GRB-0293",
      name: "60W soldering iron with temperature control",
      category: "Accesories & Cables",
      description: "Soldering iron",
      base_price: "380",
      margin: "35",
      price: "415",
      image: "",
      in_stock: true,
    })

    expect(prod.id).toBe("GRB-0293")
    expect(prod.price).toBe(415)
    expect(prod.base_price).toBe(380)
    expect(prod.margin).toBe(35)
    expect(prod.image).toBe("/images/products/_placeholder.svg")
    expect(prod.inStock).toBe(true)
  })

  it("never false-matches non-existent letter-only GRB tracking codes onto unrelated orders", async () => {
    delete process.env.DATABASE_URL
    delete process.env.POSTGRES_URL
    markSupabaseUnavailable("Offline fallback test")

    const foundMissing = await findOrderByTracking("GRB-NONEX")
    expect(foundMissing).toBeNull()
  })
})
