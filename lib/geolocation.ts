/**
 * Go RoBo — High-Precision Geolocation & Chennai Hyperlocal Hub Resolver
 */

export interface GeoCoordinates {
  latitude: number
  longitude: number
  accuracy?: number
}

export interface ChennaiDispatchHub {
  id: string
  name: string
  pincode: string
  latitude: number
  longitude: number
  angle: number // Angle on 360-deg radar
  radius: number // Relative radial distance on radar [0, 1]
  baseMinutes?: number
}

export const CHENNAI_HUBS: ChennaiDispatchHub[] = [
  { id: "guindy", name: "Guindy Central Hub", pincode: "600032", latitude: 13.0067, longitude: 80.2025, angle: 35, radius: 0.35, baseMinutes: 12 },
  { id: "annanagar", name: "Anna Nagar West", pincode: "600040", latitude: 13.085, longitude: 80.2101, angle: 120, radius: 0.55, baseMinutes: 16 },
  { id: "omr", name: "OMR Tech Corridor", pincode: "600097", latitude: 12.9249, longitude: 80.2285, angle: 210, radius: 0.7, baseMinutes: 24 },
  { id: "tnagar", name: "T. Nagar Hub", pincode: "600017", latitude: 13.0418, longitude: 80.2341, angle: 280, radius: 0.3, baseMinutes: 14 },
  { id: "velachery", name: "Velachery / IIT-M Park", pincode: "600042", latitude: 12.9815, longitude: 80.218, angle: 175, radius: 0.45, baseMinutes: 15 },
  { id: "porur", name: "Porur & DLF Cybercity", pincode: "600116", latitude: 13.0382, longitude: 80.1565, angle: 300, radius: 0.65, baseMinutes: 22 },
  { id: "tambaram", name: "Tambaram South Hub", pincode: "600045", latitude: 12.9249, longitude: 80.1275, angle: 320, radius: 0.85, baseMinutes: 30 },
]

export interface PopularAreaPreset {
  id: string
  name: string
  area: string
  pincode: string
  landmark: string
  coords: GeoCoordinates
  tags: string[]
}

export const POPULAR_CHENNAI_AREAS: PopularAreaPreset[] = [
  {
    id: "annanagar",
    name: "Anna Nagar West",
    area: "Anna Nagar West, Chennai",
    pincode: "600040",
    landmark: "Near Roundtana & Metro Station",
    coords: { latitude: 13.085, longitude: 80.2101 },
    tags: ["Robotics Labs", "Maker Garages"],
  },
  {
    id: "guindy",
    name: "Guindy Tech Hub",
    area: "Guindy Industrial Estate, Chennai",
    pincode: "600032",
    landmark: "Near Olympia Tech Park & Kathipara",
    coords: { latitude: 13.0067, longitude: 80.2025 },
    tags: ["Dark Store #01", "Fastest Dispatch"],
  },
  {
    id: "tnagar",
    name: "T. Nagar Electronics Corridor",
    area: "T. Nagar, Chennai",
    pincode: "600017",
    landmark: "Near Panagal Park & Usman Road",
    coords: { latitude: 13.0418, longitude: 80.2341 },
    tags: ["Central Chennai", "14 Mins"],
  },
  {
    id: "velachery",
    name: "IIT Madras Research Park & Velachery",
    area: "Velachery Main Rd, Chennai",
    pincode: "600042",
    landmark: "Opposite Phoenix Marketcity & IIT-M",
    coords: { latitude: 12.9815, longitude: 80.218 },
    tags: ["Student Hackers", "DeepTech Startups"],
  },
  {
    id: "omr",
    name: "OMR Tech Corridor (Sholinganallur)",
    area: "Old Mahabalipuram Rd, Chennai",
    pincode: "600097",
    landmark: "Near ELCOT SEZ & Sholinganallur Jxn",
    coords: { latitude: 12.9249, longitude: 80.2285 },
    tags: ["IT Corridor", "Autonomous Vehicles"],
  },
  {
    id: "porur",
    name: "Porur & DLF Cybercity",
    area: "Mount Poonamallee Rd, Porur, Chennai",
    pincode: "600116",
    landmark: "Near Ramachandra Medical & DLF IT Park",
    coords: { latitude: 13.0382, longitude: 80.1565 },
    tags: ["IoT Hardware", "EV Drone Testing"],
  },
  {
    id: "tambaram",
    name: "Tambaram & MEPZ South Hub",
    area: "Tambaram Sanatorium, Chennai",
    pincode: "600045",
    landmark: "Near MEPZ Special Economic Zone",
    coords: { latitude: 12.9249, longitude: 80.1275 },
    tags: ["Aero & Drone Testing", "Engineering Colleges"],
  },
]

