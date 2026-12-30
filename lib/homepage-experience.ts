import { isFreePhoto } from "@/lib/free-photos"
import { isDrawing } from "@/lib/product-picture"
import type { Product } from "@/lib/products"

/**
 * Content and catalogue matching for the 3D homepage (components/3d).
 *
 * Nothing here states a price, stock level or specification. Product facts are
 * always read from the live catalogue item that a showcase entry resolves to.
 */

export type ModelId =
  | "robot-arm" | "esp32" | "arduino-uno" | "gear-motor" | "servo"
  | "ultrasonic" | "bldc" | "drone" | "rover" | "components" | "lab" | "factory" | "outdoor"

export const modelUrl = (id: ModelId) => `/models/${id}.glb`
export const posterUrl = (name: string) => `/models/posters/${name}.webp`

export type ShowcaseItem = {
  id: string
  tab: string
  title: string
  summary: string
  /** Exact catalogue names, best match first. The photo and the 3D model are of the first one. */
  names: string[]
  /** That product's photo in the catalogue. Small copies are in public/images/showcase. */
  photo: string
  /** Name its real 3D model must have in public/models/products. See docs/product-models.md. */
  modelFile: string
  /** Fallback when none of the exact names are listed any more. */
  pattern: RegExp
  /** Search used when the catalogue has no matching product at all. */
  search: string
}

export const SHOWCASE: ShowcaseItem[] = [
  {
    id: "esp32", tab: "ESP32", title: "ESP32 development boards",
    summary: "Wi-Fi and Bluetooth on one board. The usual starting point for connected robots, loggers and home automation.",
    photo: "/images/products/esp32-wroom-devikit-v1-30-pins.png", modelFile: "esp32-devkit-v1-30pin.glb",
    names: ["ESP32 WROOM DEVIKIT V1 30 Pins", "ESP32 WROOM Nodemcu 38 Pin"], pattern: /esp32.*(wroom|dev)/i, search: "ESP32 development board",
  },
  {
    id: "arduino", tab: "Arduino", title: "Arduino boards",
    summary: "The classic learning and prototyping board, with a huge library of shields, sketches and examples behind it.",
    photo: "/images/products/arduino-uno-r3-atmega328p-compaitable-dip-version.png", modelFile: "arduino-uno-r3-dip.glb",
    names: ["Arduino Uno R3 ATmega328p Compaitable DIP Version", "Arduino Uno SMD R3 Compaitable"], pattern: /arduino uno(?!.*(cable|combo|shield))/i, search: "Arduino Uno",
  },
  {
    id: "dc-motor", tab: "DC motors", title: "DC geared motors",
    summary: "Compact motors with a metal gearbox that trades speed for pulling power. Made for small wheels and mechanisms.",
    photo: "/images/products/n20-gear-motor-300rpm.png", modelFile: "n20-gear-motor-300rpm.glb",
    names: ["N20 Gear Motor 300RPM"], pattern: /(n20|dc).*gear.*motor|gear(ed)? motor/i, search: "gear motor",
  },
  {
    id: "servo", tab: "Servos", title: "Servo motors",
    summary: "Moves to an angle and holds it. The joint behind robot arms, steering, grippers and pan heads.",
    photo: "/images/products/towerpro-mg995-metal-gear-servo-motor-180-degree-rotation.png", modelFile: "mg995-servo.glb",
    names: ["TowerPro MG995 Metal Gear Servo Motor 180 Degree Rotation"], pattern: /mg99\d|servo motor/i, search: "servo motor",
  },
  {
    id: "sensor", tab: "Sensors", title: "Sensors",
    summary: "Measures distance with sound, so a robot can see a wall before it reaches it.",
    photo: "/images/products/hc-sr04-ultrasonic-sensor-for-arduino-raspberry-pi.png", modelFile: "hc-sr04.glb",
    names: ["HC-SR04 Ultrasonic sensor for Arduino/Raspberry Pi"], pattern: /hc-?sr04/i, search: "ultrasonic distance sensor",
  },
  {
    id: "drone", tab: "Drone parts", title: "Drone components",
    summary: "Brushless motors, speed controllers, frames and flight controllers for building your own multirotor.",
    photo: "/images/products/920kv-2212-bldc-motor.png", modelFile: "bldc-2212-920kv.glb",
    names: ["920KV 2212 BLDC Motor", "1000KV BLDC Brushless Motor High Torque Motor for Drones & RC Projects"], pattern: /bldc|brushless motor/i, search: "drone brushless motor",
  },
  {
    id: "kit", tab: "Robot kits", title: "Robotics kits",
    summary: "A chassis, wheels and motors ready for your own controller and sensors. Build it, then teach it to drive.",
    photo: "/images/products/4wd-robot-chassis-kit-for-arduino-raspberry-pi-smart-rover.png", modelFile: "4wd-chassis-kit.glb",
    names: ["4WD Robot Chassis Kit for Arduino & Raspberry Pi Smart Rover", "2WD Robot Chassis Kit for Arduino & Raspberry Pi Smart Car"], pattern: /robot (chassis|car).*kit|\dwd/i, search: "robot chassis kit",
  },
]

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()

