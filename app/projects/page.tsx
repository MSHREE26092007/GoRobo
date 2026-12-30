"use client"

import React, { useState, useMemo, useTransition } from "react"
import {
  Plane,
  Bot,
  Printer,
  Cpu,
  Zap,
  Sparkles,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  Clock,
  Radio,
  FileCode,
  ShoppingCart,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  ShieldCheck,
  Flame,
  Info,
  Wrench,
  Search,
  IndianRupee,
  Sliders,
  Send,
  Compass,
  Film,
} from "lucide-react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { useCatalog } from "@/components/catalog-context"
import { useCart } from "@/components/cart-context"
import { useFlyToCartTrigger } from "@/components/motion/FlyToCartContext"
import { formatINR, type Product } from "@/lib/products"
import { resolveCatalogProduct } from "@/lib/project-simulator"
import type { MotionSceneType } from "@/lib/hardware-motion"

const VideoMotionModal = dynamic(
  () => import("@/components/media/VideoMotionModal").then((m) => m.VideoMotionModal),
  { ssr: false }
)
import {
  buildDroneInquiryUrl,
  buildRoverInquiryUrl,
  build3DPrintingInquiryUrl,
  CONTACT_EMAIL,
  CONTACT_PHONE,
  WHATSAPP_NUMBER,
} from "@/lib/contact"
import { BOARDS, pinNames } from "@/lib/board-pins"

// ── Types ────────────────────────────────────────────────────────────────────

export type ProjectDomain = "all" | "drones" | "rovers" | "3d-printing" | "iot-robotics"

export interface BOMItem {
  id: string
  name: string
  category: string
  qty: number
  unitPrice: number
  role: string
  specNote?: string
}

export interface ProjectBlueprint {
  id: string
  domain: "drones" | "rovers" | "iot-robotics"
  title: string
  badge: string
  badgeColor: "sky" | "emerald" | "amber" | "violet"
  difficulty: "Beginner" | "Intermediate" | "Pro Builder"
  buildTime: string
  powerSource: string
  description: string
  highlights: string[]
  pinoutTips: string[]
  components: BOMItem[]
  catalogCategory: string
  image: string
  motionScene?: MotionSceneType
}

// ── Project Blueprints Data ──────────────────────────────────────────────────

