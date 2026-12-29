import { CHENNAI_HUBS } from "./geolocation"

/**
 * The hubs the shop has confirmed as its own, by id from CHENNAI_HUBS, for example ["guindy", "tnagar"].
 * Shoppers see only these. While the list is empty the map is left out of the live site,
 * and previews show every listed hub with a note. See docs/delivery-map.md.
 */
export const CONFIRMED_HUBS: readonly string[] = []

const NAMES: Record<string, string> = {
  guindy: "Guindy",
  annanagar: "Anna Nagar",
  omr: "OMR",
  tnagar: "T. Nagar",
  velachery: "Velachery",
  porur: "Porur",
  tambaram: "Tambaram",
}

type Point = { x: number; y: number }
export type MapHub = Point & { id: string; name: string; pincode: string; confirmed: boolean }

export function hubsToShow(unconfirmedAllowed: boolean, confirmed: readonly string[] = CONFIRMED_HUBS): MapHub[] {
  return CHENNAI_HUBS.map((h) => ({ id: h.id, name: NAMES[h.id] ?? h.name, pincode: h.pincode, confirmed: confirmed.includes(h.id), ...toMap(h.latitude, h.longitude) }))
    .filter((h) => h.confirmed || unconfirmedAllowed)
}

/** The bounds of the pictures in public/images/map, which scripts/map draws. Positions on them are in map units. */
export const MAP = {
  west: 79.84,
  south: 12.72,
  east: 80.5,
  north: 13.3,
  width: 100_000,
  height: 90_194,
  /** At Chennai's latitude. */
  metresPerUnit: 0.7155,
  overview: "/images/map/chennai.webp",
  /** The part that also has close-ups. */
  detail: { x: 35_000, y: 25_000, columns: 7, rows: 9 },
}
/** Width and height of one close-up in map units, and the spare pixels round its 640. */
export const TILE = 5000
export const TILE_BLEED = 2 / 640

const mercator = (latitude: number) => Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360))
const UNITS = MAP.width / (((MAP.east - MAP.west) * Math.PI) / 180)

export function toMap(latitude: number, longitude: number): Point {
  return { x: (((longitude - MAP.west) * Math.PI) / 180) * UNITS, y: (mercator(MAP.north) - mercator(latitude)) * UNITS }
}

/** Where the camera looks, and how many map units fit in one pixel there. */
export type Camera = Point & { units: number }
export type View = { width: number; height: number }

/** How far the map leans back, in radians. */
export const TILT = 0.74
/** Distance from the eye to the map for a view of this height, in pixels: the CSS `perspective`. */
export const eye = (view: View) => view.height * 2

/** Pixels from the middle of the view, the same as the browser's own 3D transform gives. */
export function project(p: Point, camera: Camera, view: View): Point & { scale: number } {
  const x = (p.x - camera.x) / camera.units
  const y = (p.y - camera.y) / camera.units
  const scale = eye(view) / (eye(view) - y * Math.sin(TILT))
  return { x: x * scale, y: y * Math.cos(TILT) * scale, scale }
}

/** Close enough to see the streets of a neighbourhood. The hubs' positions are areas, so never closer. */
const CLOSE = 8

/** Room above the highest hub, in pixels: for its name, and for the site's fixed header. */
const HEADROOM = 112

/** The closest camera that has all of these hubs in view, with room for their names. */
export function frame(hubs: readonly Point[], view: View): Camera {
  const [xs, ys] = [hubs.map((h) => h.x), hubs.map((h) => h.y)]
  const camera = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, units: CLOSE }
  // A low map, on a phone held sideways, has less room to give. This must stay below half the height, or nothing ever fits.
  const headroom = Math.min(HEADROOM, view.height * 0.3)
  const fits = () => hubs.every((h) => {
    const p = project(h, camera, view)
    return Math.abs(p.x) < view.width * 0.37 && p.y > headroom - view.height / 2 && p.y < view.height * 0.36
  })
  while (camera.units < MAP.width && !fits()) camera.units *= 1.03
  return camera
}

/**
 * The path from one camera to another that feels steady: up, along and down again.
 * Van Wijk and Nuij, "Smooth and efficient zooming and panning", 2003.
 */
export function flight(from: Camera, to: Camera, view: View): (t: number) => Camera {
  const [w0, w1] = [from.units * view.width, to.units * view.width]
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const distance = Math.hypot(dx, dy)
  if (distance < 1) return (t) => ({ x: from.x + dx * t, y: from.y + dy * t, units: from.units * (to.units / from.units) ** t })
  const curve = 1.3
  const c2 = curve * curve
  /** Where on the curve an end lies, from its own width, the other end's, and which way it faces. */
  const end = (w: number, other: number, way: 1 | -1) => {
    const b = (way * (other * other - w * w) + way * c2 * c2 * distance * distance) / (2 * w * c2 * distance)
    return Math.log(Math.sqrt(b * b + 1) - b)
  }
  const [r0, r1] = [end(w0, w1, 1), end(w1, w0, -1)]
  return (t) => {
    const r = r0 + (r1 - r0) * t
    const along = (w0 / (c2 * distance)) * (Math.cosh(r0) * Math.tanh(r) - Math.sinh(r0))
    return { x: from.x + dx * along, y: from.y + dy * along, units: (w0 * Math.cosh(r0)) / Math.cosh(r) / view.width }
  }
}

