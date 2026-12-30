import { describe, expect, it, vi } from "vitest"

// Quotations are kept in a file on the server. Nothing here may write one.
vi.mock("fs", async (original) => {
  const real = await original<typeof import("fs")>()
  const quiet = { ...real, writeFileSync: vi.fn(), mkdirSync: vi.fn(), appendFileSync: vi.fn() }
  return { ...quiet, default: quiet }
})

import { formatQuotationMarkdown, calculateQuotation } from "@/lib/quotation"

describe("a quotation", () => {
  const quotation = calculateQuotation("2 arduino uno, 3 hc-sr04")

  it("adds up the parts, with no discount and no delivery charge", () => {
    const parts = quotation.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
    expect(parts).toBeGreaterThan(0)
    expect(quotation.subtotal).toBe(parts)
    expect(quotation.grandTotal).toBe(parts)
  })

  it("says that the delivery charge comes from the delivery partner", () => {
    const text = formatQuotationMarkdown(quotation)
    expect(text).toContain("Total without delivery:")
    expect(text).toContain("Depends on the delivery partner")
    expect(text).not.toMatch(/discount|free|₹50\b|tax invoice|replacement/i)
  })
})
