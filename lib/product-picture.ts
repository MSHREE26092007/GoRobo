/**
 * The picture of a product: the shop's own photo if there is one, then a free photo of the same kind of part,
 * otherwise a drawing. The shop may not use other shops' photos, so a picture from anywhere else is never shown.
 * See docs/product-pictures.md.
 */

import { freePhotoOf, isFreePhoto } from "./free-photos"

export const DRAWINGS = [
  "actuator", "antenna", "arm", "battery", "bearing", "board", "bracket", "breadboard", "cable", "camera", "chassis",
  "chip", "climate", "computer", "cooling", "coupling", "display", "drone", "drone-motor", "encoder", "esc",
  "fingerprint", "flight-controller", "flow", "force", "gas", "gear", "goggles", "gps", "hall", "heart", "level",
  "lidar", "light-curtain", "loadcell", "meter", "module", "motion", "motor", "optical", "peltier", "position",
  "pressure", "printer", "propeller", "pump", "radar", "radio", "router", "scanner", "smart-switch", "solenoid",
  "tools", "vibration",
] as const
export type Drawing = (typeof DRAWINGS)[number]

type Part = { name: string; category: string }

/** Parts that often sit in another part's category, such as propellers among motors. The first match without an excluded word wins. */
const BY_NAME: [RegExp, Drawing, RegExp?][] = [
  [/\bprop(?:s|eller|ellers)?\b/, "propeller", /\b(?:motor|tools?)\b/],
  [/\b(?:cables?|(?:silicone|jumper|connecting|hook-?up) wires?)\b/, "cable", /\b(?:sensor|module|board|breadboard|encoder|motor|tube|kit)\b/],
  [/\bantennas?\b/, "antenna", /\b(?:module|board|transceiver|receiver|transmitter|connector|solution)\b/],
  [/\bsolenoid\b|\belectromagnet\b/, "solenoid"],
  [/\blinear actuator\b/, "actuator"],
  [/\b(?:pillow block|bearings?)\b/, "bearing"],
  [/\bcouplings?\b/, "coupling"],
  [/\b(?:bracket|motor mount)\b/, "bracket"],
  [/\bbreadboard\b|\bprototype board\b|\bcopper clad\b/, "breadboard"],
  [/\bflight controller\b/, "flight-controller", /\b(?:kit|screws?|cable|esc|based)\b/],
  [/\b(?:drone|quad-?copter) kit\b/, "drone"],
  [/\brobot(?:ic)? arm\b/, "arm"],
  [/\b(?:brushless|bldc|gimbal)\b.*\bmotors?\b/, "drone-motor", /\b(?:driver|controller|encoder|esc|tube)\b/],
  [/\b(?:submersible|peristaltic|water|vacuum|air) pump\b/, "pump", /\bcontroller\b/],
  [/\boscilloscope\b|\bmultimeter\b/, "meter"],
  [/\bprinting pen\b/, "tools"],
]

