import { afterEach, describe, expect, it, vi } from "vitest"
import { getLiveProducts, invalidateLiveProductsCache } from "@/lib/products-db"
import {
  invalidateSupabaseReachabilityCache,
  isSupabaseReachable,
  markSupabaseUnavailable,
} from "@/lib/supabase-server"
import { insertOrder, findOrderByTracking } from "@/lib/orders-db"

describe("Supabase fallback and reachability resilience", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const originalAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnon
    process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey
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
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unreachable-test-ref.supabase.co"
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key"
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("ENOTFOUND"))

    const status = await isSupabaseReachable(true)
    expect(status.configured).toBe(true)
    expect(status.reachable).toBe(false)
    expect(status.reason).toContain("ENOTFOUND")
  })

  it("short-circuits subsequent reachability probes when marked unavailable", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unreachable-cache-test.supabase.co"
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    markSupabaseUnavailable("DNS ENOTFOUND")
    const status = await isSupabaseReachable()

    expect(status.configured).toBe(true)
    expect(status.reachable).toBe(false)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("falls back rapidly to bundled catalog without hanging", async () => {
    const start = Date.now()
    const result = await getLiveProducts()
    const elapsed = Date.now() - start

    expect(result.source).toBe("bundled")
    expect(result.items.length).toBeGreaterThan(0)
    expect(elapsed).toBeLessThan(2000)
  })

  it("accepts and retrieves checkout orders rapidly when Supabase is unreachable", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unreachable-order-test.supabase.co"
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
})
