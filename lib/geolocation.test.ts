import { afterEach, describe, expect, it, vi } from "vitest"
import {
  classifyAccuracy,
  formatResolvedAddress,
  getMetersPerPixel,
  getRecommendedZoomForAccuracy,
  getSavedAreaPresetId,
  latLngToWorldPixel,
  saveAreaPresetId,
  worldPixelToLatLng,
} from "@/lib/geolocation"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("Geolocation accuracy & Web Mercator map helpers", () => {
  it("classifies GPS accuracy meters into high, medium, low, and preset tiers", () => {
    expect(classifyAccuracy(undefined).level).toBe("preset")
    expect(classifyAccuracy(0).level).toBe("preset")

    const high = classifyAccuracy(14.2)
    expect(high.level).toBe("high")
    expect(high.label).toContain("±14m")

    const medium = classifyAccuracy(68)
    expect(medium.level).toBe("medium")
    expect(medium.label).toContain("±68m")

    const low = classifyAccuracy(1500)
    expect(low.level).toBe("low")
    expect(low.label).toContain("1.5 km")
  })

  it("picks appropriate zoom level for accuracy radius", () => {
    expect(getRecommendedZoomForAccuracy(12)).toBe(17)
    expect(getRecommendedZoomForAccuracy(80)).toBe(16)
    expect(getRecommendedZoomForAccuracy(250)).toBe(15)
    expect(getRecommendedZoomForAccuracy(750)).toBe(14)
    expect(getRecommendedZoomForAccuracy(2400)).toBe(13)
    expect(getRecommendedZoomForAccuracy(6000)).toBe(12)
  })

  it("projects and unprojects coordinates accurately in Web Mercator", () => {
    const lat = 13.0067
    const lng = 80.2025
    const zoom = 16
    const pixel = latLngToWorldPixel(lat, lng, zoom)
    const inverted = worldPixelToLatLng(pixel.x, pixel.y, zoom)
    expect(Math.abs(inverted.latitude - lat)).toBeLessThan(1e-6)
    expect(Math.abs(inverted.longitude - lng)).toBeLessThan(1e-6)

    const mpp = getMetersPerPixel(lat, zoom)
    expect(mpp).toBeGreaterThan(2.0)
    expect(mpp).toBeLessThan(2.6)
  })

  it("formats resolved geocoded addresses with pincode or fallback lat/lng", () => {
    expect(
      formatResolvedAddress({
        addressLine: "Guindy Industrial Estate",
        city: "Chennai",
        state: "Tamil Nadu",
        pincode: "600032",
        displayName: "Guindy, Chennai",
        mapsUrl: "https://www.google.com/maps?q=13.0067,80.2025",
        coordinates: { latitude: 13.0067, longitude: 80.2025, accuracy: 18 },
      })
    ).toBe("Guindy Industrial Estate, Chennai - 600032")

    expect(
      formatResolvedAddress({
        addressLine: "",
        city: "",
        state: "",
        pincode: "",
        displayName: "",
        mapsUrl: "https://www.google.com/maps?q=13.0067,80.2025",
        coordinates: { latitude: 13.0067, longitude: 80.2025 },
      })
    ).toBe("Lat: 13.0067, Lon: 80.2025")
  })

  it("allows OpenStreetMap tiles in Content-Security-Policy img-src", async () => {
    const mod = await import("../next.config.mjs")
    const config = mod.default
    const headerRules = await config.headers()
    const rootRule = headerRules.find((r: { source: string }) => r.source.startsWith("/:path"))
    const cspHeader = rootRule?.headers?.find(
      (h: { key: string; value: string }) => h.key === "Content-Security-Policy"
    )
    expect(cspHeader?.value).toContain("https://tile.openstreetmap.org")
    expect(cspHeader?.value).toContain("https://*.tile.openstreetmap.org")
  })

  it("persists only allowlisted preset zone IDs and scrubs legacy clear-text location keys", () => {
    const store = new Map<string, string>([
      ["gorobo-user-location-v1", '{"latitude":13.08,"longitude":80.27}'],
      ["gorobo-user-address-v1", '{"pincode":"600001"}'],
    ])
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
      removeItem: (k: string) => {
        store.delete(k)
      },
    }
    vi.stubGlobal("window", {})
    vi.stubGlobal("localStorage", mockStorage)

    saveAreaPresetId("invalid-arbitrary-pii")
    expect(store.has("gorobo-delivery-zone-v1")).toBe(false)

    saveAreaPresetId("guindy")
    expect(getSavedAreaPresetId()).toBe("guindy")
    expect(store.get("gorobo-delivery-zone-v1")).toBe("guindy")
    expect(store.has("gorobo-user-location-v1")).toBe(false)
    expect(store.has("gorobo-user-address-v1")).toBe(false)
  })
})