const PROJECT_BLUEPRINTS: ProjectBlueprint[] = [
  {
    id: "fpv-freestyle-quad",
    domain: "drones",
    title: "5-Inch FPV Freestyle & Racing Quadcopter",
    badge: "Freestyle & UAV",
    badgeColor: "sky",
    difficulty: "Intermediate",
    buildTime: "4–6 Hours",
    powerSource: "4S / 6S LiPo Battery",
    image: "/images/fpv-drone-build.jpg",
    motionScene: "drone-build",
    description:
      "A battle-tested carbon fiber 5-inch FPV quadcopter architecture built for acrobatic freestyle, high-speed racing, or autonomous waypoint navigation.",
    highlights: [
      "F405 / F722 flight controller with integrated Betaflight OSD & Blackbox",
      "High-power 2205/2306 2450kV brushless motors providing 4:1 thrust-to-weight ratio",
      "35A–45A 4-in-1 DShot600 electronic speed controller (ESC)",
      "5.8GHz video transmission with ultra-low latency FPV camera",
    ],
    pinoutTips: [
      "Solder motor phase wires directly to 4-in-1 ESC pads (check motor rotation in Betaflight)",
      "Connect ESC telemetry & current sensor wire to FC UART RX & Cur pins",
      "Power 5.8GHz VTX from filtered 9V/12V BEC to prevent video noise from motor spikes",
      "Bind ELRS or Crossfire receiver to UART2 RX/TX with CRSF protocol enabled",
    ],
    catalogCategory: "Quadcopter & Drones",
    components: [
      {
        id: "fc-f405",
        name: "F405 Betaflight Flight Controller Board with OSD",
        category: "Quadcopter & Drones",
        qty: 1,
        unitPrice: 2450,
        role: "Central Flight Computer & Gyro Processing",
        specNote: "STM32F405 MCU + MPU6000 Gyro",
      },
      {
        id: "esc-4in1-35a",
        name: "35A 4-in-1 Brushless DShot600 ESC Module",
        category: "Quadcopter & Drones",
        qty: 1,
        unitPrice: 2150,
        role: "Brushless Motor Speed & Phase Inversion",
        specNote: "2S–6S LiPo Input with BEC",
      },
      {
        id: "motor-2205",
        name: "2205 2300KV High-Torque Brushless Motor",
        category: "Quadcopter & Drones",
        qty: 4,
        unitPrice: 580,
        role: "Main Quadcopter Propulsion (x4)",
        specNote: "CW & CCW Threads",
      },
      {
        id: "props-5045",
        name: "5045 3-Blade Durable Polycarbonate Propellers (2CW + 2CCW)",
        category: "Quadcopter & Drones",
        qty: 2,
        unitPrice: 120,
        role: "Aerodynamic Lift & High-Pitch Response",
        specNote: "Reinforced Polycarbonate",
      },
      {
        id: "vtx-fpv-58",
        name: "5.8GHz 48CH Mini FPV Video Transmitter (VTX)",
        category: "Quadcopter & Drones",
        qty: 1,
        unitPrice: 1290,
        role: "Live Video Telemetry Downlink",
        specNote: "25mW–600mW Switchable",
      },
      {
        id: "xt60-pigtail",
        name: "XT60 Male Pigtail Connector with 14AWG Silicone Wire",
        category: "Accesories & Cables",
        qty: 1,
        unitPrice: 85,
        role: "High-Current Battery Connection",
        specNote: "Low ESR Capacitor Included",
      },
    ],
  },
  {
    id: "autonomous-obstacle-rover",
    domain: "rovers",
    title: "Autonomous Obstacle-Avoidance 4WD Rover",
    badge: "Smart Mobile Robotics",
    badgeColor: "emerald",
    difficulty: "Beginner",
    buildTime: "2–3 Hours",
    powerSource: "7.4V–11.1V Lithium Battery",
    image: "/images/autonomous-rover-build.jpg",
    motionScene: "rover-build",
    description:
      "A rugged all-terrain smart rover with ultrasonic ranging radar, dual motor driver bridge, and autonomous pathfinding algorithms for robotics competitions.",
    highlights: [
      "Sturdy 4WD laser-cut chassis with all-metal motor brackets & high-grip rubber tires",
      "L298N Dual H-Bridge motor driver driving 4 independent TT geared motors",
      "SG90 micro servo radar sweep with HC-SR04 ultrasonic echo ranger",
      "Dual-core ESP32 or Arduino Uno controller with Bluetooth / WiFi telemetry",
    ],
    pinoutTips: [
      `On the ESP32, connect L298N IN1–IN4 to ${pinNames(BOARDS.esp32, ["in1", "in2", "in3", "in4"])}, and the PWM inputs ENA / ENB to ${pinNames(BOARDS.esp32, ["ena", "enb"], " / ")}`,
      "Remove L298N 5V jumper if powering driver with more than 12V DC",
      `Wire HC-SR04 Trig / Echo to ${pinNames(BOARDS.esp32, ["trig", "echo"], " / ")} on the ESP32, with a 1k/2k resistor voltage divider on Echo. On an Arduino Uno, use ${pinNames(BOARDS.uno, ["trig", "echo"], " / ")} without the divider`,
      "Power SG90 servo from 5V 2A regulator rail to avoid resetting the microcontroller on motor stall",
    ],
    catalogCategory: "Motors & Actuators",
    components: [
      {
        id: "chassis-4wd",
        name: "4WD Smart Robot Car Chassis Kit with 4 TT Motors & Wheels",
        category: "Motors & Actuators",
        qty: 1,
        unitPrice: 650,
        role: "Mechanical Platform & Geared Drive",
        specNote: "Dual Acrylic Deck + Encoder Discs",
      },
      {
        id: "driver-l298n",
        name: "L298N Dual Motor Driver Module with Heat Sink",
        category: "Motor Driver & Shield",
        qty: 1,
        unitPrice: 180,
        role: "High-Current H-Bridge Motor Control",
        specNote: "Up to 2A per channel peak",
      },
      {
        id: "mcu-esp32",
        name: "ESP32 DevKit WROOM-32 WiFi + BLE Dual-Core Board",
        category: "ESP Boards & Shields",
        qty: 1,
        unitPrice: 340,
        role: "Autonomous Logic Brain & Wireless Telemetry",
        specNote: "240MHz Dual Core + 4MB Flash",
      },
      {
        id: "sensor-ultrasonic",
        name: "HC-SR04 Ultrasonic Distance Sensor Module",
        category: "Sensors & Modules",
        qty: 1,
        unitPrice: 65,
        role: "Front Obstacle Detection & Ranging",
        specNote: "2cm–400cm Non-Contact Range",
      },
      {
        id: "servo-sg90",
        name: "SG90 Micro Servo Motor 9g (180 Degree Rotation)",
        category: "Motors & Actuators",
        qty: 1,
        unitPrice: 85,
        role: "Ultrasonic Radar Sweeping Turret",
        specNote: "Includes 3 horns & screws",
      },
      {
        id: "jumper-wires",
        name: "40-Pin Male-to-Female Breadboard Jumper Wires 20cm",
        category: "Accesories & Cables",
        qty: 1,
        unitPrice: 75,
        role: "Signal & Power Interconnect Wiring",
        specNote: "Multicolor Flexible Ribbons",
      },
    ],
  },
  {
    id: "slam-lidar-navigation-ugv",
    domain: "rovers",
    title: "SLAM LiDAR Autonomous Mapping & ROS 2 UGV",
    badge: "Industrial / Research UGV",
    badgeColor: "amber",
    difficulty: "Pro Builder",
    buildTime: "6–10 Hours",
    powerSource: "12V 3S Li-Ion High-Capacity",
    image: "/images/slam-lidar-ugv-build.jpg",
    motionScene: "slam-ugv",
    description:
      "Advanced research-grade unmanned ground vehicle featuring 360° 2D LiDAR, 6-DOF IMU sensor fusion, and high-torque metal gear motors for ROS 2 Hector SLAM.",
    highlights: [
      "Precision 360-degree laser range scanner (LiDAR) with 8,000 samples/sec",
      "High-current BTS7960 43A motor drivers with thermal overload protection",
      "Metal-gear 12V 300RPM DC geared motors with optical quadrature encoders",
      "MPU-6050 6-axis gyroscope + accelerometer for dead-reckoning odometry",
    ],
    pinoutTips: [
      "Connect LiDAR UART RX/TX to hardware serial port on SBC / ESP32 at 115200 baud",
      "Mount MPU-6050 as close to the center of rotation of the rover as possible",
      "Use optical encoder quadrature lines (A & B channels) on hardware interrupt pins for sub-millimeter wheel odometry",
    ],
    catalogCategory: "Sensors & Modules",
    components: [
      {
        id: "sensor-lidar",
        name: "VL53L0X Time-of-Flight (ToF) Laser Distance Sensor Module",
        category: "Sensors & Modules",
        qty: 2,
        unitPrice: 160,
        role: "Laser Ranging & Collision Proximity",
        specNote: "Millimeter Accuracy I2C Interface",
      },
      {
        id: "motor-metal-geared",
        name: "12V High-Torque 300 RPM Metal Gear Motor (x2)",
        category: "Motors & Actuators",
        qty: 2,
        unitPrice: 420,
        role: "Heavy-Payload Terrain Drive",
        specNote: "Steel Helical Gearbox",
      },
      {
        id: "driver-bts7960",
        name: "BTS7960 43A High-Power H-Bridge Motor Driver Module",
        category: "Motor Driver & Shield",
        qty: 1,
        unitPrice: 490,
        role: "Heavy Duty Motor Current Handling",
        specNote: "Dual H-Bridge with current sense",
      },
      {
        id: "imu-mpu6050",
        name: "MPU-6050 3-Axis Gyroscope + 3-Axis Accelerometer Module",
        category: "Sensors & Modules",
        qty: 1,
        unitPrice: 145,
        role: "Inertial Odometry & Tilt Estimation",
        specNote: "Digital Motion Processor (DMP)",
      },
      {
        id: "esp32-node",
        name: "ESP32 DevKit WROOM-32 WiFi + BLE Dual-Core Board",
        category: "ESP Boards & Shields",
        qty: 1,
        unitPrice: 340,
        role: "Micro-ROS Real-Time Motor Controller Node",
        specNote: "Supports ROS2 serial micro-XRCE",
      },
    ],
  },
  {
    id: "iot-smart-vision-node",
    domain: "iot-robotics",
    title: "AI Vision & Wireless IoT Telemetry Node",
    badge: "Edge AI & IoT",
    badgeColor: "violet",
    difficulty: "Intermediate",
    buildTime: "3–4 Hours",
    powerSource: "5V USB-C / Li-Ion 18650",
    image: "/images/products/esp32-cam-wifi-bluetooth-module-with-ov2640-2mp-camera-ideal-for-face-recognition-iot-projects.png",
    description:
      "Compact Edge-AI surveillance & sensor hub with camera streaming, MQTT broker telemetry, and relay actuator control for robotics testing.",
    highlights: [
      "ESP32-CAM module with OV2640 2MP camera and microSD card slot",
      "Onboard flash LED for night vision inspection and object tracking",
      "5V Optocoupled relay module for switching payloads or robotic arms",
      "Web interface streaming live 30fps MJPEG video directly over local Wi-Fi",
    ],
    pinoutTips: [
      "Connect FTDI / USB-TTL programmer to ESP32-CAM with GPIO 0 grounded for flashing",
      "Supply dedicated 5V 2A power rail; ESP32-CAM brownouts occur if powered from weak USB hubs",
      "Keep antenna clear of metal plates to ensure maximum Wi-Fi video streaming range",
    ],
    catalogCategory: "ESP Boards & Shields",
    components: [
      {
        id: "esp32-cam-mod",
        name: "ESP32-CAM WiFi + Bluetooth Camera Module with OV2640",
        category: "ESP Boards & Shields",
        qty: 1,
        unitPrice: 480,
        role: "Wireless Video Streamer & Edge Classifier",
        specNote: "2MP Camera + Flash LED",
      },
      {
        id: "ftdi-programmer",
        name: "FT232RL USB to TTL Serial Adapter Module",
        category: "Accesories & Cables",
        qty: 1,
        unitPrice: 220,
        role: "Firmware Flashing & Serial Monitor Debug",
        specNote: "3.3V / 5V Jumper Selectable",
      },
      {
        id: "relay-5v-dual",
        name: "5V Dual Channel Relay Module with Optocoupler Isolation",
        category: "Sensors & Modules",
        qty: 1,
        unitPrice: 110,
        role: "Robotic Payload & Solenoid Control",
        specNote: "10A 250VAC Switching Capacity",
      },
      {
        id: "breadboard-full",
        name: "800 Point Solderless Breadboard – Full Size Prototyping Board",
        category: "Accesories & Cables",
        qty: 1,
        unitPrice: 74,
        role: "Rapid Prototyping Circuit Bus",
        specNote: "Full Size with Power Rails",
      },
    ],
  },
]

