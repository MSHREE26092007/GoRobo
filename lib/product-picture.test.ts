import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { clipOf, DRAWINGS, drawingOf, isDrawing, isUploaded, ownPicture, photosFirst } from "@/lib/product-picture"
import { mapDbProductToProduct } from "@/lib/products-db"
import { products } from "@/lib/products"

const ROOT = join(__dirname, "..")
const PUBLIC = join(ROOT, "public")
const OTHER_SHOP = "https://robu-prod-media.s3.ap-south-1.amazonaws.com/uploads/2023/11/30-1.jpg"

describe("a product's picture", () => {
  const esc = { name: "30A Blheli ESC", category: "(ESC) Drone Speed Controller" }

  it("is never another shop's photo", () => {
    for (const image of [OTHER_SHOP, "https://example.com/a.jpg", "//example.com/a.jpg", "http://robu.in/a.png"]) {
      expect(ownPicture({ ...esc, image }), image).toBe("/images/parts/esc.webp")
    }
  })

  it("is a drawing when there is no photo", () => {
    for (const image of [undefined, null, "", "/images/products/_placeholder.svg", "/images/place-holder-img.png"]) {
      expect(ownPicture({ ...esc, image })).toBe("/images/parts/esc.webp")
    }
  })

  it("stays the shop's own photo when there is one", () => {
    for (const image of ["/images/products/esc.png", "https://abc.supabase.co/storage/v1/object/public/parts/esc.jpg", "/images/parts/esc.svg"]) {
      expect(ownPicture({ ...esc, image })).toBe(image)
    }
  })

  it("is worked out where products leave the database and in the bundled list", () => {
    expect(mapDbProductToProduct({ id: 1, ...esc, image: OTHER_SHOP }).image).toBe("/images/parts/esc.webp")
    expect(products.filter((p) => p.image.includes("_placeholder"))).toEqual([])
  })

  it("can be told apart from a photo, also in a cart saved when it was still a line drawing", () => {
    expect(isDrawing("/images/parts/esc.webp")).toBe(true)
    expect(isDrawing("/images/parts/esc.svg")).toBe(true)
    expect(isDrawing("/images/products/esc.png")).toBe(false)
  })

  it("has a turning clip only when it is a 3D picture", () => {
    expect(clipOf("/images/parts/esc.webp")).toBe("/images/parts/esc.mp4")
    expect(clipOf("/images/parts/esc.svg")).toBeNull()
    expect(clipOf("/images/products/esc.webp")).toBeNull()
    expect(clipOf("/product-photos/GRB-0001/0123456789ab.webp")).toBeNull()
  })

  it("puts real photos first and leaves the order alone otherwise", () => {
    const list = ["/images/parts/a.webp", "/images/products/b.png", "/images/parts/c.webp", "/product-photos/GRB-0004/d.webp"].map((image, id) => ({ id, image }))
    expect(photosFirst(list).map((p) => p.id)).toEqual([1, 3, 0, 2])
    expect(list.map((p) => p.id)).toEqual([0, 1, 2, 3])
  })
})

