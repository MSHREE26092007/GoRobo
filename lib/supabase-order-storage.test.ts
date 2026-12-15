import { afterEach, describe, expect, it, vi } from "vitest"
import { fetchAllOrders, fetchOrdersForUser, insertOrder, type Order } from "@/lib/orders-db"
import { pgFetchAllOrders, pgInsertOrder } from "@/lib/postgres-db"
import { getSupabaseAdmin, isSupabaseReachable } from "@/lib/supabase-server"

vi.mock("@/lib/postgres-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/postgres-db")>()),
  pgInsertOrder: vi.fn(),
  pgFetchAllOrders: vi.fn(),
}))

vi.mock("@/lib/supabase-server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabase-server")>()),
  isSupabaseReachable: vi.fn(),
  getSupabaseAdmin: vi.fn(),
}))

const orderInput = {
  customer_name: "Order Storage Test",
  phone: "9876543210",
  items: [{ itemId: "1", quantity: 1, price: 380 }],
  subtotal: 380,
  user_id: "test-customer",
}

function configureSupabaseOrders() {
  vi.stubEnv("GOROBO_ORDER_STORAGE", "supabase")
  vi.stubEnv("VERCEL", "1")
  vi.stubEnv("DATABASE_URL", "postgresql://test:dummy@db.invalid/orders")
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "local-test-only")
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetAllMocks()
})

describe("Supabase order storage", () => {
  it("writes to the shared orders table and reads newer and historical orders together", async () => {
    configureSupabaseOrders()
    vi.mocked(isSupabaseReachable).mockResolvedValue({ configured: true, reachable: true })

    const supabaseRows: Order[] = []
    const insert = vi.fn((row: Order) => ({
      select: () => ({
        single: async () => {
          const saved = { ...row, created_at: new Date().toISOString() }
          supabaseRows.push(saved)
          return { data: saved, error: null }
        },
      }),
    }))
    const from = vi.fn(() => ({
      insert,
      select: () => ({
        order: () => ({ range: async () => ({ data: supabaseRows, error: null }) }),
      }),
    }))
    vi.mocked(getSupabaseAdmin).mockReturnValue(
      { from } as unknown as ReturnType<typeof getSupabaseAdmin>,
    )

    const order = await insertOrder(orderInput)
    expect(pgInsertOrder).not.toHaveBeenCalled()
    expect(from).toHaveBeenCalledWith("orders")
    expect(supabaseRows).toHaveLength(1)
    expect(supabaseRows[0].id).toBe(order.id)

    const olderOrder = {
      ...order,
      id: "historic-order",
      created_at: "2026-01-01T00:00:00.000Z",
    }
    vi.mocked(pgFetchAllOrders).mockResolvedValue([olderOrder])
    expect((await fetchAllOrders()).map(row => row.id)).toEqual([order.id, olderOrder.id])
    expect((await fetchOrdersForUser({ userId: orderInput.user_id })).map(row => row.id))
      .toEqual([order.id, olderOrder.id])
  })

  it("refuses to confirm checkout while the configured Supabase store is unreachable", async () => {
    configureSupabaseOrders()
    vi.mocked(isSupabaseReachable).mockResolvedValue({ configured: true, reachable: false })
    await expect(insertOrder(orderInput)).rejects.toThrow("Shared order storage is unavailable")
    expect(pgInsertOrder).not.toHaveBeenCalled()
  })
})
