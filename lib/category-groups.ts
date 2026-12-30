/**
 * The headings the menus sort the shop's categories under.
 *
 * Staff can add a category at any time, so a category is placed by the words
 * in its name instead of from a fixed list. What no rule knows goes to "More",
 * so every category stays reachable from the menu.
 */

const HEADINGS = [
  "Sensors",
  "Boards",
  "Drones & FPV",
  "Motors & Motion",
  "Robots & Kits",
  "Wireless & IoT",
  "Power & Batteries",
  "Electronic Parts & Displays",
  "Tools & 3D Printing",
  "More",
] as const

export type CategoryHeading = (typeof HEADINGS)[number]

/** The first rule that matches wins: a drone motor is a drone part before it is a motor. */
const RULES: readonly (readonly [RegExp, CategoryHeading])[] = [
  [/drone|fpv|quadcopter|flight controller/i, "Drones & FPV"],
  [/batter|power/i, "Power & Batteries"],
  [/sensor|encoder|transducer|lidar|radar|accelerometer|gyro/i, "Sensors"],
  [/robot|ebike/i, "Robots & Kits"],
  [/3d print|\btools?\b|glue|measur|oscilloscope|scanner/i, "Tools & 3D Printing"],
  [/arduino|microcontroller|\bdev\b|development|computer|stm32|teensy|\besp boards/i, "Boards"],
  [/motor|motion|actuator|gear|bearing|pump|solenoid/i, "Motors & Motion"],
  [/wi-?fi|bluetooth|lora|gsm|zigbee|\brf\b|\biot\b|wireless/i, "Wireless & IoT"],
  [
    /electronic|display|\bled\b|relay|resistor|capacitor|transistor|breadboard|\bwires?\b|cable|amplifier|\busb\b|camera|peltier|cooling/i,
    "Electronic Parts & Displays",
  ],
]

export type CategoryGroup = {
  title: CategoryHeading
  /** Products under this heading. */
  count: number
  categories: { name: string; count: number }[]
}

export function groupOf(category: string): CategoryHeading {
  return RULES.find(([words]) => words.test(category))?.[1] ?? "More"
}

/** Every heading, always in the same order, with its categories from A to Z. */
export function groupCategories(items: readonly { category: string }[]): CategoryGroup[] {
  const counts = new Map<string, number>()
  for (const { category } of items) {
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1)
  }
  const groups = new Map<CategoryHeading, CategoryGroup>(
    HEADINGS.map((title) => [title, { title, count: 0, categories: [] }]),
  )
  for (const name of [...counts.keys()].sort((a, b) => a.localeCompare(b, "en"))) {
    const count = counts.get(name)!
    const group = groups.get(groupOf(name))!
    group.count += count
    group.categories.push({ name, count })
  }
  return [...groups.values()]
}