/** Every category the shop has, by the drawing that suits most of its parts. */
const BY_CATEGORY: Partial<Record<Drawing, string[]>> = {
  actuator: ["Linear Actuators"],
  antenna: ["GSM and RF Antenna"],
  arm: ["Industrial Robotic Arm Kits", "Humanoid and Biped Robot Kits"],
  battery: ["Batteries & Power", "Battery Protection Board", "Battery Management System (BMS)", "1 Cell Li-Ion Battery Pack (3.6V~4.2V)", "Power Supply & Converters"],
  bearing: ["Linear Motion Bearings"],
  board: [
    "IoT Development Boards", "ARM Microcontroller Boards", "Advance Development Boards", "Espressif Dev. Boards and Modules", "AVR Microcontroller Board", "Teensy Board", "Development Boards",
    "Arduino Compatible Boards & Accessories", "Boards Compatible with Arduino", "ESP Boards & Shields", "Shield for Arduino", "RISC-V Core Development Boards",
  ],
  bracket: ["Motor Mounting Brackets"],
  breadboard: ["Breadboard and Zero PCBs"],
  cable: ["Accesories & Cables", "Hook up Wire Kits", "Motors Accessories", "USB Interface Module"],
  camera: ["FPV Cameras", "Cameras", "FPV Camera Filters and Lenses"],
  chassis: ["Robot Chassis", "Robotics & DIY Kits", "Robotic Kits", "Educational Robot Kits and Accessories"],
  chip: ["Electronic Components", "Transistors & IC", "Resistors", "Resistor & Capacitors"],
  climate: ["Temperature and Humidity Sensor", "Humidity Sensors"],
  computer: ["FPGA Development Boards", "Multi-Brand Single Board Computer Board"],
  cooling: ["Water / Liquid Cooling Plate"],
  coupling: ["Motor Couplings"],
  display: ["Display Board & LED", "Electronic Modules & Displays", "TFT LCD Displays"],
  drone: ["Drone Frame and Parts", "Drone Kit", "Pro-Range Drone Kits", "Quadcopter & Drones", "Drone Accessories", "Drone Gimbal and Accessories"],
  "drone-motor": ["Multi-Brands Drone Motors", "Pro-Range Drone Motors"],
  encoder: ["Rotary Encoder", "Electronic Switches/Keypads Modules", "Speed Sensors"],
  esc: ["(ESC) Drone Speed Controller"],
  fingerprint: ["Fingerprint Sensors"],
  "flight-controller": ["Flight Controller & Accessories"],
  flow: ["Flow Sensors"],
  force: ["Force and Flex Film Sensors"],
  gas: ["Gas Sensors"],
  gear: ["Plastic Gears"],
  goggles: ["FPV Goggles"],
  gps: ["Drone GPS GNSS Modules and Antennas"],
  hall: ["Hall Sensor"],
  heart: ["ECG EMG and Heart Rate Sensors"],
  level: ["Level Sensors"],
  lidar: ["LIDAR Sensors", "Safety Laser Scanner Sensors"],
  "light-curtain": ["Safety Light Curtains Sensor"],
  loadcell: ["Load Sensor", "Torque Sensors"],
  meter: ["Signal Generator Module & Oscilloscopes", "Battery Capacity and Voltage Meter", "Digital Measuring Devices"],
  module: [
    "Bluetooth and NRF Modules", "LORA Module", "Other ESP WIFI Modules", "Ai-Thinker Dev. Boards & Modules", "GSM GPRS and GNSS Modules", "xBee Zigbee modules", "IoT and Wireless Modules",
    "Sensors & Modules", "Sensor Modules", "Smart IOT Sensors", "Audio Amplifier Module",
  ],
  motion: ["IMU, Accelerometer, Magnetometer and Gyroscope"],
  motor: ["Motors & Actuators", "Ebike Kits"],
  optical: ["PIR / IR and Optical Sensor", "Photoelectric Sensor", "Fiber Optic Sensor", "Color Sensors", "Proximity Sensor", "Ultrasonic Sensors and Modules"],
  peltier: ["Thermoelectric Peltier Elements"],
  position: ["Displacement Sensors", "Position Sensors"],
  pressure: ["Pressure Sensors", "Pressure Transducers and Transmitters"],
  printer: ["3D Printers & Parts", "3D Printers Kit"],
  propeller: ["Drone Propellers"],
  pump: ["DC Pumps and Accessories"],
  radar: ["RADAR Sensors"],
  radio: ["IR and RF Transmitters and Receivers", "FPV and Telemetry Transmitter-Receivers"],
  router: ["WiFi Routers and Network Adapters"],
  scanner: ["Barcode Scanners"],
  "smart-switch": ["IoT WIFI Smart Switches"],
  solenoid: ["Solenoids and Electromagnets"],
  tools: ["Bosch Engineering Tools", "Glue Gun and Sticks", "Mechanical Parts, Measurement & Workbench Tools"],
  vibration: ["Vibration Sensors", "Vibration and Motion Sensor", "Acoustic Emission Sensors"],
}
const CATEGORY = new Map(Object.entries(BY_CATEGORY).flatMap(([drawing, names]) => names.map((name) => [name.toLowerCase(), drawing as Drawing] as const)))

/** Valves and flow switches sit among the motors, and say so late in their name. */
const WATER = /\bvalve\b|\bflow switch\b|\b(?:hydro|water) generator\b/

/** For any other category: the first of these words in its name or the part's name. */
const BY_WORD: [RegExp, Drawing][] = [
  [/level sensor/, "level"], [/motor/, "motor"], [/pump/, "pump"], [/camera/, "camera"], [/batter|power|charger/, "battery"], [/display|lcd|oled|led\b/, "display"],
  [/temperature|humidity/, "climate"], [/gas/, "gas"], [/pressure/, "pressure"], [/cable|wire|connector/, "cable"], [/board|arduino|esp32|raspberry/, "board"],
  [/robot|chassis/, "chassis"], [/drone/, "drone"], [/tool/, "tools"], [/sensor|module/, "module"],
]

/** What the name says the part is, without its details: "Cable for a motor" is a cable, "Sensor, 3 wire cable" a sensor. */
const itself = (name: string) => name.toLowerCase().split(/\s(?:for|with|w\/|compatible)\s|[,|(]|\s[-–]\s/)[0]

export function drawingOf({ name, category }: Part): Drawing {
  const said = itself(name)
  const words = `${said} ${category.toLowerCase()}`
  return (
    BY_NAME.find(([pattern, , except]) => pattern.test(said) && !except?.test(said))?.[1] ??
    (WATER.test(name.toLowerCase()) ? "flow" : undefined) ??
    CATEGORY.get(category.toLowerCase()) ??
    BY_WORD.find(([pattern]) => pattern.test(words))?.[1] ??
    "chip"
  )
}

const FOLDER = "/images/parts/"

export const isDrawing = (image: string) => image.startsWith(FOLDER)

/** A photo that staff added on the staff screen. See lib/product-photos.ts. */
export const isUploaded = (image: string) => image.startsWith("/product-photos/")

/** Stored with the site, or uploaded by staff to the shop's own storage. */
const isOwn = (image: string) => (/^\/(?!\/)/.test(image) || /^https:\/\/[a-z0-9-]+\.supabase\.co\//.test(image)) && !/place-?holder/.test(image)

export function ownPicture(part: Part & { image?: string | null }): string {
  const own = part.image && isOwn(part.image) ? part.image : null
  if (own && !isDrawing(own)) return own
  return freePhotoOf(part.name) ?? own ?? `${FOLDER}${drawingOf(part)}.svg`
}

/** What the picture is, for people who cannot see it. */
export const pictureAlt = ({ name, image }: { name: string; image: string }) =>
  isDrawing(image) ? `Drawing, not a photo: ${name}` : isFreePhoto(image) ? `Example photo: ${name}` : name