export interface HubDistanceMatch {
  nearestHub: ChennaiDispatchHub
  distanceKm: number
  isChennaiMetro: boolean
  etaMins: number
  dispatchTier: "Blinkit-Speed Hyperlocal" | "Standard 1-Day Pan-India Air"
}

export interface GeocodedAddress {
  addressLine: string
  city: string
  state: string
  pincode: string
  displayName: string
  mapsUrl: string
  coordinates: GeoCoordinates
}

export interface AccuracyClassification {
  level: "high" | "medium" | "low" | "preset"
  label: string
  summary: string
}

const MAX_MERCATOR_LAT = 85.05112878
const TILE_SIZE = 256

/**
 * Classifies browser GPS accuracy (meters) into a clear customer-facing tier.
 */
export function classifyAccuracy(accuracyMeters?: number): AccuracyClassification {
  if (typeof accuracyMeters !== "number" || !Number.isFinite(accuracyMeters) || accuracyMeters <= 0) {
    return {
      level: "preset",
      label: "Pinned Area",
      summary: "Using selected zone center — tap Live GPS for live meter accuracy",
    }
  }
  if (accuracyMeters <= 25) {
    return {
      level: "high",
      label: `High Accuracy (±${Math.round(accuracyMeters)}m)`,
      summary: "Exact building & doorstep GPS lock",
    }
  }
  if (accuracyMeters <= 100) {
    return {
      level: "medium",
      label: `Street Accuracy (±${Math.round(accuracyMeters)}m)`,
      summary: "Street-level fix — verify or refine pin on the map",
    }
  }
  const formatted =
    accuracyMeters >= 1000
      ? `${(accuracyMeters / 1000).toFixed(1)} km`
      : `${Math.round(accuracyMeters)}m`
  return {
    level: "low",
    label: `Approximate (±${formatted})`,
    summary: "Coarse Wi-Fi/cell fix — drag the map & tap Set Pin Here for your exact building",
  }
}

/**
 * Chooses a Web Mercator zoom level so the accuracy radius circle fits comfortably in view.
 */
export function getRecommendedZoomForAccuracy(accuracyMeters?: number): number {
  if (typeof accuracyMeters !== "number" || !Number.isFinite(accuracyMeters) || accuracyMeters <= 0) {
    return 15
  }
  if (accuracyMeters <= 35) return 17
  if (accuracyMeters <= 120) return 16
  if (accuracyMeters <= 350) return 15
  if (accuracyMeters <= 1000) return 14
  if (accuracyMeters <= 3000) return 13
  return 12
}

/**
 * Computes Web Mercator ground resolution (meters per CSS pixel) at a given latitude & zoom.
 */
export function getMetersPerPixel(latitude: number, zoom: number): number {
  const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latitude))
  return (156543.03392 * Math.cos((clampedLat * Math.PI) / 180)) / Math.pow(2, zoom)
}

/**
 * Projects WGS84 coordinates to Web Mercator world pixel coordinates at a given zoom level.
 */
export function latLngToWorldPixel(
  latitude: number,
  longitude: number,
  zoom: number
): { x: number; y: number } {
  const clampedLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latitude))
  const scale = TILE_SIZE * Math.pow(2, zoom)
  const sinLat = Math.sin((clampedLat * Math.PI) / 180)
  const x = ((longitude + 180) / 360) * scale
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale
  return { x, y }
}

/**
 * Unprojects Web Mercator world pixel coordinates back to WGS84 latitude/longitude.
 */
export function worldPixelToLatLng(
  x: number,
  y: number,
  zoom: number
): { latitude: number; longitude: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom)
  const longitude = (x / scale) * 360 - 180
  const n = Math.PI - (2 * Math.PI * y) / scale
  const latitude = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))
  return {
    latitude: Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latitude)),
    longitude: ((longitude + 540) % 360) - 180,
  }
}

