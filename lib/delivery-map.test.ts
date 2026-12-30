import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { AREAS, CONFIRMED_HUBS, flight, frame, hubsToShow, MAP, project, SHARP, sidestep, sharpness, TILE, tileUrl, tilesInView, toMap, type Camera } from "./delivery-map"
import { CHENNAI_HUBS } from "./geolocation"

const folder = join(process.cwd(), "public/images/map")
const view = { width: 1200, height: 700 }

describe("which hubs are shown", () => {
  it("shows shoppers only the hubs the shop has confirmed", () => {
    expect(hubsToShow(false, []).map((h) => h.id)).toEqual([])
    expect(hubsToShow(false, ["porur", "guindy"]).map((h) => h.id)).toEqual(["guindy", "porur"])
  })

  it("shows every listed hub in a preview, marked until it is confirmed", () => {
    const hubs = hubsToShow(true, ["guindy"])
    expect(hubs.map((h) => h.id)).toEqual(CHENNAI_HUBS.map((h) => h.id))
    expect(hubs.filter((h) => h.confirmed).map((h) => h.id)).toEqual(["guindy"])
  })

  it("only confirms hubs that exist", () => {
    const ids = CHENNAI_HUBS.map((h) => h.id)
    expect(CONFIRMED_HUBS.filter((id) => !ids.includes(id))).toEqual([])
  })

  it("gives every hub a short name, its postcode and a place on the map", () => {
    for (const hub of hubsToShow(true)) {
      expect(hub.name).not.toBe("")
      expect(hub.pincode).toMatch(/^600\d{3}$/)
      expect(hub.x).toBeGreaterThan(MAP.detail.x)
      expect(hub.x).toBeLessThan(MAP.detail.x + MAP.detail.columns * TILE)
      expect(hub.y).toBeGreaterThan(MAP.detail.y)
      expect(hub.y).toBeLessThan(MAP.detail.y + MAP.detail.rows * TILE)
    }
  })
})

describe("placing a point", () => {
  it("puts the north-west corner at the origin and the east edge at the full width", () => {
    expect(toMap(MAP.north, MAP.west)).toEqual({ x: 0, y: 0 })
    expect(toMap(MAP.north, MAP.east).x).toBeCloseTo(MAP.width)
    expect(toMap(MAP.south, MAP.west).y).toBeCloseTo(MAP.height, -1)
  })

  it("keeps real distances: Guindy to Velachery is about 3.3 km", () => {
    const [a, b] = [toMap(13.0067, 80.2025), toMap(12.9815, 80.218)]
    expect(Math.hypot(a.x - b.x, a.y - b.y) * MAP.metresPerUnit).toBeGreaterThan(3200)
    expect(Math.hypot(a.x - b.x, a.y - b.y) * MAP.metresPerUnit).toBeLessThan(3400)
  })
})

describe("the tilted view", () => {
  const camera: Camera = { x: 50_000, y: 40_000, units: 10 }

  it("puts the point the camera looks at in the middle", () => {
    expect(project(camera, camera, view)).toEqual({ x: 0, y: 0, scale: 1 })
  })

  it("shows what is further north higher up and smaller", () => {
    const north = project({ x: 50_000, y: 38_000 }, camera, view)
    const south = project({ x: 50_000, y: 42_000 }, camera, view)
    expect(north.y).toBeLessThan(0)
    expect(south.y).toBeGreaterThan(0)
    expect(north.scale).toBeLessThan(1)
    expect(south.scale).toBeGreaterThan(1)
  })
})

describe("framing", () => {
  it.each([["a computer", view], ["a phone", { width: 390, height: 411 }]])("fits every hub on %s", (_, v) => {
    const hubs = hubsToShow(true)
    const camera = frame(hubs, v)
    for (const hub of hubs) {
      const p = project(hub, camera, v)
      expect(Math.abs(p.x)).toBeLessThan(v.width / 2 - 40)
      expect(p.y).toBeLessThan(v.height / 2)
      // The name stands above the hub, and the site's fixed header can lie over the top of the map.
      expect(p.y).toBeGreaterThan(56 + 45 - v.height / 2)
    }
  })

  it.each([216, 173, 60])("finds a picture on a phone held sideways, with a map only %i pixels high", (height) => {
    const v = { width: 800, height }
    const hubs = hubsToShow(true)
    const camera = frame(hubs, v)
    for (const hub of hubs) expect(Math.abs(project(hub, camera, v).y)).toBeLessThan(height / 2)
  })

  it("shows a neighbourhood, not a single building, when there is one hub", () => {
    const [hub] = hubsToShow(true)
    const camera = frame([hub], view)
    expect([camera.x, camera.y]).toEqual([hub.x, hub.y])
    expect(camera.units * view.height * MAP.metresPerUnit).toBeGreaterThan(2500)
  })
})

