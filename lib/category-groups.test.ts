import { describe, expect, it } from "vitest"
import { groupCategories, groupOf } from "@/lib/category-groups"

/** Every category name in the live shop on 30 December 2026. */
const LIVE_CATEGORIES = [
  "(ESC) Drone Speed Controller",
  "1 Cell Li-Ion Battery Pack (3.6V~4.2V)",
  "3D Printers & Parts",
  "3D Printers Kit",
  "ARM Microcontroller Boards",
  "AVR Microcontroller Board",
  "Accesories & Cables",
  "Acoustic Emission Sensors",
  "Advance Development Boards",
  "Ai-Thinker Dev. Boards & Modules",
  "Arduino Boards",
  "Arduino Compatible Boards & Accessories",
  "Audio Amplifier Module",
  "Barcode Scanners",
  "Batteries & Power",
  "Battery Capacity and Voltage Meter",
  "Battery Management System (BMS)",
  "Battery Protection Board",
  "Best Prices",
  "Bluetooth and NRF Modules",
  "Boards Compatible with Arduino",
  "Bosch Engineering Tools",
  "Breadboard and Zero PCBs",
  "Cameras",
  "Color Sensors",
  "Combo Products",
  "DC Pumps and Accessories",
  "Development Boards",
  "Digital Measuring Devices",
  "Displacement Sensors",
  "Display Board & LED",
  "Drone Accessories",
  "Drone Frame and Parts",
  "Drone GPS GNSS Modules and Antennas",
  "Drone Gimbal and Accessories",
  "Drone Kit",
  "Drone Propellers",
  "ECG EMG and Heart Rate Sensors",
  "ESP Boards & Shields",
  "Ebike Kits",
  "Educational Robot Kits and Accessories",
  "Electronic Components",
  "Electronic Modules & Displays",
  "Electronic Switches/Keypads Modules",
  "Espressif Dev. Boards and Modules",
  "FPGA Development Boards",
  "FPV Camera Filters and Lenses",
  "FPV Cameras",
  "FPV Goggles",
  "FPV and Telemetry Transmitter-Receivers",
  "Fiber Optic Sensor",
  "Fingerprint Sensors",
  "Flight Controller & Accessories",
  "Flow Sensors",
  "Force and Flex Film Sensors",
  "GSM GPRS and GNSS Modules",
  "GSM and RF Antenna",
  "Gas Sensors",
  "Glue Gun and Sticks",
  "Hall Sensor",
  "Hook up Wire Kits",
  "Humanoid and Biped Robot Kits",
  "Humidity Sensors",
  "IMU, Accelerometer, Magnetometer and Gyroscope",
  "IR and RF Transmitters and Receivers",
  "Industrial Robotic Arm Kits",
  "IoT Development Boards",
  "IoT WIFI Smart Switches",
  "IoT and Wireless Modules",
  "LIDAR Sensors",
  "LORA Module",
  "Level Sensors",
  "Linear Actuators",
  "Linear Motion Bearings",
  "Load Sensor",
  "Mechanical Parts, Measurement & Workbench Tools",
  "Motor Couplings",
  "Motor Driver & Shield",
  "Motor Mounting Brackets",
  "Motors & Actuators",
  "Motors Accessories",
  "Multi-Brand Single Board Computer Board",
  "Multi-Brands Drone Motors",
  "Other ESP WIFI Modules",
  "PIR / IR and Optical Sensor",
  "Photoelectric Sensor",
  "Plastic Gears",
  "Position Sensors",
  "Power Supply & Converters",
  "Pressure Sensors",
  "Pressure Transducers and Transmitters",
  "Pro-Range Drone Kits",
  "Pro-Range Drone Motors",
  "Proximity Sensor",
  "Quadcopter & Drones",
  "RADAR Sensors",
  "RISC-V Core Development Boards",
  "Relays",
  "Resistor & Capacitors",
  "Resistors",
  "Robot Chassis",
  "Robotic Kits",
  "Robotics & DIY Kits",
  "Rotary Encoder",
  "STM32",
  "Safety Laser Scanner Sensors",
  "Safety Light Curtains Sensor",
  "Sensor Modules",
  "Sensors & Modules",
  "Shield for Arduino",
  "Signal Generator Module & Oscilloscopes",
  "Smart IOT Sensors",
  "Solenoids and Electromagnets",
  "Speed Sensors",
  "TFT LCD Displays",
  "Teensy Board",
  "Temperature and Humidity Sensor",
  "Thermoelectric Peltier Elements",
  "Torque Sensors",
  "Transistors & IC",
  "USB Interface Module",
  "Ultrasonic Sensors and Modules",
  "Vibration Sensors",
  "Vibration and Motion Sensor",
  "Water / Liquid Cooling Plate",
  "WiFi Routers and Network Adapters",
  "xBee Zigbee modules",
]

