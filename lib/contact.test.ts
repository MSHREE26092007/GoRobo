import { describe, expect, it } from "vitest"
import {
  build3DPrintingInquiryUrl,
  buildCartInquiryUrl,
  buildComponentRequestUrl,
  buildDroneInquiryUrl,
  buildRoverInquiryUrl,
  buildGeneralInquiryUrl,
  buildInquiryUrl,
  WHATSAPP_NUMBER,
  type CartLine,
} from "@/lib/contact"
import { deliveryLabel } from "@/lib/store-facts"
import type { Product } from "@/lib/products"

const product = (overrides: Partial<Product> = {}): Product => ({
  id: "robu-1",
  name: "ESP32 Dev Board",
  category: "ESP Boards & Shields",
  description: "",
  price: 449,
  image: "",
  inStock: true,
  ...overrides,
})

function decodeWaText(url: string): string {
  expect(url).toContain(`https://wa.me/${WHATSAPP_NUMBER}?text=`)
  const text = new URL(url).searchParams.get("text")
  expect(text).toBeTruthy()
  return text!
}

describe("buildInquiryUrl", () => {
  it("includes product name, category and price", () => {
    const text = decodeWaText(buildInquiryUrl(product()))
    expect(text).toContain("ESP32 Dev Board")
    expect(text).toContain("Category: ESP Boards & Shields")
    expect(text).toContain("\u20B9449.00")
  })

  it("appends optional qty, name and note", () => {
    const text = decodeWaText(
      buildInquiryUrl(product(), { qty: 3, name: "Priya", note: "Need by Friday" }),
    )
    expect(text).toContain("Quantity: 3")
    expect(text).toContain("From: Priya")
    expect(text).toContain("Note: Need by Friday")
  })
})

describe("buildGeneralInquiryUrl", () => {
  it("builds a generic wa.me link without product details", () => {
    const url = buildGeneralInquiryUrl()
    const text = decodeWaText(url)
    expect(text).toContain("I'd like to inquire about your products.")
    expect(text).not.toContain("Category:")
  })
})

describe("buildCartInquiryUrl", () => {
  const lines: CartLine[] = [
    { product: product({ id: "a", price: 100 }), qty: 2 },
    { product: product({ id: "b", price: 250 }), qty: 1 },
  ]

  it("lists each line with per-line and extended prices", () => {
    const text = decodeWaText(buildCartInquiryUrl(lines))
    expect(text).toContain("\u20B9100.00 each (\u20B9200.00)")
    expect(text).toContain("\u20B9250.00 each (\u20B9250.00)")
  })

  it("computes the cart total", () => {
    const text = decodeWaText(buildCartInquiryUrl(lines))
    expect(text).toContain("Total without delivery: \u20B9450.00")
  })

  it("accepts delivery mode as a plain string", () => {
    const buzz = decodeWaText(buildCartInquiryUrl(lines, "buzz"))
    expect(buzz).toContain("Buzz Delivery")
    expect(buzz).not.toContain("Normal Delivery")

    const normal = decodeWaText(buildCartInquiryUrl(lines, "normal"))
    expect(normal).toContain("Delivery: Normal Delivery")
    expect(normal).toContain(`Delivery: ${deliveryLabel("normal")}`)
  })

  it("accepts an options object with customer details", () => {
    const text = decodeWaText(
      buildCartInquiryUrl(lines, {
        deliveryMode: "buzz",
        name: "Sugeeth",
        phone: "9123456780",
        mapsUrl: "https://maps.app.goo.gl/xyz",
      }),
    )
    expect(text).toContain("Customer: Sugeeth")
    expect(text).toContain("Phone: 9123456780")
    expect(text).toContain("Location Link: https://maps.app.goo.gl/xyz")
  })

  it("omits customer fields when not provided", () => {
    const text = decodeWaText(buildCartInquiryUrl(lines))
    expect(text).not.toContain("Customer:")
    expect(text).not.toContain("Location Link:")
  })
})

describe("buildComponentRequestUrl", () => {
  it("includes trimmed search query and sourcing prompt in WhatsApp message", () => {
    const url = buildComponentRequestUrl("  lm2596 buck converter  ")
    const text = decodeWaText(url)
    expect(text).toContain('Searched for: "lm2596 buck converter"')
    expect(text).toContain("couldn't find it")
  })

  it("handles blank query and appends optional customer details", () => {
    const url = buildComponentRequestUrl("   ", {
      name: "Karthik",
      note: "Need 10 pcs SMD",
    })
    const text = decodeWaText(url)
    expect(text).toContain("Looking for a component not listed")
    expect(text).toContain("From: Karthik")
    expect(text).toContain("Note: Need 10 pcs SMD")
  })
})

describe("buildDroneInquiryUrl", () => {
  it("builds a pre-filled drone inquiry link that promises no delivery time", () => {
    const url = buildDroneInquiryUrl({
      parts: ["F405 Flight Controller", "BLHeli_S 35A ESC"],
      note: "Urgent hackathon build",
    })
    const text = decodeWaText(url)
    expect(text).toContain("Drone / Quadcopter UAV")
    expect(text).toContain("Buzz Delivery in Chennai")
    expect(text).not.toContain("minutes")
    expect(text).toContain("F405 Flight Controller, BLHeli_S 35A ESC")
    expect(text).toContain("Urgent hackathon build")
  })
})

describe("buildRoverInquiryUrl", () => {
  it("builds a pre-filled rover inquiry link with motor and sensor focus", () => {
    const url = buildRoverInquiryUrl({
      parts: ["BTS7960 43A Driver", "4WD Chassis", "TFMini LiDAR"],
    })
    const text = decodeWaText(url)
    expect(text).toContain("Autonomous Rover / Robotics Hardware")
    expect(text).toContain("Buzz Delivery in Chennai")
    expect(text).not.toContain("minutes")
    expect(text).toContain("BTS7960 43A Driver, 4WD Chassis, TFMini LiDAR")
  })
})

describe("build3DPrintingInquiryUrl", () => {
  it("builds a pre-filled 3D printing inquiry with material and project specs", () => {
    const url = build3DPrintingInquiryUrl({
      material: "PETG Black",
      project: "Custom Drone Arm & Camera Bracket",
      note: "100% infill for structural durability",
    })
    const text = decodeWaText(url)
    expect(text).toContain("3D printing & rapid prototyping")
    expect(text).toContain("Preferred Material: PETG Black")
    expect(text).toContain("Custom Drone Arm & Camera Bracket")
    expect(text).toContain("100% infill for structural durability")
    expect(text).toContain("STL / STEP files ready for slicing")
  })
})
