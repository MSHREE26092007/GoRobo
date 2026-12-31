import { describe, expect, it } from "vitest"
import { featuredOrder } from "./featured-order"

const part = (id: string, category: string, image: string, inStock = true) => ({ id, category, image, inStock })
const drawing = "/images/parts/esc.svg"
const own = "/images/products/a.webp"
const free = "/images/components/b.webp"
const ids = (list: { id: string }[]) => list.map((p) => p.id).join(" ")

describe("the shop's normal order", () => {
  it("shows parts with a photo before parts with only a drawing", () => {
    expect(ids(featuredOrder([part("d1", "ESC", drawing), part("d2", "ESC", drawing), part("p", "ESC", own)]))).toBe("p d1 d2")
  })
  it("takes one part from each category in turn, so the first page is not all one kind", () => {
    const list = [part("a1", "A", own), part("a2", "A", own), part("a3", "A", own), part("b1", "B", own), part("c1", "C", own), part("b2", "B", own)]
    expect(ids(featuredOrder(list))).toBe("a1 b1 c1 a2 b2 a3")
  })
  it("puts the shop's own photos before example photos", () => {
    expect(ids(featuredOrder([part("f", "A", free), part("o", "B", own), part("u", "B", "/product-photos/1.webp")]))).toBe("o u f")
  })
  it("does not lead with a part that is out of stock", () => {
    expect(ids(featuredOrder([part("d", "A", drawing), part("out", "A", own, false), part("p", "A", free)]))).toBe("p d out")
  })
  it("keeps every part once and does not change the list it is given", () => {
    const list = [part("d1", "A", drawing), part("p1", "B", free), part("d2", "C", drawing), part("p2", "B", own)]
    const before = ids(list)
    expect(featuredOrder(list).map((p) => p.id).sort()).toEqual(["d1", "d2", "p1", "p2"])
    expect(ids(list)).toBe(before)
  })
})