// ── 3D Printing Materials Data ────────────────────────────────────────────────

const PRINT_MATERIALS = [
  {
    id: "pla-plus",
    name: "PLA+ (High-Impact)",
    tag: "Most Popular",
    color: "emerald",
    desc: "Rigid, dimensionally accurate, ideal for drone arm spacers, camera hoods, sensor brackets.",
    infillRatePerGram: 4.5,
    properties: ["High Rigidity", "0.12mm–0.2mm Layer Resolution", "Biodegradable"],
  },
  {
    id: "petg",
    name: "PETG (Weather & UV Resistant)",
    tag: "High Durability",
    color: "sky",
    desc: "Impact resistant, waterproof, and heat tolerant. Perfect for rover bumper bars and outdoor UAVs.",
    infillRatePerGram: 6.0,
    properties: ["UV Resistant", "Waterproof", "High Impact Strength"],
  },
  {
    id: "abs",
    name: "ABS (High Heat)",
    tag: "Engineering Grade",
    color: "amber",
    desc: "Resistant to high motor heat and heavy mechanical vibrations. Ideal for motor mounts and gearboxes.",
    infillRatePerGram: 7.0,
    properties: ["Heat Tolerant (100°C)", "Acetone Smoothable", "High Toughness"],
  },
  {
    id: "resin",
    name: "Precision UV Resin",
    tag: "Micro Details",
    color: "purple",
    desc: "Ultra-fine surface finish with 0.05mm layer height. Best for miniature robotics gears and custom optics.",
    infillRatePerGram: 12.0,
    properties: ["0.05mm Precision", "Injection-Mold Smoothness", "Micro Mechanics"],
  },
]

// ── Main Component ────────────────────────────────────────────────────────────