/** The catalogue product a showcase entry stands for, or null if none is listed. */
export function resolveShowcaseProduct(items: Product[], entry: ShowcaseItem): Product | null {
  for (const name of entry.names) {
    const wanted = normalise(name)
    const hit = items.find((p) => normalise(p.name) === wanted)
    if (hit) return hit
  }
  return items.find((p) => entry.pattern.test(p.name)) ?? null
}

/** Model files that were in public/models/products when the site was built. See next.config.mjs. */
const MODEL_FILES = (process.env.PRODUCT_MODELS ?? "").split(",").filter(Boolean)

const isPictured = (product: Product, entry: ShowcaseItem) => normalise(product.name) === normalise(entry.names[0])

/** The real 3D model to show, or null to show the photo: none was added, or it is of another product. */
export function showcaseModel(product: Product | null, entry: ShowcaseItem, files: string[] = MODEL_FILES): string | null {
  return product && isPictured(product, entry) && files.includes(entry.modelFile) ? `/models/products/${entry.modelFile}` : null
}

export type Photo = { large: string; thumb: string }

/** Photos of a product, best first. The next one stands in when one will not load. */
export function showcasePhotos(product: Product | null, entry: ShowcaseItem): Photo[] {
  const copy = { large: `/images/showcase/${entry.id}.webp`, thumb: `/images/showcase/${entry.id}-thumb.webp` }
  const image = product?.image
  const own = image && image !== entry.photo && !isDrawing(image) && !isFreePhoto(image) ? [{ large: image, thumb: image }] : []
  return !product || isPictured(product, entry) ? [...own, copy] : own
}

export type LabZone = {
  id: "robotics" | "iot" | "drone" | "sensors" | "automation"
  title: string
  summary: string
  /** Catalogue categories in order of preference. */
  categories: string[]
  /** Simulator preset id from lib/project-simulator.ts. */
  preset: string
  presetLabel: string
}

export const LAB_ZONES: LabZone[] = [
  {
    id: "robotics", title: "Robotics", summary: "Arms, chassis and kits for machines that move.",
    categories: ["Robotic Kits", "Robotics & DIY Kits", "Robot Chassis"], preset: "autonomous-rover", presetLabel: "Simulate a 4WD rover",
  },
  {
    id: "iot", title: "IoT development", summary: "Boards that connect your build to a phone, a network or the cloud.",
    categories: ["IoT Development Boards", "ESP Boards & Shields"], preset: "smart-garden", presetLabel: "Simulate a smart garden",
  },
  {
    id: "drone", title: "Drone technology", summary: "Motors, controllers and frames for multirotors.",
    categories: ["Quadcopter & Drones", "Drone Kit", "Drone Accessories"], preset: "fpv-drone", presetLabel: "Simulate a quadcopter",
  },
  {
    id: "sensors", title: "Sensors and electronics", summary: "Distance, motion, light, temperature and the parts that read them.",
    categories: ["Sensors & Modules", "Ultrasonic Sensors and Modules"], preset: "ultrasonic-radar", presetLabel: "Simulate a sonar radar",
  },
  {
    id: "automation", title: "Automation", summary: "Motors, drivers and relays that turn decisions into motion.",
    categories: ["Motors & Actuators", "Motor Driver & Shield", "Relays"], preset: "rfid-door-lock", presetLabel: "Simulate a smart lock",
  },
]

