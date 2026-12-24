import type { Product } from "@/lib/products"

/**
 * Content and catalogue matching for the 3D homepage (components/3d).
 *
 * Nothing here states a price, stock level or specification. Product facts are
 * always read from the live catalogue item that a showcase entry resolves to.
 */

export type ModelId =
  | "robot-arm" | "esp32" | "arduino-uno" | "gear-motor" | "servo"
  | "ultrasonic" | "bldc" | "drone" | "rover" | "components" | "lab"

export const modelUrl = (id: ModelId) => `/models/${id}.glb`
export const posterUrl = (name: string) => `/models/posters/${name}.webp`

export type ShowcaseItem = {
  id: string
  tab: string
  title: string
  summary: string
  model: ModelId
  /** Exact catalogue names, best match first. */
  names: string[]
  /** Fallback when none of the exact names are listed any more. */
  pattern: RegExp
  /** Search used when the catalogue has no matching product at all. */
  search: string
}

export const SHOWCASE: ShowcaseItem[] = [
  {
    id: "esp32", tab: "ESP32", title: "ESP32 development boards", model: "esp32",
    summary: "Wi-Fi and Bluetooth on one board. The usual starting point for connected robots, loggers and home automation.",
    names: ["ESP32 WROOM DEVIKIT V1 30 Pins", "ESP32 WROOM Nodemcu 38 Pin"], pattern: /esp32.*(wroom|dev)/i, search: "ESP32 development board",
  },
  {
    id: "arduino", tab: "Arduino", title: "Arduino boards", model: "arduino-uno",
    summary: "The classic learning and prototyping board, with a huge library of shields, sketches and examples behind it.",
    names: ["Arduino Uno R3 ATmega328p Compaitable DIP Version", "Arduino Uno SMD R3 Compaitable"], pattern: /arduino uno(?!.*(cable|combo|shield))/i, search: "Arduino Uno",
  },
  {
    id: "dc-motor", tab: "DC motors", title: "DC geared motors", model: "gear-motor",
    summary: "Compact motors with a metal gearbox that trades speed for pulling power. Made for small wheels and mechanisms.",
    names: ["N20 Gear Motor 300RPM"], pattern: /(n20|dc).*gear.*motor|gear(ed)? motor/i, search: "gear motor",
  },
  {
    id: "servo", tab: "Servos", title: "Servo motors", model: "servo",
    summary: "Moves to an angle and holds it. The joint behind robot arms, steering, grippers and pan heads.",
    names: ["TowerPro MG995 Metal Gear Servo Motor 180 Degree Rotation"], pattern: /mg99\d|servo motor/i, search: "servo motor",
  },
  {
    id: "sensor", tab: "Sensors", title: "Sensors", model: "ultrasonic",
    summary: "Measures distance with sound, so a robot can see a wall before it reaches it.",
    names: ["HC-SR04 Ultrasonic sensor for Arduino/Raspberry Pi"], pattern: /hc-?sr04/i, search: "ultrasonic distance sensor",
  },
  {
    id: "drone", tab: "Drone parts", title: "Drone components", model: "bldc",
    summary: "Brushless motors, speed controllers, frames and flight controllers for building your own multirotor.",
    names: ["920KV 2212 BLDC Motor", "1000KV BLDC Brushless Motor High Torque Motor for Drones & RC Projects"], pattern: /bldc|brushless motor/i, search: "drone brushless motor",
  },
  {
    id: "kit", tab: "Robot kits", title: "Robotics kits", model: "rover",
    summary: "A chassis, wheels and motors ready for your own controller and sensors. Build it, then teach it to drive.",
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
export function resolveZoneCategory(items: Product[], zone: LabZone): { category: string; count: number } | null {
  for (const category of zone.categories) {
    const count = items.reduce((n, p) => (p.category === category ? n + 1 : n), 0)
    if (count > 0) return { category, count }
  }
  return null
}

export const SEQUENCE_STEPS = [
  { title: "Every robot starts as parts", body: "Boards, motors, sensors and power. Pick them one at a time from the catalogue." },
  { title: "Laid out, it makes sense", body: "Chassis, drive, power, brain, eyes. Each layer has one job." },
  { title: "Then the build begins", body: "The arm moves in and picks up the sensor head." },
  { title: "Layer by layer", body: "Motors bolt on, the battery slides in, the controller takes its place." },
  { title: "And it drives", body: "A four-wheel rover that sees where it is going. You can build this one." },
] as const
