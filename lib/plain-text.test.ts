import { afterEach, describe, expect, it, vi } from "vitest"
import { loadStaticCatalog } from "@/lib/catalog-static"
import { plainText } from "@/lib/plain-text"
import { mapPostgresProductRow } from "@/lib/postgres-db"
import { products } from "@/lib/products"
import { mapDbProductToProduct } from "@/lib/products-db"
import { normalizeCatalogText } from "@/lib/project-simulator"

const STRAY = /&(#x?[0-9a-f]+|[a-z]+);/i
const row = { id: "GRB-4433", name: "Valve 1/4&#8243; NPT", category: "Motors", description: "A &#8211; B &Amp; C", price: 1 }

describe("product text", () => {
  it("shows the character, not its code", () => {
    expect(plainText("Valve 1/4&#8243; NPT")).toBe("Valve 1/4″ NPT")
    expect(plainText("Double-Sided &#8211; 2pcs")).toBe("Double-Sided – 2pcs")
    expect(plainText("WiFi &Amp; Bluetooth")).toBe("WiFi & Bluetooth")
    expect(plainText("10 &#xD7; 20")).toBe("10 × 20")
    expect(plainText("1/4&amp;#8243;")).toBe("1/4″")
  })

  it("leaves everything else alone, and never makes a tag", () => {
    for (const text of ["Arduino & Raspberry Pi", "R&D; kit", "&#60;b&#62;", "&lt;b&gt;", "&#99999999;", ""]) expect(plainText(text)).toBe(text)
  })

  it("is clean wherever products are read", async () => {
    for (const product of [mapPostgresProductRow(row), mapDbProductToProduct(row)]) {
      expect(product.name).toBe("Valve 1/4″ NPT")
      expect(product.description).toBe("A – B & C")
    }
    expect(products.filter((p) => STRAY.test(p.name + p.description))).toEqual([])
  })
})

describe("the build simulator", () => {
  it("reads a size the same way however the times sign is written", () => {
    for (const name of ["LCD 16×2", "LCD 16&#215;2", "LCD 16x2"]) expect(normalizeCatalogText(name)).toBe("lcd 16x2")
  })
})

describe("the saved copy of the catalogue", () => {
  afterEach(() => vi.unstubAllGlobals())
  it("is clean too", async () => {
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(url.includes("manifest") ? { rev: "test", files: { index: "./index.test.json" } } : [row]),
    )
    const items = await loadStaticCatalog()
    expect(items?.map((p) => [p.name, p.description])).toEqual([["Valve 1/4″ NPT", "A – B & C"]])
  })
})