/** First preferred category that the loaded catalogue actually contains. */
export function resolveZoneCategory(items: Product[], zone: Pick<LabZone, "categories">): { category: string; count: number } | null {
  for (const category of zone.categories) {
    const count = items.reduce((n, p) => (p.category === category ? n + 1 : n), 0)
    if (count > 0) return { category, count }
  }
  return null
}

export type Mission = {
  id: "line" | "warehouse" | "terrain" | "solar"
  tab: string
  title: string
  body: string
  /** Text alternative for the animated scene. */
  label: string
  /** Catalogue categories in order of preference. */
  categories: string[]
  /** Simulator preset id from lib/project-simulator.ts. */
  preset: string
  presetLabel: string
}

export const MISSIONS: Mission[] = [
  {
    id: "line", tab: "Assembly line", title: "Three arms, one controller at a time",
    body: "Board in, sensor on, housing closed. Every arm repeats its move while the belt feeds the next one.",
    label: "Three industrial robot arms assembling electronic controllers on a moving roller conveyor in a factory",
    categories: ["Motors & Actuators", "Motor Driver & Shield"], preset: "custom-sandbox", presetLabel: "Design your own machine",
  },
  {
    id: "warehouse", tab: "Warehouse", title: "Carriers below, drones above",
    body: "Mobile robots move pallets down the aisle while drones read the shelves on the way past.",
    label: "Mobile robots carrying pallets along a warehouse aisle while drones scan the shelves",
    categories: ["Sensors & Modules", "Ultrasonic Sensors and Modules"], preset: "ultrasonic-radar", presetLabel: "Simulate a sonar radar",
  },
  {
    id: "terrain", tab: "Rough terrain", title: "A rover that finds its own way",
    body: "Four driven wheels, one sonar head. It feels the ground, sees the rocks and steers around them.",
    label: "A four-wheel rover driving across rocky ground at dawn, scanning ahead with an ultrasonic sensor",
    categories: ["Robotic Kits", "Robotics & DIY Kits", "Robot Chassis"], preset: "autonomous-rover", presetLabel: "Simulate a 4WD rover",
  },
  {
    id: "solar", tab: "Solar inspection", title: "Checking a solar field from the air",
    body: "The quadcopter follows each row at a steady height and looks for damaged or dirty panels.",
    label: "A quadcopter flying along rows of solar panels in a field at sunrise",
    categories: ["Quadcopter & Drones", "Drone Kit", "Drone Accessories"], preset: "fpv-drone", presetLabel: "Simulate a quadcopter",
  },
]

export const SEQUENCE_STEPS = [
  { title: "Every robot starts as parts", body: "Boards, motors, sensors and power. Pick them one at a time from the catalogue." },
  { title: "Laid out, it makes sense", body: "Chassis, drive, power, brain, eyes. Each layer has one job." },
  { title: "Then the build begins", body: "The arm moves in and picks up the sensor head." },
  { title: "Layer by layer", body: "Motors bolt on, the battery slides in, the controller takes its place." },
  { title: "And it drives", body: "A four-wheel rover that sees where it is going. You can build this one." },
] as const

/** Categories shown on the moving parts belt, one real product from each. */
export const BELT_CATEGORIES = [
  "ARM Microcontroller Boards", "LIDAR Sensors", "Multi-Brands Drone Motors", "Educational Robot Kits and Accessories", "FPV Cameras", "Motors & Actuators",
  "Rotary Encoder", "IoT Development Boards", "Fingerprint Sensors", "Drone GPS GNSS Modules and Antennas", "Batteries & Power", "Sensors & Modules",
  "LORA Module", "Linear Motion Bearings", "Temperature and Humidity Sensor", "Bluetooth and NRF Modules", "RADAR Sensors", "Drone Frame and Parts",
  "Robotics & DIY Kits", "Electronic Components",
]

/** Up to `limit` in-stock products with a picture: one per belt category, then other categories. */
export function pickBeltProducts(items: Product[], limit = 14): Product[] {
  const first = new Map<string, Product>()
  for (const p of items) {
    if (!first.has(p.category) && p.inStock && p.image && !p.image.includes("_placeholder")) first.set(p.category, p)
  }
  const preferred = BELT_CATEGORIES.filter((c) => first.has(c))
  const rest = [...first.keys()].filter((c) => !BELT_CATEGORIES.includes(c))
  return [...preferred, ...rest].slice(0, limit).map((c) => first.get(c)!)
}
