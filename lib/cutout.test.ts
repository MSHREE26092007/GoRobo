import { describe, expect, it } from "vitest"
import { cutBackground } from "./cutout"

const W = [255, 255, 255, 255]
/** A picture of `size` pixels square, white with a part on it. */
function picture(size: number, colour: (x: number, y: number) => number[] | null) {
  const data = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set(colour(x, y) ?? W, (y * size + x) * 4)
  return data
}
const alpha = (data: Uint8ClampedArray, size: number, x: number, y: number) => data[(y * size + x) * 4 + 3]
const inside = (x: number, y: number, from: number, to: number) => x >= from && x < to && y >= from && y < to

describe("cutting a part out of its white background", () => {
  it("clears the white around the part and keeps white inside it", () => {
    const data = picture(20, (x, y) => (inside(x, y, 8, 12) ? null : inside(x, y, 5, 15) ? [20, 90, 60, 255] : null))
    expect(cutBackground(data, 20, 20)).toBe(true)
    expect(alpha(data, 20, 0, 0)).toBe(0)
    expect(alpha(data, 20, 6, 6)).toBe(255)
    expect(alpha(data, 20, 10, 10)).toBe(255)
  })
  it("makes the pale rim of the part half clear, so no white edge shows", () => {
    const data = picture(20, (x, y) => (inside(x, y, 5, 15) ? [20, 20, 20, 255] : inside(x, y, 4, 16) ? [215, 215, 215, 255] : null))
    cutBackground(data, 20, 20)
    expect(alpha(data, 20, 4, 10)).toBeGreaterThan(0)
    expect(alpha(data, 20, 4, 10)).toBeLessThan(255)
  })
  it("counts the shop's pale logo behind a part as background", () => {
    const data = picture(20, (x, y) => (inside(x, y, 8, 12) ? [30, 30, 30, 255] : inside(x, y, 3, 17) ? [240, 247, 236, 255] : null))
    expect(cutBackground(data, 20, 20)).toBe(true)
    expect(alpha(data, 20, 4, 4)).toBe(0)
    expect(alpha(data, 20, 10, 10)).toBe(255)
  })
  it.each([
    ["a photo with a coloured background", () => [90, 120, 140, 255]],
    ["a photo with only part of its edge white", (x: number) => (x < 10 ? [90, 120, 140, 255] : null)],
    ["an empty white picture", () => null],
  ])("leaves %s as it is", (_, colour) => {
    const data = picture(20, colour as (x: number, y: number) => number[] | null)
    const before = data.slice()
    expect(cutBackground(data, 20, 20)).toBe(false)
    expect(data).toEqual(before)
  })
})
