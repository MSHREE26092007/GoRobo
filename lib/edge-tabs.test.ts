import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { usesEdgeTabs } from "./edge-tabs"

describe("assistant buttons", () => {
  it("become edge tabs where totals are shown", () => {
    expect(usesEdgeTabs("/track")).toBe(true)
    expect(usesEdgeTabs("/track/GRB-1")).toBe(true)
    expect(usesEdgeTabs("/cart")).toBe(true)
  })

  it("stay full size everywhere else", () => {
    for (const path of ["/", "/projects", "/tracking-help", "/cartoon", null]) expect(usesEdgeTabs(path)).toBe(false)
  })
})

describe("palette gradients", () => {
  // Tailwind registers these two as plain colours: a colour followed by a position is invalid and turns see-through.
  it("give a colour only, never a colour and a position", () => {
    const css = readFileSync("app/globals.css", "utf8")
    const values = [...css.matchAll(/--tw-gradient-(?:from|to):([^;]+);/g)].map((match) => match[1])
    expect(values.length).toBeGreaterThan(0)
    for (const value of values) expect(value).not.toContain("position")
  })

  it("recolour solid shades only, so faint tints stay faint", () => {
    const css = readFileSync("app/globals.css", "utf8")
    expect(css).not.toMatch(/\[class\*="(?:from|to)-/)
  })
})

describe("pulsing effects", () => {
  it("hold still for visitors who prefer reduced motion", () => {
    const css = readFileSync("app/globals.css", "utf8")
    const reduced = css.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/)?.[1] ?? ""
    for (const effect of [".animate-ping", ".animate-pulse", ".animate-bounce"]) expect(reduced).toContain(effect)
    expect(reduced).toContain("animation: none")
  })
})