describe("flying from hub to hub", () => {
  const a: Camera = { x: 43_000, y: 58_000, units: 8 }
  const b: Camera = { x: 59_000, y: 40_000, units: 8 }

  it("starts and ends exactly where it should", () => {
    const fly = flight(a, b, view)
    for (const [t, want] of [[0, a], [1, b]] as const) {
      const at = fly(t)
      expect(at.x).toBeCloseTo(want.x)
      expect(at.y).toBeCloseTo(want.y)
      expect(at.units).toBeCloseTo(want.units)
    }
  })

  it("rises on the way, so the visitor sees where it is going", () => {
    expect(flight(a, b, view)(0.5).units).toBeGreaterThan(a.units * 1.5)
  })

  it("zooms straight in on a place it is already above", () => {
    const at = flight({ ...a, units: 32 }, a, view)(0.5)
    expect(at.x).toBeCloseTo(a.x)
    expect(at.units).toBeCloseTo(16)
  })
})

describe("names that would cover another hub", () => {
  const size = { half: 38, bottom: 16, top: 40 }

  it("step aside, away from that hub", () => {
    // Velachery and Guindy on a phone: the name reaches 38 pixels to each side and hides a ring 31 pixels to the left.
    expect(sidestep({ x: 70, y: 40 }, [{ x: 39, y: 5 }], size)).toBeGreaterThan(38 + 9 - 31)
    expect(sidestep({ x: 39, y: 40 }, [{ x: 70, y: 5 }], size)).toBeLessThan(-(38 + 9 - 31))
  })

  it("stay above their own hub when nothing is in the way", () => {
    expect(sidestep({ x: 70, y: 40 }, [], size)).toBe(0)
    expect(sidestep({ x: 70, y: 40 }, [{ x: 39, y: 60 }, { x: -20, y: 5 }], size)).toBe(0)
  })
})

describe("the map pictures", () => {
  it("shows close-ups only as far out as they are loaded, so that their edge is never seen", () => {
    expect(sharpness(8)).toBe(1)
    expect(sharpness(SHARP)).toBe(1)
    expect(sharpness(SHARP * 1.5)).toBe(0)
  })

  it("asks only for close-ups that exist", () => {
    for (const hub of hubsToShow(true)) {
      const tiles = tilesInView({ x: hub.x, y: hub.y, units: SHARP }, view)
      expect(tiles.length).toBeGreaterThan(0)
      for (const t of tiles) expect(existsSync(join(process.cwd(), "public", tileUrl(t)))).toBe(true)
    }
    expect(tilesInView({ x: 5000, y: 5000, units: SHARP }, view)).toEqual([])
  })

  it("asks for few of them on a phone", () => {
    const { x, y } = hubsToShow(true)[0]
    expect(tilesInView({ x, y, units: SHARP }, { width: 390, height: 411 }).length).toBeLessThanOrEqual(6)
  })

  it("keeps the pictures small", () => {
    expect(statSync(join(folder, "chennai.webp")).size).toBeLessThan(220_000)
    const tiles = readdirSync(folder).filter((f) => f.startsWith("tile-"))
    expect(tiles).toHaveLength(MAP.detail.columns * MAP.detail.rows)
    for (const f of tiles) expect(statSync(join(folder, f)).size).toBeLessThan(70_000)
  })

  it("names real areas inside the map", () => {
    expect(AREAS.length).toBeGreaterThan(20)
    for (const a of AREAS) {
      expect(a.x).toBeGreaterThan(0)
      expect(a.x).toBeLessThan(MAP.width)
    }
  })
})

it("has no rider, order or delivery time in it, because no order has a GPS position", () => {
  const code = ["components/3d/DeliveryMap.tsx", "components/3d/HubMap.tsx"].map((f) => readFileSync(join(process.cwd(), f), "utf8")).join("\n")
  const words = code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
  expect(words).not.toMatch(/\b\d+\s*(min|minutes|mins)\b/i)
  expect(words).not.toMatch(/etaMins|etaFormatted|baseMinutes|scooter|🛵/)
})