const LEGACY_LOCATION_KEY = "gorobo-user-location-v1"
const LEGACY_ADDRESS_KEY = "gorobo-user-address-v1"
const DELIVERY_ZONE_STORAGE_KEY = "gorobo-delivery-zone-v1"

// Ephemeral in-memory session coordinates & reverse-geocoded address (never persisted to clear-text localStorage)
let sessionLocation: GeoCoordinates | null = null
let sessionAddress: GeocodedAddress | null = null

export function saveLocationInMemory(coords: GeoCoordinates): void {
  sessionLocation = coords
  if (typeof window === "undefined") return
  try {
    localStorage.removeItem(LEGACY_LOCATION_KEY)
  } catch {
    // ignore
  }
}

export function saveAreaPresetId(presetId: string): void {
  if (typeof window === "undefined") return
  const matched = POPULAR_CHENNAI_AREAS.find((p) => p.id === presetId)
  if (!matched) return
  try {
    localStorage.setItem(DELIVERY_ZONE_STORAGE_KEY, matched.id)
    localStorage.removeItem(LEGACY_LOCATION_KEY)
    localStorage.removeItem(LEGACY_ADDRESS_KEY)
  } catch {
    // ignore
  }
}

export function getSavedAreaPresetId(): string | null {
  if (typeof window === "undefined") return null
  try {
    localStorage.removeItem(LEGACY_LOCATION_KEY)
    localStorage.removeItem(LEGACY_ADDRESS_KEY)
    const saved = localStorage.getItem(DELIVERY_ZONE_STORAGE_KEY)
    if (saved && POPULAR_CHENNAI_AREAS.some((p) => p.id === saved)) {
      return saved
    }
  } catch {
    // ignore
  }
  return null
}

/**
 * Calculates dynamic minutes based on physical distance from dark store
 * Inspired by Blinkit & Zepto algorithms:
 * - Picking & ESD sealed anti-static packing: 3-5 mins
 * - Hyperlocal two-wheeler transit in Chennai: 2.3 - 2.8 mins / km
 */
export function calculateDynamicMinutes(distanceKm: number): number {
  if (distanceKm <= 0.6) return 9
  if (distanceKm <= 1.8) return 12
  if (distanceKm <= 3.5) return 15
  if (distanceKm <= 5.5) return 19
  if (distanceKm <= 8.5) return 24
  if (distanceKm <= 12.0) return 29
  if (distanceKm <= 16.0) return 34
  if (distanceKm <= 24.0) return 44
  if (distanceKm <= 40.0) return 55
  return 1440 // Over 40km: Outside Chennai Express Zone -> 1-Day Pan-India
}

/**
 * Formats arrival time string, e.g. "10:35 AM"
 */
export function formatDynamicArrivalTime(minutes: number): string {
  if (minutes >= 1440) return "Tomorrow, by 12:00 PM"
  const now = new Date()
  now.setMinutes(now.getMinutes() + minutes)
  return now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

/**
 * Calculates Great-Circle distance in kilometers between two lat/lng coordinates (Haversine formula).
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371 // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c * 10) / 10
}

/**
 * Finds the nearest Go RoBo dispatch hub and delivery tier based on user coordinates.
 */
export function resolveNearestHub(coords: GeoCoordinates): HubDistanceMatch {
  let minDistance = Infinity
  let closest = CHENNAI_HUBS[0]

  for (const hub of CHENNAI_HUBS) {
    const d = calculateDistanceKm(
      coords.latitude,
      coords.longitude,
      hub.latitude,
      hub.longitude
    )
    if (d < minDistance) {
      minDistance = d
      closest = hub
    }
  }

  // Chennai Metro delivery threshold: ~40km from any hub
  const isChennaiMetro = minDistance <= 40
  const etaMins = calculateDynamicMinutes(minDistance)

  return {
    nearestHub: closest,
    distanceKm: minDistance,
    isChennaiMetro,
    etaMins,
    dispatchTier: isChennaiMetro
      ? "Blinkit-Speed Hyperlocal"
      : "Standard 1-Day Pan-India Air",
  }
}

/**
 * Requests the user's current GPS location via browser Geolocation API.
 */
export function requestBrowserLocation(): Promise<GeoCoordinates> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !navigator?.geolocation) {
      reject(new Error("Geolocation is not supported by your browser."))
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: GeoCoordinates = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        }
        saveLocationInMemory(coords)
        resolve(coords)
      },
      (error) => {
        let msg = "Unable to retrieve your location."
        if (error.code === error.PERMISSION_DENIED) {
          msg = "Location permission denied. Please allow location access in your browser settings."
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          msg = "Location information is currently unavailable."
        } else if (error.code === error.TIMEOUT) {
          msg = "Location request timed out. Please try again."
        }
        reject(new Error(msg))
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 60000,
      }
    )
  })
}

