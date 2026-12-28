import type { LucideIcon } from "lucide-react"
import {
  Activity,
  BatteryCharging,
  Bot,
  BrainCircuit,
  Cable,
  Camera,
  CircuitBoard,
  Cog,
  Cpu,
  Gamepad2,
  LayoutGrid,
  ListPlus,
  Lightbulb,
  Microchip,
  Monitor,
  Package,
  Plane,
  Receipt,
  ShoppingCart,
  Sparkles,
  Tag,
  ToggleLeft,
  Truck,
  User,
  Wifi,
  Zap,
} from "lucide-react"
import { products } from "@/lib/products"

export type ShopNavItem = {
  href: string
  label: string
  icon: LucideIcon
  iconClassName?: string
  badge?: string
  badgeClassName?: string
  isCart?: boolean
}

export const SHOP_NAV_ITEMS: ShopNavItem[] = [
  {
    href: "/",
    label: "All Products",
    icon: LayoutGrid,
  },
  {
    href: "/send-list",
    label: "Send whole list",
    icon: ListPlus,
    iconClassName: "text-emerald-500",
  },
  {
    href: "/projects",
    label: "Build Projects",
    icon: Bot,
    iconClassName: "text-emerald-400",
    badge: "Drones · Rovers · 3D",
    badgeClassName:
      "rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-400",
  },
  {
    href: "/simulator",
    label: "Project Simulator",
    icon: CircuitBoard,
    iconClassName: "text-cyan-400",
    badge: "Build · Buy",
    badgeClassName:
      "rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold text-cyan-600 dark:text-cyan-400",
  },
  {
    href: "/arduino",
    label: "Arduino IDE",
    icon: Microchip,
    iconClassName: "text-emerald-400",
  },
  {
    href: "/cart",
    label: "Shopping Cart",
    icon: ShoppingCart,
    isCart: true,
  },
  {
    href: "/track",
    label: "Track Order",
    icon: Truck,
    badge: "⚡ Minutes",
    badgeClassName:
      "rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-400",
  },
  {
    href: "/dashboard/orders",
    label: "My Orders",
    icon: Package,
    badge: "Invoices",
    badgeClassName:
      "rounded-full bg-blue-500/20 px-1.5 py-0.5 text-[9px] font-bold text-blue-600 dark:text-blue-400",
  },
  {
    href: "/received-photos",
    label: "Received Photos",
    icon: Camera,
    iconClassName: "text-cyan-400",
    badge: "Kit Proof",
    badgeClassName:
      "rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold text-cyan-600 dark:text-cyan-400",
  },
  {
    href: "/estimate",
    label: "AI Estimator",
    icon: BrainCircuit,
    badge: "AI",
    badgeClassName:
      "rounded-full bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-500",
  },
]

export const MOBILE_BOTTOM_TABS: Array<{
  href: string
  label: string
  shortLabel: string
  icon: LucideIcon
}> = [
  { href: "/", label: "All Products", shortLabel: "Shop", icon: LayoutGrid },
  { href: "/projects", label: "Build Projects", shortLabel: "Projects", icon: Bot },
  { href: "/simulator", label: "Project Simulator", shortLabel: "Sim", icon: CircuitBoard },
  { href: "/track", label: "Track Order", shortLabel: "Track", icon: Truck },
]

export const ACCOUNT_NAV_ITEMS: Array<{
  href: string
  label: string
  icon: LucideIcon
}> = [
  { href: "/dashboard", label: "Dashboard", icon: User },
  { href: "/dashboard/orders", label: "My Orders", icon: Package },
  { href: "/dashboard/billing", label: "Billing & Addresses", icon: Receipt },
]

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "Arduino Boards": Cpu,
  "ESP Boards & Shields": Wifi,
  "Motors & Actuators": Cog,
  "Sensors & Modules": Activity,
  "Display Board & LED": Monitor,
  "Power Supply & Converters": BatteryCharging,
  "Quadcopter & Drones": Plane,
  "Robotic Kits": Bot,
  "Transistors & IC": CircuitBoard,
  "Motor Driver & Shield": ToggleLeft,
  "Combo Products": Package,
  "Resistor & Capacitors": Sparkles,
  STM32: Microchip,
  Relays: Zap,
  "Accesories & Cables": Cable,
  "Robotic Arms & Grippers": Gamepad2,
  "LED & Lighting": Lightbulb,
}

const categoryCountMap = new Map<string, number>()
for (let i = 0; i < products.length; i++) {
  const c = products[i].category
  categoryCountMap.set(c, (categoryCountMap.get(c) || 0) + 1)
}

export function getCategoryIcon(category: string): LucideIcon {
  return CATEGORY_ICONS[category] ?? Tag
}

export function getCategoryCount(category: string): number {
  return categoryCountMap.get(category) ?? 0
}