const items = (names: string[]) => names.map((category) => ({ category }))

describe("category groups for the menu", () => {
  it("puts every live category in the menu exactly once", () => {
    const listed = groupCategories(items(LIVE_CATEGORIES)).flatMap((g) => g.categories.map((c) => c.name))
    expect([...listed].sort()).toEqual([...LIVE_CATEGORIES].sort())
  })

  it("finds a real heading for every live category except the two mixed ones", () => {
    expect(LIVE_CATEGORIES.filter((name) => groupOf(name) === "More")).toEqual(["Best Prices", "Combo Products"])
  })

  it.each([
    ["Gas Sensors", "Sensors"],
    ["LIDAR Sensors", "Sensors"],
    ["Rotary Encoder", "Sensors"],
    ["Smart IOT Sensors", "Sensors"],
    ["Multi-Brands Drone Motors", "Drones & FPV"],
    ["(ESC) Drone Speed Controller", "Drones & FPV"],
    ["FPV Cameras", "Drones & FPV"],
    ["Drone GPS GNSS Modules and Antennas", "Drones & FPV"],
    ["IoT Development Boards", "Boards"],
    ["Shield for Arduino", "Boards"],
    ["STM32", "Boards"],
    ["Other ESP WIFI Modules", "Wireless & IoT"],
    ["IR and RF Transmitters and Receivers", "Wireless & IoT"],
    ["Motors & Actuators", "Motors & Motion"],
    ["Motor Driver & Shield", "Motors & Motion"],
    ["Industrial Robotic Arm Kits", "Robots & Kits"],
    ["Battery Protection Board", "Power & Batteries"],
    ["Battery Capacity and Voltage Meter", "Power & Batteries"],
    ["Relays", "Electronic Parts & Displays"],
    ["TFT LCD Displays", "Electronic Parts & Displays"],
    ["3D Printers Kit", "Tools & 3D Printing"],
  ])("puts %s under %s", (name, group) => {
    expect(groupOf(name)).toBe(group)
  })

  it("gives a category that staff add later a heading, and never loses one it cannot place", () => {
    expect(groupOf("Soil Moisture Sensors")).toBe("Sensors")
    expect(groupOf("Garden Gnomes")).toBe("More")
    expect(groupCategories(items(["Garden Gnomes"])).find((g) => g.title === "More")?.categories).toEqual([
      { name: "Garden Gnomes", count: 1 },
    ])
  })

  it("counts products per category and per heading, in A to Z order", () => {
    const sensors = groupCategories(items(["Level Sensors", "Gas Sensors", "Level Sensors", "Relays", ""])).find(
      (g) => g.title === "Sensors",
    )
    expect(sensors).toEqual({
      title: "Sensors",
      count: 3,
      categories: [
        { name: "Gas Sensors", count: 1 },
        { name: "Level Sensors", count: 2 },
      ],
    })
  })

  it("always returns the headings in the same order, so the menu does not move while products load", () => {
    const titles = (names: string[]) => groupCategories(items(names)).map((g) => g.title)
    expect(titles([])).toEqual(titles(LIVE_CATEGORIES))
  })
})