export default function ProjectsHubPage() {
  const router = useRouter()
  const { items: catalogItems, setActiveCategory } = useCatalog()
  const { addItem, count: cartCount } = useCart()
  const triggerFlyToCart = useFlyToCartTrigger()

  // State
  const [activeDomain, setActiveDomain] = useState<ProjectDomain>("all")
  const [selectedBOMs, setSelectedBOMs] = useState<Record<string, Record<string, boolean>>>(() => {
    // Default all items to checked
    const initial: Record<string, Record<string, boolean>> = {}
    PROJECT_BLUEPRINTS.forEach((bp) => {
      initial[bp.id] = {}
      bp.components.forEach((c) => {
        initial[bp.id][c.id] = true
      })
    })
    return initial
  })
  const [expandedPinout, setExpandedPinout] = useState<Record<string, boolean>>({})
  const [addedToast, setAddedToast] = useState<string | null>(null)
  const [activeMediaModal, setActiveMediaModal] = useState<ProjectBlueprint | null>(null)

  // 3D Print Calculator State
  const [selectedMaterial, setSelectedMaterial] = useState("pla-plus")
  const [printWeightGrams, setPrintWeightGrams] = useState(65)
  const [printInfill, setPrintInfill] = useState(30)
  const [printColor, setPrintColor] = useState("Matte Carbon Black")
  const [customInquiryNote, setCustomInquiryNote] = useState("")

  // Filtered blueprints
  const filteredBlueprints = useMemo(() => {
    if (activeDomain === "all") return PROJECT_BLUEPRINTS
    if (activeDomain === "3d-printing") return []
    return PROJECT_BLUEPRINTS.filter((bp) => bp.domain === activeDomain)
  }, [activeDomain])

  // Toggle item in BOM
  const toggleBOMItem = (blueprintId: string, itemId: string) => {
    setSelectedBOMs((prev) => ({
      ...prev,
      [blueprintId]: {
        ...prev[blueprintId],
        [itemId]: !prev[blueprintId]?.[itemId],
      },
    }))
  }

  const BOM_CATALOG_TERMS: Record<string, { terms: string[]; categories?: string[] }> = {
    "fc-f405": { terms: ["APM 2.8 Flight Controller", "Pixhawk 2.4.8"], categories: ["Quadcopter & Drones"] },
    "esc-4in1-35a": { terms: ["35A V2.1 2-5S 4-in-1 Brushless ESC", "30A Simonk ESC"], categories: ["Quadcopter & Drones"] },
    "motor-2205": { terms: ["920KV 2212 BLDC Motor", "1000KV BLDC Brushless Motor"], categories: ["Quadcopter & Drones"] },
    "props-5045": { terms: ["10x4.5 Quadcopter Propeller Set"], categories: ["Quadcopter & Drones"] },
    "vtx-fpv-58": { terms: ["5.8GHz FPV VTX Video Transmitter", "FPV Video Transmitter"], categories: ["Quadcopter & Drones"] },
    "xt60-pigtail": { terms: ["XT60 Connector Set"], categories: ["Power Supply & Converters"] },
    "chassis-4wd": { terms: ["4WD Robot Chassis Kit"], categories: ["Robotic Kits"] },
    "driver-l298n": { terms: ["L298N Dual H-Bridge Motor Driver Module"], categories: ["Motor Driver & Shield"] },
    "mcu-esp32": { terms: ["ESP32 WROOM DEVIKIT V1 30 Pins"], categories: ["ESP Boards & Shields"] },
    "sensor-ultrasonic": { terms: ["HC-SR04 Ultrasonic sensor"], categories: ["Sensors & Modules"] },
    "servo-sg90": { terms: ["TowerPro SG90 180 Servo Motor"], categories: ["Motors & Actuators"] },
    "jumper-wires": { terms: ["Male to Female Jumper Wires - 40 PCS"], categories: ["Accesories & Cables"] },
    "sensor-lidar": { terms: ["VL53L0X Time-of-Flight (ToF) Laser Distance Sensor"], categories: ["Sensors & Modules"] },
    "motor-metal-geared": { terms: ["N20 Gear Motor 300RPM", "BO Motor 300 RPM"], categories: ["Motors & Actuators"] },
    "driver-bts7960": { terms: ["TB6612FNG Ultra Small Dual DC Motor Driver", "L298N Dual H-Bridge"], categories: ["Motor Driver & Shield"] },
    "imu-mpu6050": { terms: ["MPU 6050 6 axis Accelerometer & Gyroscope"], categories: ["Sensors & Modules"] },
    "esp32-node": { terms: ["ESP32 WROOM DEVIKIT V1 30 Pins"], categories: ["ESP Boards & Shields"] },
    "esp32-cam-mod": { terms: ["ESP32-CAM WiFi Bluetooth Module with OV2640"], categories: ["ESP Boards & Shields"] },
    "ftdi-programmer": { terms: ["FT232RL to UART TTL Converter"], categories: ["Sensors & Modules"] },
    "relay-5v-dual": { terms: ["2 Channel 5V Relay Module"], categories: ["Relays"] },
    "breadboard-full": { terms: ["800 Point Solderless Breadboard"], categories: ["Accesories & Cables"] },
  }

  const SIMULATOR_PRESET_FOR_BLUEPRINT: Record<string, string> = {
    "fpv-freestyle-quad": "fpv-drone",
    "autonomous-obstacle-rover": "autonomous-rover",
    "slam-lidar-navigation-ugv": "autonomous-rover",
    "iot-smart-vision-node": "smart-garden",
  }

  const resolveBomCatalogProduct = (c: BOMItem): Product | null => {
    const hint = BOM_CATALOG_TERMS[c.id]
    return resolveCatalogProduct(
      catalogItems,
      hint ? hint.terms : [c.name],
      hint?.categories || [c.category]
    )
  }

  // Calculate blueprint subtotal based on verified catalog prices for checked & available items
  const getBlueprintTotal = (bp: ProjectBlueprint) => {
    const checks = selectedBOMs[bp.id] || {}
    return bp.components
      .filter((c) => checks[c.id] !== false)
      .reduce((sum, c) => {
        const matched = resolveBomCatalogProduct(c)
        return matched ? sum + matched.price * c.qty : sum
      }, 0)
  }

  // Add all selected verified catalog BOM parts to cart
  const handleAddBOMToCart = (bp: ProjectBlueprint, button: HTMLElement, goToCheckout = false) => {
    const checks = selectedBOMs[bp.id] || {}
    const itemsToAdd = bp.components.filter((c) => checks[c.id] !== false)

    let addedCount = 0
    let firstImage: string | undefined
    let customQuoteCount = 0
    itemsToAdd.forEach((c) => {
      const match = resolveBomCatalogProduct(c)
      if (!match) {
        customQuoteCount += 1
        return
      }
      addItem(match, c.qty)
      addedCount += c.qty
      firstImage ??= match.image
    })

    if (addedCount === 0) {
      setAddedToast(
        customQuoteCount > 0
          ? "Selected parts require custom quoting via WhatsApp (not in online cart stock)."
          : "No matching catalog items selected."
      )
      setTimeout(() => setAddedToast(null), 3500)
      return
    }

    triggerFlyToCart(button, firstImage, null, addedCount)
    if (goToCheckout) {
      router.push("/cart")
      return
    }

    const customNote =
      customQuoteCount > 0 ? ` (${customQuoteCount} custom-source part skipped — quote via WhatsApp)` : ""
    setAddedToast(`Added ${addedCount} verified catalog parts for "${bp.title}" to cart!${customNote}`)
    setTimeout(() => setAddedToast(null), 4000)
  }

  // Filter main store catalog
  const handleBrowseCatalogCategory = (category: string) => {
    setActiveCategory(category)
    router.push(`/?category=${encodeURIComponent(category)}#catalog-section`)
  }

  // Build WhatsApp URL with selected BOM items
  const handleBuildWhatsAppBOM = (bp: ProjectBlueprint) => {
    const checks = selectedBOMs[bp.id] || {}
    const activeComponents = bp.components
      .filter((c) => checks[c.id] !== false)
      .map((c) => `${c.name} (Qty: ${c.qty})`)

    if (bp.domain === "drones") {
      return buildDroneInquiryUrl({
        parts: activeComponents,
        note: `Project: ${bp.title}`,
      })
    }
    return buildRoverInquiryUrl({
      parts: activeComponents,
      note: `Project: ${bp.title}`,
    })
  }

  // Estimated 3D print price
  const estimatedPrintCost = useMemo(() => {
    const mat = PRINT_MATERIALS.find((m) => m.id === selectedMaterial)
    const baseRate = mat ? mat.infillRatePerGram : 5.0
    const infillMultiplier = 1 + (printInfill - 20) * 0.008
    const rawCost = printWeightGrams * baseRate * infillMultiplier
    return Math.max(150, Math.round(rawCost))
  }, [selectedMaterial, printWeightGrams, printInfill])

  return (
    <div className="min-h-screen bg-[oklch(0.11_0.02_155)] text-foreground selection:bg-emerald-500 selection:text-black">
      {/* ── Background Subtle Glow Gradients ─────────────────────────────────── */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px]" />
        <div className="absolute top-1/3 -right-20 h-96 w-96 rounded-full bg-sky-500/10 blur-[140px]" />
        <div className="absolute bottom-20 left-1/3 h-80 w-80 rounded-full bg-purple-500/10 blur-[130px]" />
      </div>

      {/* ── Toast Notification ────────────────────────────────────────────── */}
      {addedToast && (
        <div className="fixed top-20 right-4 sm:right-6 z-50 flex items-center gap-2.5 rounded-2xl border border-emerald-500/40 bg-zinc-900/95 px-4 py-3 text-sm font-semibold text-emerald-400 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-3 duration-300">
          <CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
          <span>{addedToast}</span>
          <Link
            href="/cart"
            className="ml-2 rounded-lg bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30"
          >
            View Cart ({cartCount})
          </Link>
        </div>
      )}

      {/* ── Main Container ─────────────────────────────────────────────────── */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Breadcrumb */}
        <nav className="mb-6 flex items-center gap-2 text-xs text-muted-foreground">
          <Link href="/" className="hover:text-foreground transition-colors">
            Home
          </Link>
          <span>/</span>
          <span className="font-semibold text-emerald-400">Projects &amp; Prototyping</span>
        </nav>

        {/* ── Hero Header ─────────────────────────────────────────────────── */}
        <div className="mb-10 rounded-3xl border border-border/80 bg-gradient-to-br from-zinc-900/90 via-zinc-950/80 to-black p-6 sm:p-10 shadow-2xl backdrop-blur-md">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-bold text-emerald-400 mb-4 shadow-sm">
                <Sparkles className="size-3.5" />
                <span>HARDWARE PROJECT STUDIO · DRONES · ROVERS · 3D PRINTING</span>
              </div>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight">
                Build Production-Grade <br />
                <span className="bg-gradient-to-r from-emerald-400 via-sky-400 to-purple-400 bg-clip-text text-transparent">
                  Drones, Autonomous Rovers &amp; 3D Parts
                </span>
              </h1>
              <p className="mt-4 text-sm sm:text-base text-zinc-300 leading-relaxed">
                Step-by-step engineering blueprints, exact Bills of Materials (BOM), one-click cart ordering,
                and instant WhatsApp technical guidance. All robotics components{" "}
                <strong className="text-emerald-400 font-semibold">delivered in minutes</strong> across Chennai for your hackathons, college labs, and hardware prototypes.
              </p>

              {/* Fast Feature Badges */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300">
                  <Zap className="size-3.5 fill-emerald-400 text-emerald-400" />
                  <span>Delivered in Minutes (Chennai)</span>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300">
                  <Plane className="size-3.5 text-sky-400" />
                  <span>380+ Drone Flight SKUs</span>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card/60 px-3 py-1.5 text-xs font-medium text-zinc-300">
                  <Bot className="size-3.5 text-emerald-400" />
                  <span>890+ Rover &amp; Motor Parts</span>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/10 px-3 py-1.5 text-xs font-medium text-purple-300">
                  <Printer className="size-3.5 text-purple-400" />
                  <span>On-Demand Rapid 3D Lab</span>
                </div>
              </div>
            </div>

            {/* Quick Action Box */}
            <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-md lg:w-72 shrink-0">
              <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
                Need Fast Prototyping Support?
              </span>
              <p className="text-xs text-zinc-400">
                Connect with Go RoBo hardware engineers for custom BOM generation or rapid quote validation.
              </p>
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  "Hi Go RoBo, I need hardware recommendations and parts list for my robotics project.",
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs font-bold text-black transition-all shadow-md cursor-pointer"
              >
                <span>WhatsApp Hardware Engineer</span>
                <ExternalLink className="size-3.5" />
              </a>
              <a
                href={build3DPrintingInquiryUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-purple-500/40 bg-purple-500/15 hover:bg-purple-500/25 px-4 py-2.5 text-xs font-semibold text-purple-300 transition-all cursor-pointer"
              >
                <Printer className="size-3.5 text-purple-400" />
                <span>Request 3D Slicing Quote</span>
              </a>
            </div>
          </div>
        </div>

        {/* ── Domain Navigation Tabs ────────────────────────────────────────── */}
        <div className="mb-10 flex flex-wrap items-center gap-2 border-b border-border/80 pb-4">
          <button
            type="button"
            onClick={() => setActiveDomain("all")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeDomain === "all"
                ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/20"
                : "border border-border bg-card/60 text-muted-foreground hover:bg-card hover:text-foreground"
            }`}
          >
            <Sparkles className="size-4" />
            <span>All Projects &amp; Hardware</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDomain("drones")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeDomain === "drones"
                ? "bg-sky-500 text-black shadow-lg shadow-sky-500/20"
                : "border border-border bg-card/60 text-muted-foreground hover:bg-card hover:text-foreground"
            }`}
          >
            <Plane className="size-4 text-sky-400" />
            <span>Drones &amp; UAVs</span>
            <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-mono">380+ SKUs</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDomain("rovers")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeDomain === "rovers"
                ? "bg-emerald-500 text-black shadow-lg shadow-emerald-500/20"
                : "border border-border bg-card/60 text-muted-foreground hover:bg-card hover:text-foreground"
            }`}
          >
            <Bot className="size-4 text-emerald-400" />
            <span>Autonomous Rovers</span>
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-mono">890+ Parts</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDomain("3d-printing")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeDomain === "3d-printing"
                ? "bg-purple-500 text-black shadow-lg shadow-purple-500/20"
                : "border border-border bg-card/60 text-muted-foreground hover:bg-card hover:text-foreground"
            }`}
          >
            <Printer className="size-4 text-purple-400" />
            <span>3D Printing Prototyping</span>
            <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-mono">Custom CAD</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDomain("iot-robotics")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeDomain === "iot-robotics"
                ? "bg-violet-500 text-black shadow-lg shadow-violet-500/20"
                : "border border-border bg-card/60 text-muted-foreground hover:bg-card hover:text-foreground"
            }`}
          >
            <Cpu className="size-4 text-violet-400" />
            <span>Edge AI &amp; IoT Nodes</span>
          </button>
        </div>

        {/* ── 3D Printing Prototyping Section (Shown if 3d-printing or all) ─── */}
        {(activeDomain === "all" || activeDomain === "3d-printing") && (
          <section className="mb-14 rounded-3xl border border-purple-500/30 bg-gradient-to-br from-purple-950/20 via-zinc-950 to-black p-6 sm:p-8 shadow-xl">
            <div className="flex flex-col lg:flex-row items-start justify-between gap-8">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-0.5 text-xs font-bold text-purple-400 mb-3">
                  <Printer className="size-3.5" />
                  <span>ON-DEMAND RAPID FABRICATION</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                  Custom 3D Printing &amp; Structural Enclosures
                </h2>
                <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                  Upload your STL, OBJ, or STEP files. We fabricate custom drone arm brackets, rover motor mounts,
                  sensor holders, and waterproof enclosures in Chennai with turnaround in hours.
                </p>

                {/* Materials Grid */}
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {PRINT_MATERIALS.map((mat) => (
                    <div
                      key={mat.id}
                      onClick={() => setSelectedMaterial(mat.id)}
                      className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                        selectedMaterial === mat.id
                          ? "border-purple-400 bg-purple-500/15 shadow-md shadow-purple-500/10"
                          : "border-border/60 bg-zinc-900/60 hover:border-purple-500/40"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-sm text-white">{mat.name}</span>
                        <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-semibold text-purple-300">
                          {mat.tag}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400">{mat.desc}</p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {mat.properties.map((p) => (
                          <span
                            key={p}
                            className="rounded-md bg-black/40 border border-white/5 px-1.5 py-0.5 text-[9px] font-mono text-zinc-400"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Slicing Quote Estimator */}
              <div className="w-full lg:w-96 rounded-2xl border border-purple-500/40 bg-zinc-900/80 p-6 backdrop-blur-md shrink-0">
                <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                  <span className="text-xs font-bold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Sliders className="size-3.5" />
                    Instant Slicing Quote
                  </span>
                  <span className="font-mono text-sm font-extrabold text-emerald-400">
                    Est: {formatINR(estimatedPrintCost)}
                  </span>
                </div>

                <div className="space-y-4 text-xs">
                  <div>
                    <div className="flex justify-between text-zinc-300 mb-1">
                      <span>Estimated Weight (Grams):</span>
                      <span className="font-mono font-bold text-purple-300">{printWeightGrams}g</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Estimated weight in grams"
                      min={10}
                      max={400}
                      step={5}
                      value={printWeightGrams}
                      onChange={(e) => setPrintWeightGrams(Number(e.target.value))}
                      className="w-full accent-purple-500 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-zinc-300 mb-1">
                      <span>Infill Density:</span>
                      <span className="font-mono font-bold text-purple-300">{printInfill}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Infill density in percent"
                      min={15}
                      max={100}
                      step={5}
                      value={printInfill}
                      onChange={(e) => setPrintInfill(Number(e.target.value))}
                      className="w-full accent-purple-500 cursor-pointer"
                    />
                  </div>

                  <div>
                    <label htmlFor="print-color" className="block text-zinc-300 mb-1">Color / Finish:</label>
                    <select
                      id="print-color"
                      value={printColor}
                      onChange={(e) => setPrintColor(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-xs text-white outline-none focus:border-purple-400"
                    >
                      <option value="Matte Carbon Black">Matte Carbon Black</option>
                      <option value="Signal Cyber Orange">Signal Cyber Orange</option>
                      <option value="Neon Lime Green">Neon Lime Green</option>
                      <option value="Gloss Pure White">Gloss Pure White</option>
                      <option value="Transparent Clear">Transparent Clear</option>
                    </select>
                  </div>

                  <a
                    href={build3DPrintingInquiryUrl({
                      material: PRINT_MATERIALS.find((m) => m.id === selectedMaterial)?.name,
                      project: `Estimated ${printWeightGrams}g @ ${printInfill}% infill (${printColor})`,
                      note: `Quote Est: ${formatINR(estimatedPrintCost)}. Please slice my CAD model.`,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-purple-500 hover:bg-purple-400 py-3 text-xs font-bold text-black transition-all shadow-md cursor-pointer"
                  >
                    <span>Send STL File to WhatsApp</span>
                    <ArrowRight className="size-3.5" />
                  </a>

                  <p className="text-[11px] text-center text-zinc-500">
                    Average printing lead time: 3–6 hours in Chennai. Pickup or hyper-local express delivery available.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ── Blueprints Cards Grid ─────────────────────────────────────────── */}
        {filteredBlueprints.length > 0 && (
          <div className="space-y-10">
            {filteredBlueprints.map((bp) => {
              const currentTotal = getBlueprintTotal(bp)
              const checks = selectedBOMs[bp.id] || {}
              const isPinoutOpen = !!expandedPinout[bp.id]

              return (
                <div
                  key={bp.id}
                  className="rounded-3xl border border-border/80 bg-gradient-to-b from-zinc-900/90 via-zinc-950 to-black p-6 sm:p-8 shadow-2xl backdrop-blur-md"
                >
                  {/* Card Header */}
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6 border-b border-border/60 pb-6">
                    <div className="max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2 mb-2.5">
                        <span
                          className={`rounded-full px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                            bp.badgeColor === "sky"
                              ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                              : bp.badgeColor === "emerald"
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                              : bp.badgeColor === "amber"
                              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                              : "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                          }`}
                        >
                          {bp.badge}
                        </span>
                        <span className="rounded-full bg-zinc-800 border border-zinc-700 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                          {bp.difficulty}
                        </span>
                        <span className="rounded-full bg-zinc-800 border border-zinc-700 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300 flex items-center gap-1">
                          <Clock className="size-3 text-zinc-400" />
                          {bp.buildTime}
                        </span>
                        <span className="rounded-full bg-zinc-800 border border-zinc-700 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300 flex items-center gap-1">
                          <Zap className="size-3 text-amber-400" />
                          {bp.powerSource}
                        </span>
                      </div>

                      <h3 className="text-2xl sm:text-3xl font-extrabold text-white">{bp.title}</h3>
                      <p className="mt-2 text-xs sm:text-sm text-zinc-300 leading-relaxed">{bp.description}</p>

                      {/* Specs Highlights */}
                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-300">
                        {bp.highlights.map((h, idx) => (
                          <div key={idx} className="flex items-start gap-2">
                            <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{h}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Price & Primary Action Box */}
                    <div className="flex flex-col sm:items-end justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 lg:w-72 shrink-0">
                      <div>
                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">
                          Selected BOM Kit Price:
                        </span>
                        <span className="font-mono text-2xl font-black text-emerald-400">
                          {formatINR(currentTotal)}
                        </span>
                        <span className="text-[10px] text-zinc-400 block mt-0.5">
                          ⚡ Instant Dispatch · Chennai Express
                        </span>
                      </div>

                      <div className="w-full space-y-2">
                        <button
                          type="button"
                          onClick={(e) => handleAddBOMToCart(bp, e.currentTarget, true)}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 px-4 text-xs font-black text-black transition-all shadow-md cursor-pointer"
                        >
                          <Zap className="size-4" />
                          <span>Buy Kit Now</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => handleAddBOMToCart(bp, e.currentTarget)}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 py-2 px-4 text-xs font-bold text-emerald-300 transition-all cursor-pointer"
                        >
                          <ShoppingCart className="size-4" />
                          <span>Add Kit to Cart</span>
                        </button>

                        <Link
                          href={`/simulator?preset=${encodeURIComponent(
                            SIMULATOR_PRESET_FOR_BLUEPRINT[bp.id] || "autonomous-rover"
                          )}`}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 py-2 px-4 text-xs font-bold text-cyan-300 transition-all cursor-pointer"
                        >
                          <Sliders className="size-3.5" />
                          <span>Simulate &amp; Customize Parts</span>
                        </Link>

                        <a
                          href={handleBuildWhatsAppBOM(bp)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-2 px-4 text-xs font-semibold text-white transition-all cursor-pointer"
                        >
                          <span>WhatsApp Tech BOM</span>
                          <ExternalLink className="size-3.5 text-emerald-400" />
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* ── 3D Blueprint & Video Transition Media Banner ─────────── */}
                  <div className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-zinc-950 relative group shadow-lg">
                    <div className="relative aspect-[21/9] sm:aspect-[24/8] w-full overflow-hidden">
                      <img
                        src={bp.image}
                        alt={bp.title}
                        className="size-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-transparent" />

                      <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="flex items-center gap-1.5 rounded-full bg-black/80 border border-emerald-500/40 px-3 py-1 text-xs font-mono font-bold text-emerald-400 backdrop-blur-md">
                            <Sparkles className="size-3.5" />
                            <span>3D Hardware Blueprint</span>
                          </span>
                          <span className="hidden sm:inline-block text-[11px] text-zinc-300 font-mono">
                            High-Craft Motion Assembly View
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setActiveMediaModal(bp)}
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-black transition-all shadow-lg cursor-pointer hover:scale-105"
                        >
                          <Film className="size-3.5" />
                          <span>Watch Assembly / 3D CAD</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* ── Bill of Materials (BOM) Interactive Table ──────────── */}
                  <div className="mt-6">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                        <Wrench className="size-3.5 text-emerald-400" />
                        Bill of Materials Checklist ({bp.components.length} Items)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleBrowseCatalogCategory(bp.catalogCategory)}
                        className="text-xs font-semibold text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>Filter &quot;{bp.catalogCategory}&quot; in Store</span>
                        <ArrowRight className="size-3" />
                      </button>
                    </div>
                    {/* Market Pricing Notice */}
                    <div className="mb-3 flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2 text-[11px] text-amber-300">
                      <Info className="size-3.5 shrink-0 text-amber-400" />
                      <span>
                        <strong>Pricing Notice:</strong> Due to global semiconductor availability and manufacturer updates, prices for <strong>microcontrollers, motors, and sensors</strong> might vary slightly upon dispatch.
                      </span>
                    </div>

                    <div className="overflow-x-auto rounded-2xl border border-border/60 bg-black/40">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-border/60 bg-white/5 text-[11px] font-bold text-zinc-400 uppercase">
                          <tr>
                            <th className="py-2.5 px-4 w-10 text-center">Include</th>
                            <th className="py-2.5 px-4">Component &amp; Role</th>
                            <th className="py-2.5 px-4">Category</th>
                            <th className="py-2.5 px-4 text-center">Qty</th>
                            <th className="py-2.5 px-4 text-right">Unit Price</th>
                            <th className="py-2.5 px-4 text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {bp.components.map((c) => {
                            const isChecked = checks[c.id] !== false
                            const catalogMatch = resolveBomCatalogProduct(c)
                            const effectivePrice = catalogMatch ? catalogMatch.price : c.unitPrice
                            return (
                              <tr
                                key={c.id}
                                className={`transition-colors hover:bg-white/5 ${
                                  !isChecked || !catalogMatch ? "opacity-55 bg-zinc-950/40" : ""
                                }`}
                              >
                                <td className="py-2.5 px-4 text-center">
                                  <input
                                    type="checkbox"
                                    aria-label={`Include ${catalogMatch ? catalogMatch.name : c.name}`}
                                    checked={isChecked && Boolean(catalogMatch)}
                                    disabled={!catalogMatch}
                                    onChange={() => toggleBOMItem(bp.id, c.id)}
                                    className="size-4 rounded accent-emerald-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                                  />
                                </td>
                                <td className="py-2.5 px-4">
                                  <div className="flex flex-wrap items-center gap-2 font-bold text-white">
                                    <span>{catalogMatch ? catalogMatch.name : c.name}</span>
                                    {!catalogMatch && (
                                      <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                        Custom Quote / Unavailable
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-zinc-400">
                                    {c.role}{" "}
                                    {c.specNote && (
                                      <span className="font-mono text-zinc-500">· {c.specNote}</span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-4 text-zinc-400">
                                  {catalogMatch ? catalogMatch.category : c.category}
                                </td>
                                <td className="py-2.5 px-4 text-center font-mono font-bold text-white">
                                  {c.qty}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-zinc-300">
                                  {catalogMatch ? formatINR(effectivePrice) : `Est. ${formatINR(effectivePrice)}`}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-400">
                                  {catalogMatch ? formatINR(effectivePrice * c.qty) : "Quote Only"}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* ── Expandable Pinout & Wiring Tips ───────────────────── */}
                  <div className="mt-5 border-t border-border/40 pt-4">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPinout((prev) => ({
                          ...prev,
                          [bp.id]: !prev[bp.id],
                        }))
                      }
                      className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                      <FileCode className="size-3.5 text-sky-400" />
                      <span>{isPinoutOpen ? "Hide" : "View"} Hardware Wiring &amp; Pinout Quick Tips</span>
                      {isPinoutOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                    </button>

                    {isPinoutOpen && (
                      <div className="mt-3 rounded-2xl border border-white/10 bg-black/60 p-4 space-y-2 text-xs text-zinc-300 font-mono">
                        {bp.pinoutTips.map((tip, idx) => (
                          <div key={idx} className="flex items-start gap-2">
                            <span className="text-emerald-400 select-none">[{idx + 1}]</span>
                            <span>{tip}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* ── Custom Project Request / Final Year Engineering Assistance ─────── */}
        <div className="mt-14 rounded-3xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/20 via-zinc-950 to-black p-6 sm:p-10 shadow-xl">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-8">
            <div className="max-w-2xl">
              <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                Custom Hardware Prototyping
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-2">
                Building a Custom Competition or Final Year Project?
              </h2>
              <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                Whether you are competing in Robocon, Smart India Hackathon, or developing an industrial robotics proof-of-concept,
                our engineering lab helps you select the right sensors, motor drivers, and compute boards with instant stock availability in Chennai.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-zinc-400 font-mono">
                <span>📞 Direct Engineer Line: {CONTACT_PHONE}</span>
                <span>✉️ Email: {CONTACT_EMAIL}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
              <Link
                href="/estimate"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/15 hover:bg-violet-500/25 px-5 py-3 text-xs font-bold text-violet-300 transition-all cursor-pointer"
              >
                <Cpu className="size-4" />
                <span>Launch AI Hardware Estimator</span>
              </Link>

              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  "Hi Go RoBo, I am planning a custom hardware/robotics project. Can you review my requirements and recommend the components list?",
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-3 text-xs font-bold text-black transition-all shadow-md cursor-pointer"
              >
                <Send className="size-4" />
                <span>Chat on WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </main>

      {/* ── Active 3D Blueprint & Video Viewport Modal ─────────────── */}
      {activeMediaModal && (
        <VideoMotionModal
          isOpen={!!activeMediaModal}
          onClose={() => setActiveMediaModal(null)}
          title={activeMediaModal.title}
          subtitle={`${activeMediaModal.badge} · ${activeMediaModal.buildTime}`}
          posterSrc={activeMediaModal.image}
          motionScene={activeMediaModal.motionScene}
          description={activeMediaModal.description}
          tags={[activeMediaModal.difficulty, activeMediaModal.powerSource, activeMediaModal.catalogCategory]}
        />
      )}
    </div>
  )
}

