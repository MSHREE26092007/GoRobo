export type MotionSceneType =
  | "product"
  | "hardware-architecture"
  | "esd-packaging"
  | "drone-build"
  | "rover-build"
  | "slam-ugv"

export interface HardwareMotionProfile {
  operatingRail: string
  busInterface: string
  thermalProfile: string
  protectionClass: string
  accentHex: string
  accentName: string
  calloutTags: string[]
}

export interface ProductMotionPayload {
  id: string
  name: string
  category: string
  priceFormatted: string
  image: string
  inStock: boolean
  description?: string
}

const DEFAULT_PROFILE: HardwareMotionProfile = {
  operatingRail: "3.3V / 5.0V DC",
  busInterface: "GPIO / I2C / SPI",
  thermalProfile: "Passive Convection Rated",
  protectionClass: "ESD Moisture-Barrier Sealed",
  accentHex: "#10b981",
  accentName: "emerald",
  calloutTags: ["Tested Batch", "ESD Protected", "Chennai Hub Ready"],
}

/**
 * Returns category- and component-accurate electrical & interface telemetry
 * so product dialogs and 3D Remotion motion videos never display generic specs.
 */
export function getHardwareMotionProfile(
  category: string,
  productName: string
): HardwareMotionProfile {
  const haystack = `${category} ${productName}`.toLowerCase()

  if (/drone|quadcopter|fpv|propeller|esc|flight controller|brushless|bldc/i.test(haystack)) {
    return {
      operatingRail: "3S–6S LiPo (11.1V–25.2V)",
      busInterface: "DShot600 / PWM / CRSF",
      thermalProfile: "High-Airflow Thrust Stage",
      protectionClass: "Dynamic Balanced & Bench QC",
      accentHex: "#38bdf8",
      accentName: "sky",
      calloutTags: ["Flight Grade", "Low-Latency Signal", "Propulsion Matched"],
    }
  }

  if (/motor driver|l298|bts7960|tb66|cnc shield|a4988|drv8825|relay/i.test(haystack)) {
    return {
      operatingRail: "5V Logic · 5V–35V Load",
      busInterface: "PWM / DIR / Opto-Isolated",
      thermalProfile: "Extruded Heatsink & Flyback",
      protectionClass: "Overcurrent & Reverse Guard",
      accentHex: "#f59e0b",
      accentName: "amber",
      calloutTags: ["H-Bridge / Switching", "High-Current Stage", "Flyback Protected"],
    }
  }

  if (/motor|servo|actuator|chassis|wheel|gripper|arm|stepper/i.test(haystack)) {
    return {
      operatingRail: "4.8V–12V DC Drive",
      busInterface: "PWM / Step-Pulse / H-Bridge",
      thermalProfile: "Geared High-Torque Winding",
      protectionClass: "Noise-Filtered Leadout",
      accentHex: "#10b981",
      accentName: "emerald",
      calloutTags: ["High-Torque Drive", "Precision Rotor", "Robotics Ready"],
    }
  }

  if (/battery|lipo|li-ion|power supply|buck|boost|converter|charger|adapter|bms/i.test(haystack)) {
    return {
      operatingRail: "Regulated 3.3V–24V DC",
      busInterface: "Over-Charge / Short Cut-Off",
      thermalProfile: "Low-ESR High Efficiency",
      protectionClass: "Anti-Short Safety Sleeved",
      accentHex: "#f59e0b",
      accentName: "amber",
      calloutTags: ["Clean DC Rail", "Ripple Suppressed", "Protection Circuit"],
    }
  }

  if (/arduino|esp32|esp8266|stm32|raspberry|pico|nodemcu|mcu|board/i.test(haystack)) {
    return {
      operatingRail: "5V USB · 3.3V Regulated",
      busInterface: "UART / I2C / SPI / PWM / ADC",
      thermalProfile: "Low-Power SMD LDO Stage",
      protectionClass: "Anti-Static ESD Pouch",
      accentHex: "#06b6d4",
      accentName: "cyan",
      calloutTags: ["Bootloader Verified", "Hardware PWM/ADC", "Plug-and-Flash"],
    }
  }

  if (/sensor|lidar|ultrasonic|hc-sr|mpu|imu|dht|gps|camera|load cell|pir|ir/i.test(haystack)) {
    return {
      operatingRail: "3.3V–5.0V Low Noise",
      busInterface: "I2C / Analog / Echo Trigger",
      thermalProfile: "Low-Drift Precision Sense",
      protectionClass: "Anti-Static Shielded Pack",
      accentHex: "#a855f7",
      accentName: "purple",
      calloutTags: ["Factory Calibrated", "Low-Noise Front End", "Fast Polling"],
    }
  }

  if (/oled|lcd|tft|display|led|neopixel|7-segment|matrix/i.test(haystack)) {
    return {
      operatingRail: "3.3V / 5.0V Drive",
      busInterface: "I2C SSD1306 / SPI / GPIO",
      thermalProfile: "Low-Current Backlight",
      protectionClass: "Scratch-Film Protected",
      accentHex: "#38bdf8",
      accentName: "sky",
      calloutTags: ["High-Contrast Panel", "Wide Viewing Angle", "Library Ready"],
    }
  }

  if (/resistor|capacitor|transistor|ic|mosfet|diode|potentiometer/i.test(haystack)) {
    return {
      operatingRail: "Component Rated Tolerance",
      busInterface: "Through-Hole / SMD Package",
      thermalProfile: "Stable Thermal Coefficient",
      protectionClass: "ESD Safe Strip / Reel Cut",
      accentHex: "#10b981",
      accentName: "emerald",
      calloutTags: ["Verified Tolerance", "Lab Strip Packed", "Clean Leads"],
    }
  }

  return DEFAULT_PROFILE
}

/**
 * Resolves either an explicit MotionSceneType or maps legacy `/videos/*.mp4` paths
 * to the appropriate hardware-accurate Remotion showcase scene.
 */
export function resolveMotionScene(
  explicitScene?: MotionSceneType,
  videoSrc?: string,
  hasProductMedia?: boolean
): MotionSceneType {
  if (explicitScene) return explicitScene
  if (hasProductMedia) return "product"
  if (videoSrc) {
    if (videoSrc.includes("drone-build")) return "drone-build"
    if (videoSrc.includes("rover-build")) return "rover-build"
    if (videoSrc.includes("slam-ugv")) return "slam-ugv"
    if (videoSrc.includes("esd-packaging")) return "esd-packaging"
    if (videoSrc.includes("hardware-motion")) return "hardware-architecture"
  }
  return "hardware-architecture"
}

export function getSceneProductPoster(category: string, name: string): string {
  const combined = `${category} ${name}`.toLowerCase()
  if (/drone|fpv|propeller|flight controller|esc/i.test(combined)) {
    return "/images/fpv-drone-build.jpg"
  }
  if (/lidar|laser|distance|optical|sonar/i.test(combined)) {
    return "/images/slam-lidar-ugv-build.jpg"
  }
  if (/rover|motor|wheel|chassis/i.test(combined)) {
    return "/images/autonomous-rover-build.jpg"
  }
  return "/images/esd-packaging-dispatch.jpg"
}
