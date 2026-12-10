import { describe, expect, it } from "vitest"
import { products } from "@/lib/products"
import {
  SIMULATOR_PRESETS,
  analyzeProjectBuild,
  buildProjectFromPreset,
  generateArduinoFirmware,
  generatePinoutConnections,
  inferComponentSpec,
  resolveCatalogProduct,
} from "@/lib/project-simulator"
import { computeAuthoritativeOrderPricing } from "@/lib/order-pricing"

describe("Project Simulator catalog resolution & validation", () => {
  it("resolves every slot across all presets to genuine catalog products", () => {
    for (const preset of SIMULATOR_PRESETS) {
      const built = buildProjectFromPreset(preset, products)
      expect(built.length).toBeGreaterThanOrEqual(preset.slots.length - 1)
      for (const comp of built) {
        expect(comp.product.id).not.toMatch(/^bom-/)
        expect(products.some((p) => p.id === comp.product.id)).toBe(true)
        expect(comp.product.price).toBeGreaterThan(0)
      }
    }
  })

  it("matches HTML-encoded product names (10&#215;4.5 and LCD 16&#215;2) cleanly", () => {
    const props = resolveCatalogProduct(products, ["10x4.5 Quadcopter Propeller Set"])
    expect(props).not.toBeNull()
    expect(props?.name).toContain("Quadcopter Propeller")

    const lcd = resolveCatalogProduct(products, ["LCD 16x2 with I2C Soldered Display"])
    expect(lcd).not.toBeNull()
    expect(lcd?.name).toContain("LCD")
  })

  it("produces verified catalog items accepted by server checkout order-pricing", async () => {
    const roverPreset = SIMULATOR_PRESETS.find((p) => p.id === "autonomous-rover")!
    const built = buildProjectFromPreset(roverPreset, products)

    const pricing = await computeAuthoritativeOrderPricing(
      built.map((c) => ({
        itemId: c.product.id,
        name: c.product.name,
        quantity: c.qty,
      }))
    )

    expect(pricing.ok).toBe(true)
    if (pricing.ok) {
      expect(pricing.items.length).toBe(built.length)
      expect(pricing.subtotal).toBeGreaterThan(0)
    }
  }, 20000)

  it("detects missing motor driver / relay when high-current loads are attached", () => {
    const mcu = resolveCatalogProduct(products, ["ESP32 WROOM DEVIKIT"])!
    const pump = resolveCatalogProduct(products, ["Mini Water Pump 3 to 6V"])!

    const analysis = analyzeProjectBuild(
      [
        {
          instanceId: "i1",
          slotId: "s1",
          role: "brain",
          roleLabel: "MCU",
          product: mcu,
          qty: 1,
          spec: inferComponentSpec(mcu, "brain"),
          pinHint: "GPIO",
        },
        {
          instanceId: "i2",
          slotId: "s2",
          role: "actuator",
          roleLabel: "Pump",
          product: pump,
          qty: 1,
          spec: inferComponentSpec(pump, "actuator"),
          pinHint: "Load",
        },
      ],
      "garden"
    )

    expect(analysis.diagnostics.some((d) => d.id === "missing-driver")).toBe(true)
    expect(analysis.healthScore).toBeLessThan(80)
  })

  it("computes thrust-to-weight ratio and complete pinouts/code for drone preset", () => {
    const dronePreset = SIMULATOR_PRESETS.find((p) => p.id === "fpv-drone")!
    const built = buildProjectFromPreset(dronePreset, products)
    const analysis = analyzeProjectBuild(built, "drone")

    expect(analysis.thrustToWeightRatio).not.toBeNull()
    expect(analysis.thrustToWeightRatio!).toBeGreaterThan(1.5)
    expect(analysis.healthScore).toBeGreaterThanOrEqual(80)

    const pinouts = generatePinoutConnections("drone", built)
    expect(pinouts.length).toBeGreaterThan(0)

    const code = generateArduinoFirmware(dronePreset.title, "drone", built)
    expect(code).toContain("m1FrontRight")
  })
})
