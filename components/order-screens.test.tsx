import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { HyperlocalRadarView } from "@/components/HyperlocalRadarView"
import { CustomerOrderTrackingView } from "@/components/location/CustomerOrderTrackingView"
import { OrderCard } from "@/components/OrderCard"

vi.mock("@/components/auth-context", () => ({ useAuth: () => ({ isAuthenticated: true, openAuthModal: () => {} }) }))

const order = {
  id: "ord-1",
  tracking_number: "GRB-1",
  customer_name: "Sample Customer",
  delivery_mode: "normal" as const,
  subtotal: 707,
  status: "pending",
  created_at: "2026-12-30T08:00:00Z",
  items: [{ name: "Sensor", quantity: 1, price: 707 }],
}

describe("the total on an order", () => {
  it("says on the receipt that delivery is extra", () => {
    const receipt = renderToStaticMarkup(<CustomerOrderTrackingView order={order} celebrate={false} />)
    expect(receipt).toContain("₹707")
    expect(receipt).toContain("Total without delivery")
    expect(receipt).toContain("We confirm the delivery charge separately")
    expect(receipt).not.toContain("Order Total Price")
  })

  it("says on the dashboard that delivery is extra", () => {
    const card = renderToStaticMarkup(<OrderCard order={order as never} />)
    expect(card).toContain("Total without delivery")
    expect(card).not.toContain("Order Total")
  })
})

describe("the packing stage", () => {
  const stages = (status: string) => {
    const page = renderToStaticMarkup(<HyperlocalRadarView orderId="ord-1" status={status} />)
    return page.slice(page.indexOf("STAGE 1") - 400).split(/STAGE \d/)
  }
  const DONE = "lucide-circle-check"

  it("is under way, not ticked off, while the parts are being packed", () => {
    const [, packing, handover] = stages("processing")
    expect(packing).toContain("In progress")
    expect(packing).not.toContain(DONE)
    expect(handover).toContain("Not yet")
    expect(handover).not.toContain(DONE)
  })

  it("is ticked off once the courier has the parts", () => {
    const [, packing, handover] = stages("shipped")
    expect(packing).toContain("Packed")
    expect(packing).toContain(DONE)
    expect(handover).toContain(DONE)
  })
})
