import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { DRAWINGS, drawingOf, isDrawing, isUploaded, ownPicture, pictureAlt } from "@/lib/product-picture"
import { creditOf, FREE_PHOTOS, FREE_PHOTO_OF, freePhotoOf, isFreePhoto } from "@/lib/free-photos"
import { mapDbProductToProduct } from "@/lib/products-db"
import { products } from "@/lib/products"
import { SOURCES } from "../scripts/photos/rules"

const ROOT = join(__dirname, "..")
const PUBLIC = join(ROOT, "public")
/** Where a photo may come from: Commons, or a project whose licence we read, at the version we read. */
const PAGES = Object.values(SOURCES).map((s) => ("repo" in s ? `https://github.com/${s.repo}/blob/${s.commit}/` : "https://commons.wikimedia.org/wiki/File:"))
const OTHER_SHOP = "https://robu-prod-media.s3.ap-south-1.amazonaws.com/uploads/2023/11/30-1.jpg"

describe("a product's picture", () => {
  const esc = { name: "30A Blheli ESC", category: "(ESC) Drone Speed Controller" }

  it("is never another shop's photo", () => {
    for (const image of [OTHER_SHOP, "https://example.com/a.jpg", "//example.com/a.jpg", "http://robu.in/a.png"]) {
      expect(ownPicture({ ...esc, image }), image).toBe("/images/parts/esc.svg")
    }
  })

  it("is a drawing when there is no photo", () => {
    for (const image of [undefined, null, "", "/images/products/_placeholder.svg", "/images/place-holder-img.png"]) {
      expect(ownPicture({ ...esc, image })).toBe("/images/parts/esc.svg")
    }
  })

  it("stays the shop's own photo when there is one", () => {
    for (const image of ["/images/products/esc.png", "https://abc.supabase.co/storage/v1/object/public/parts/esc.jpg", "/images/parts/esc.svg"]) {
      expect(ownPicture({ ...esc, image })).toBe(image)
    }
  })

  it("is worked out where products leave the database and in the bundled list", () => {
    expect(mapDbProductToProduct({ id: 1, ...esc, image: OTHER_SHOP }).image).toBe("/images/parts/esc.svg")
    expect(products.filter((p) => p.image.includes("_placeholder"))).toEqual([])
  })

  it("can be told apart from a photo", () => {
    expect(isDrawing("/images/parts/esc.svg")).toBe(true)
    expect(isDrawing("/images/products/esc.png")).toBe(false)
  })
})

describe("a free photo from an open source", () => {
  const [name, key] = Object.entries(FREE_PHOTO_OF)[0]
  const photo = `/images/components/${key}.webp`

  it("stands in when the shop has no photo of its own", () => {
    expect(ownPicture({ name, category: "Any", image: OTHER_SHOP })).toBe(photo)
    expect(ownPicture({ name, category: "Any", image: "/images/parts/esc.svg" })).toBe(photo)
  })

  it("never replaces the shop's own photo", () => {
    for (const image of ["/images/products/esc.png", "/product-photos/GRB-0001/0123456789ab.webp"]) {
      expect(ownPicture({ name, category: "Any", image })).toBe(image)
    }
  })

  it("is only for the products it was checked against", () => {
    expect(freePhotoOf(`  ${name.toUpperCase()} `)).toBe(photo)
    expect(freePhotoOf(`Case for ${name}`)).toBeNull()
    expect(freePhotoOf("")).toBeNull()
    expect(freePhotoOf("constructor")).toBeNull()
  })

  it("is told apart from a drawing and from the shop's own photo", () => {
    expect(isFreePhoto(photo)).toBe(true)
    expect(isDrawing(photo)).toBe(false)
    expect(isFreePhoto("/images/products/esc.png")).toBe(false)
    expect(creditOf("/images/products/esc.png")).toBeNull()
    expect(["/images/products/esc.png", photo, "/images/parts/esc.svg"].map((image) => pictureAlt({ name: "ESC", image })))
      .toEqual(["ESC", "Example photo: ESC", "Drawing, not a photo: ESC"])
  })

  it("always names the photographer and a licence that allows use in a shop, with links to both", () => {
    for (const [key, p] of Object.entries(FREE_PHOTOS)) {
      expect(creditOf(`/images/components/${key}.webp`), key).toBe(p)
      expect(p.by.trim(), key).not.toBe("")
      expect(p.license, key).toMatch(/^(CC0|Public domain|Apache 2\.0|MIT|CC BY(-SA)? \d\.\d( [a-z]{2})?)$/)
      expect(PAGES.filter((page) => p.source.startsWith(page)), key).toHaveLength(1)
      if (/^CC/.test(p.license)) expect(p.licenseUrl, key).toMatch(/^https:\/\/creativecommons\.org\//)
      if (p.license === "Apache 2.0") expect(p.licenseUrl, key).toBe("https://www.apache.org/licenses/LICENSE-2.0")
      if (p.license === "MIT") expect(p.licenseUrl.split("/").slice(0, 7), key).toEqual(p.source.split("/").slice(0, 7))
    }
  })

  it("has a small file for every photo, no spare files, and at least one product each", () => {
    const keys = Object.keys(FREE_PHOTOS).sort()
    expect(readdirSync(join(PUBLIC, "images/components")).sort()).toEqual(keys.map((key) => `${key}.webp`).sort())
    for (const key of keys) expect(statSync(join(PUBLIC, `images/components/${key}.webp`)).size, key).toBeLessThan(150 * 1024)
    expect([...new Set(Object.values(FREE_PHOTO_OF))].sort()).toEqual(keys)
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

  it("exists for every type, is small, and says that it is a drawing", () => {
    for (const name of DRAWINGS) {
      const file = join(PUBLIC, `images/parts/${name}.svg`)
      expect(statSync(file).size, name).toBeLessThan(8 * 1024)
      expect(readFileSync(file, "utf8"), name).toContain(">DRAWING</text>")
    }
    expect(readdirSync(join(PUBLIC, "images/parts")).sort()).toEqual([...DRAWINGS].map((name) => `${name}.svg`).sort())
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
