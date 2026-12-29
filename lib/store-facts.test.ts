import { describe, expect, it } from "vitest"
import { catalogueSize, deliveryLabel, deliveryTimeText } from "@/lib/store-facts"

describe("delivery times", () => {
  const confirmed = { buzz: "60 to 90 minutes", normal: "3 to 5 days" }
  const unconfirmed = { buzz: null, normal: null }

  it("says the time comes after ordering until the shop has confirmed one", () => {
    expect(deliveryTimeText("buzz", unconfirmed)).toBe("Time confirmed after you order")
    expect(deliveryTimeText("normal", unconfirmed)).toBe("Time confirmed after you order")
  })

  it("shows the confirmed time for the chosen delivery", () => {
    expect(deliveryTimeText("buzz", confirmed)).toBe("60 to 90 minutes")
    expect(deliveryTimeText("normal", confirmed)).toBe("3 to 5 days")
  })

  it("names the delivery, adding a time only when there is one", () => {
    expect(deliveryLabel("buzz", unconfirmed)).toBe("Buzz Delivery (Chennai)")
    expect(deliveryLabel("normal", unconfirmed)).toBe("Normal Delivery")
    expect(deliveryLabel("bolt", unconfirmed)).toBe("Bolt Delivery (Chennai)")
    expect(deliveryLabel("buzz", confirmed)).toBe("Buzz Delivery (Chennai, 60 to 90 minutes)")
    expect(deliveryLabel("normal", confirmed)).toBe("Normal Delivery (3 to 5 days)")
  })

  it("never borrows the Buzz time for Bolt orders", () => {
    expect(deliveryTimeText("bolt", confirmed)).toBe("Time confirmed after you order")
    expect(deliveryLabel("bolt", confirmed)).toBe("Bolt Delivery (Chennai)")
  })
})

describe("catalogueSize", () => {
  const items = Array.from({ length: 6643 })

  it("counts the real catalogue, live or from its saved copy", () => {
    expect(catalogueSize(items, "api")).toBe(6643)
    expect(catalogueSize(items, "static")).toBe(6643)
  })

  it("gives no total while only the short built-in list is on screen", () => {
    expect(catalogueSize(items, "loading")).toBeNull()
    expect(catalogueSize(items, "bundled")).toBeNull()
  })
})