describe("the drawing of a part", () => {
  it.each([
    ["30Pin CH9102X ESP-32 Wifi+Bluetooth Development Board", "IoT Development Boards", "board"],
    ["Pro-Range DX2205-2300KV CW Brushless Drone Motor", "Pro-Range Drone Motors", "drone-motor"],
    ["55 mm Blade Propeller Prop", "Multi-Brands Drone Motors", "propeller"],
    ["2204 260KV Brushless Gimbal Motor", "Drone Gimbal and Accessories", "drone-motor"],
    ["MQ-8 Hydrogen H2 Gas Sensor Alarm Detection Module", "Gas Sensors", "gas"],
    ["Bosch BME280, Combined Temperature, Humidity & Pressure", "Humidity Sensors", "climate"],
    ["SLAMTEC RPLiDAR C1M1-R2 Portable ToF Laser Scanner", "LIDAR Sensors", "lidar"],
    ["1.5M GPS Antenna with SMA Male Connector 1575.42MHz", "GSM GPRS and GNSS Modules", "antenna"],
    ["46 Teeth Plastic Spur Gear (1M-46T-6-46)", "Plastic Gears", "gear"],
    ["12V 150MM Stroke Length Linear Actuator 6000N", "Motors & Actuators", "actuator"],
    ["1240 12V DC Solenoid Door Lock", "Solenoids and Electromagnets", "solenoid"],
    ["IC 7408 Quad 2-Input AND Gate", "Transistors & IC", "chip"],
    ["LCD 20x4 Display | Large Character LCD Module", "Display Board & LED", "display"],
    ["Replacement cable for Orange OE-28 Hall Effect Encoder", "Motors Accessories", "cable"],
    ["SICK MZT8-03VPS-KUB, Cylinder Position Sensor, T-Type, 5m 3 Wire Cable", "Position Sensors", "position"],
    ["5-30V Lead Acid Battery Level Indicator Tester", "Batteries & Power", "battery"],
    ["2.4GHz NRF24L01+PA+LNA SMA Wireless Transceiver Antenna", "Bluetooth and NRF Modules", "module"],
    ["MT6835 magnetic encoder module PWM/SPI brushless motor 21BIT", "Rotary Encoder", "encoder"],
    ["M3 Nylon Flight Controller Mounting Fixing Screws Set", "Drone Accessories", "drone"],
    ["ZY-208 3220 Points Solderless Breadboard", "Electronic Components", "breadboard"],
    ["Pro-Range 7 Inch Digital DIY FPV Drone Kit", "Robotics & DIY Kits", "drone"],
    ["ACEBOTT ESP32 5-DOF Robot Arm Kit", "Robotics & DIY Kits", "arm"],
    ["Goofoo 3D Printing Pen- RP1000", "3D Printers & Parts", "tools"],
    ["Anti-Corrosion Water Level Sensor with Ball Float Switch", "Best Prices", "level"],
    ["SEA DC3.6-6.5V, ID/OD G1/2, 211C Pulse Valve", "Motors & Actuators", "flow"],
    ["Pro-Range KK Flight Controller Based Q450 Quad Drone Kit", "Pro-Range Drone Kits", "drone"],
    ["Something nobody has listed yet", "A New Category", "chip"],
    ["Mini Submersible Pump 5V", "A New Category", "pump"],
  ])("%s", (name, category, drawing) => {
    expect(drawingOf({ name, category })).toBe(drawing)
  })

  it("exists for every type as a picture and a turning clip, both small", () => {
    for (const name of DRAWINGS) {
      expect(statSync(join(PUBLIC, `images/parts/${name}.webp`)).size, name).toBeLessThan(60 * 1024)
      expect(statSync(join(PUBLIC, `images/parts/${name}.mp4`)).size, name).toBeLessThan(260 * 1024)
      // Carts saved before the 3D pictures still point to these.
      expect(existsSync(join(PUBLIC, `images/parts/${name}.svg`)), name).toBe(true)
    }
    expect(readdirSync(join(PUBLIC, "images/parts")).sort()).toEqual(DRAWINGS.flatMap((name) => [`${name}.mp4`, `${name}.svg`, `${name}.webp`]).sort())
  })
})

describe("the public catalogue file", () => {
  it("lists only pictures that the shop has itself", () => {
    const folder = join(PUBLIC, "data/catalog")
    const manifest = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8"))
    const parts: { image: string }[] = JSON.parse(readFileSync(join(folder, manifest.files.index), "utf8"))
    const missing = [...new Set(parts.map((p) => p.image))].filter((image) => !isUploaded(image)).filter((image) => !image.startsWith("/images/") || image.includes("_placeholder") || !existsSync(join(PUBLIC, image)))
    expect(parts.length).toBe(manifest.count)
    expect(missing).toEqual([])
  })

  it("comes from a site that cannot load the supplier's photos", () => {
    expect(readFileSync(join(ROOT, "next.config.mjs"), "utf8")).not.toMatch(/robu/i)
  })
})
