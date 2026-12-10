import { describe, expect, it } from "vitest"
import { applyMargin, formatINR } from "@/lib/products"

describe("applyMargin", () => {
  const cases: Array<[number, number]> = [
    // [basePrice, expected margin]
    [4, 1],
    [5, 5],
    [10, 5],
    [25, 10],
    [50, 10],
    [75, 25],
    [100, 25],
    [150, 50],
    [200, 50],
    [350, 100],
    [500, 100],
    [600, 150],
    [750, 150],
    [900, 200],
    [1000, 200],
    [1500, 300],
    [25000, 300],
  ]

  it.each(cases)("base %i adds margin tier correctly", (base, margin) => {
    expect(applyMargin(base)).toBe(base + margin)
  })
})

describe("formatINR", () => {
  it("formats whole rupees with two decimals", () => {
    expect(formatINR(280)).toBe("\u20B9280.00")
  })

  it("uses Indian digit grouping (lakh/crore)", () => {
    expect(formatINR(230000)).toBe("\u20B92,30,000.00")
    expect(formatINR(12345678)).toBe("\u20B91,23,45,678.00")
  })

  it("keeps paise", () => {
    expect(formatINR(99.5)).toBe("\u20B999.50")
  })
})