/**
 * How far the name over a hub moves sideways, in pixels, so that it does not cover the ring of another hub.
 * `half` is half the name's width; it stands between `bottom` and `top` pixels above its own hub.
 */
export function sidestep(own: Point, others: readonly Point[], { half, bottom, top }: { half: number; bottom: number; top: number }) {
  const ring = 13
  for (const other of others) {
    const up = own.y - other.y
    const aside = own.x - other.x
    const overlap = half + ring - Math.abs(aside)
    if (overlap > 0 && up > bottom - ring && up < top + ring) return aside < 0 ? -overlap : overlap
  }
  return 0
}

/** The close-ups are loaded for this many map units per pixel, and shown in full from there down. */
export const SHARP = 10
/** From 0, only the picture of the whole city, to 1. */
export const sharpness = (units: number) => Math.min(1, Math.max(0, (SHARP * 1.5 - units) / (SHARP * 0.5)))

export type Tile = { column: number; row: number }
export const tileUrl = ({ column, row }: Tile) => `/images/map/tile-${column}-${row}.webp`

/** The close-ups this camera sees. */
export function tilesInView(camera: Camera, view: View): Tile[] {
  // A row of the screen back on the tilted map: how far from the middle, and how wide.
  const back = (screenY: number) => {
    const y = (screenY * eye(view)) / (eye(view) * Math.cos(TILT) + screenY * Math.sin(TILT))
    return { y: y * camera.units, half: ((view.width / 2) * camera.units * (eye(view) - y * Math.sin(TILT))) / eye(view) }
  }
  const [top, bottom] = [back(-view.height / 2), back(view.height / 2)]
  const { x, y, columns, rows } = MAP.detail
  const column = (at: number) => Math.floor((at - x) / TILE)
  const row = (at: number) => Math.floor((at - y) / TILE)
  const tiles: Tile[] = []
  for (let r = Math.max(0, row(camera.y + top.y)); r <= Math.min(rows - 1, row(camera.y + bottom.y)); r++) {
    for (let c = Math.max(0, column(camera.x - top.half)); c <= Math.min(columns - 1, column(camera.x + top.half)); c++) tiles.push({ column: c, row: r })
  }
  return tiles
}

/** Names to find your way by, most helpful first, at the positions Overture Maps gives. */
export const AREAS: readonly (Point & { name: string })[] = [
  { name: "Ambattur", x: 49085, y: 30260 },
  { name: "Adyar", x: 63300, y: 45676 },
  { name: "George Town", x: 67006, y: 32356 },
  { name: "Pallavaram", x: 46230, y: 52048 },
  { name: "Sholinganallur", x: 59195, y: 62514 },
  { name: "Poonamallee", x: 39498, y: 40187 },
  { name: "Avadi", x: 38420, y: 28167 },
  { name: "Medavakkam", x: 52608, y: 59083 },
  { name: "Madhavaram", x: 59472, y: 24691 },
  { name: "Kelambakkam", x: 57574, y: 79764 },
  { name: "Vandalur", x: 36812, y: 63446 },
  { name: "Red Hills", x: 52098, y: 16769 },
  { name: "Mylapore", x: 65154, y: 41757 },
  { name: "Egmore", x: 63286, y: 35352 },
  { name: "Koyambedu", x: 54517, y: 35556 },
  { name: "Thoraipakkam", x: 60714, y: 54423 },
  { name: "Chromepet", x: 44794, y: 54502 },
  { name: "Thiruvanmiyur", x: 64306, y: 48872 },
  { name: "Nanganallur", x: 52258, y: 49769 },
  { name: "Perambur", x: 60912, y: 29146 },
  { name: "Kundrathur", x: 38987, y: 47336 },
  { name: "Madipakkam", x: 54565, y: 52722 },
  { name: "Saidapet", x: 58175, y: 43441 },
  { name: "Vadapalani", x: 56466, y: 38491 },
  { name: "Nungambakkam", x: 60680, y: 37027 },
  { name: "Maduravoyal", x: 49539, y: 36669 },
  { name: "Valasaravakkam", x: 50790, y: 39988 },
  { name: "Pallikaranai", x: 55723, y: 57488 },
  { name: "Perungudi", x: 60880, y: 51184 },
  { name: "Kilpauk", x: 60301, y: 33736 },
  { name: "Triplicane", x: 65920, y: 37281 },
  { name: "Besant Nagar", x: 64883, y: 46727 },
  { name: "Neelankarai", x: 63253, y: 55153 },
  { name: "Ashok Nagar", x: 56753, y: 41091 },
  { name: "Kodambakkam", x: 58225, y: 39026 },
  { name: "Mangadu", x: 40857, y: 41789 },
  { name: "Perungalathur", x: 37626, y: 61410 },
  { name: "Royapuram", x: 68792, y: 28851 },
  { name: "Tondiarpet", x: 68119, y: 26806 },
]