/**
 * Retrieves cached session coordinates from memory if available.
 */
export function getSavedLocation(): GeoCoordinates | null {
  if (typeof window === "undefined") return null
  try {
    localStorage.removeItem(LEGACY_LOCATION_KEY)
  } catch {
    // ignore
  }
  return sessionLocation
}

/**
 * Reverse geocodes coordinates into an address line, city, state, and pincode.
 */
export async function reverseGeocodeCoords(
  coords: GeoCoordinates
): Promise<GeocodedAddress> {
  const mapsUrl = `https://www.google.com/maps?q=${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}`

  try {
    const res = await fetch(
      `/api/geocode/reverse?lat=${encodeURIComponent(String(coords.latitude))}&lng=${encodeURIComponent(String(coords.longitude))}`,
      {
        headers: {
          "Accept-Language": "en-US,en;q=0.9",
        },
      }
    )

    if (res.ok) {
      const data = await res.json()
      const addr = data.address || {}

      const road = addr.road || addr.suburb || addr.neighbourhood || ""
      const area = addr.residential || addr.suburb || addr.city_district || ""
      const city = addr.city || addr.town || addr.state_district || "Chennai"
      const state = addr.state || "Tamil Nadu"
      const pincode = addr.postcode || (city.toLowerCase().includes("chennai") ? "600032" : "")

      const parts = [road, area].filter(Boolean)
      const addressLine = parts.length > 0 ? parts.join(", ") : data.display_name?.split(",").slice(0, 2).join(",") || `Location (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`

      return {
        addressLine,
        city,
        state,
        pincode,
        displayName: data.display_name || addressLine,
        mapsUrl,
        coordinates: coords,
      }
    }
  } catch {
    // Fallback if network blocked or reverse geocode fails
  }

  // Fallback using closest hub heuristic
  const match = resolveNearestHub(coords)
  return {
    addressLine: `Near ${match.nearestHub.name}`,
    city: match.isChennaiMetro ? "Chennai" : "India",
    state: "Tamil Nadu",
    pincode: match.nearestHub.pincode,
    displayName: `${match.nearestHub.name}, Chennai`,
    mapsUrl,
    coordinates: coords,
  }
}

/**
 * Formats a reverse-geocoded address into a single human-readable doorstep string.
 */
export function formatResolvedAddress(geo: GeocodedAddress): string {
  if (geo.addressLine && geo.pincode) {
    return `${geo.addressLine}, ${geo.city} - ${geo.pincode}`
  }
  return (
    geo.displayName ||
    `Lat: ${geo.coordinates.latitude.toFixed(4)}, Lon: ${geo.coordinates.longitude.toFixed(4)}`
  )
}

/**
 * Stores resolved geocoded address in session memory only (scrubbing legacy clear-text localStorage keys).
 */
export function saveAddress(address: GeocodedAddress): void {
  sessionAddress = address
  sessionLocation = address.coordinates
  if (typeof window === "undefined") return
  try {
    localStorage.removeItem(LEGACY_ADDRESS_KEY)
    localStorage.removeItem(LEGACY_LOCATION_KEY)
  } catch {
    // ignore
  }
}

/**
 * Retrieves cached geocoded address from session memory.
 */
export function getSavedAddress(): GeocodedAddress | null {
  if (typeof window === "undefined") return null
  try {
    localStorage.removeItem(LEGACY_ADDRESS_KEY)
  } catch {
    // ignore
  }
  return sessionAddress
}


