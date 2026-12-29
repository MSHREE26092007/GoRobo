export type MotionSceneType =
  | "product"
  | "hardware-architecture"
  | "esd-packaging"
  | "drone-build"
  | "rover-build"
  | "slam-ugv"

export interface HardwareMotionProfile {
  accentHex: string
  accentName: string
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
  accentHex: "#10b981",
  accentName: "emerald",
}

/**
 * The colour a product's animation uses. Specs are never derived from a category:
 * a guessed voltage could damage a customer's part, so only the catalogue states them.
 */
export function getHardwareMotionProfile(
  category: string,
  productName: string
): HardwareMotionProfile {
  const haystack = `${category} ${productName}`.toLowerCase()

  if (/drone|quadcopter|fpv|propeller|esc|flight controller|brushless|bldc/i.test(haystack)) {
    return {
      accentHex: "#38bdf8",
      accentName: "sky",
    }
  }

  if (/motor driver|l298|bts7960|tb66|cnc shield|a4988|drv8825|relay/i.test(haystack)) {
    return {
      accentHex: "#f59e0b",
      accentName: "amber",
    }
  }

  if (/motor|servo|actuator|chassis|wheel|gripper|arm|stepper/i.test(haystack)) {
    return {
      accentHex: "#10b981",
      accentName: "emerald",
    }
  }

  if (/battery|lipo|li-ion|power supply|buck|boost|converter|charger|adapter|bms/i.test(haystack)) {
    return {
      accentHex: "#f59e0b",
      accentName: "amber",
    }
  }

  if (/arduino|esp32|esp8266|stm32|raspberry|pico|nodemcu|mcu|board/i.test(haystack)) {
    return {
      accentHex: "#06b6d4",
      accentName: "cyan",
    }
  }

  if (/sensor|lidar|ultrasonic|hc-sr|mpu|imu|dht|gps|camera|load cell|pir|ir/i.test(haystack)) {
    return {
      accentHex: "#a855f7",
      accentName: "purple",
    }
  }

  if (/oled|lcd|tft|display|led|neopixel|7-segment|matrix/i.test(haystack)) {
    return {
      accentHex: "#38bdf8",
      accentName: "sky",
    }
  }

  if (/resistor|capacitor|transistor|ic|mosfet|diode|potentiometer/i.test(haystack)) {
    return {
      accentHex: "#10b981",
      accentName: "emerald",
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
