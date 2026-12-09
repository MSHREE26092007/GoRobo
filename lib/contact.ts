import { formatINR, type Product } from "@/lib/products"
import { SHOW_BUZZ_EXTRA_CHARGES } from "@/lib/site"

// Go RoBo contact details
// WhatsApp number in international format (91 = India), digits only, no "+"
export const WHATSAPP_NUMBER = "919150474495"
export const CONTACT_PHONE = "+91 91504 74495"
export const CONTACT_EMAIL = "goroboservices@gmail.com"
// WhatsApp channel to follow for updates & offers
export const WHATSAPP_CHANNEL_URL = "https://whatsapp.com/channel/0029VbDkpaL1Hsq6J5aeQf2t"

// Build a pre-filled WhatsApp inquiry link for a single product.
export function buildInquiryUrl(product: Product, extra?: { name?: string; qty?: number; note?: string }): string {
  const lines = [
    "Hi Go RoBo, I'm interested in this product:",
    "",
    `• ${product.name}`,
    `• Category: ${product.category}`,
    `• Price: ${formatINR(product.price)}`,
  ]
  if (extra?.qty) lines.push(`• Quantity: ${extra.qty}`)
  if (extra?.name) lines.push(`• From: ${extra.name}`)
  if (extra?.note) lines.push(`• Note: ${extra.note}`)
  lines.push(
    "",
    "Delivery: ⚡ Buzz Delivery (Delivered in Minutes — Chennai Only) or Normal Delivery (Standard).",
    "Please apply the flat 2% promo discount when generating the final official quote.",
    `Please share availability and details. (Ref email: ${CONTACT_EMAIL})`,
  )
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`
}

// General inquiry (no specific product).
export function buildGeneralInquiryUrl(): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    "Hi Go RoBo, I'd like to inquire about your products.",
  )}`
}

export type CartLine = { product: Product; qty: number }

export type CartInquiryOptions = {
  deliveryMode?: "normal" | "buzz" | "bolt"
  name?: string
  phone?: string
  mapsUrl?: string
}

// Pre-filled WhatsApp message for a whole cart order.
export function buildCartInquiryUrl(
  lines: CartLine[],
  options?: "normal" | "buzz" | "bolt" | CartInquiryOptions,
): string {
  const opts: CartInquiryOptions =
    typeof options === "string" ? { deliveryMode: options } : options || {}
  const deliveryMode = opts.deliveryMode ?? "normal"

  const itemLines = lines.map(
    ({ product, qty }) =>
      `• ${product.name} × ${qty} — ${formatINR(product.price)} each (${formatINR(product.price * qty)})`,
  )
  const total = lines.reduce((sum, { product, qty }) => sum + product.price * qty, 0)
  const deliveryText =
    deliveryMode === "buzz" || deliveryMode === "bolt"
      ? `• Delivery: ⚡ Buzz Delivery (Delivered in Minutes — Chennai Only${SHOW_BUZZ_EXTRA_CHARGES ? ", extra delivery charges apply" : ""})`
      : "• Delivery: Normal Delivery (Standard 1-2 days)"

  const textLines = [
    "Hi Go RoBo, I'd like to place an order:",
    "",
    ...itemLines,
    "",
    `Total: ${formatINR(total)}`,
    deliveryText,
  ]

  if (opts.name) textLines.push(`• Customer: ${opts.name}`)
  if (opts.phone) textLines.push(`• Phone: ${opts.phone}`)
  if (opts.mapsUrl) textLines.push(`• Location Link: ${opts.mapsUrl}`)

  textLines.push(
    "",
    "Please apply the flat 2% promo discount when generating the final official quote.",
    `Please share availability and details. (Ref email: ${CONTACT_EMAIL})`,
  )

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(textLines.join("\n"))}`
}

// Pre-filled WhatsApp inquiry when a customer searches for a component not found in the catalog.
// Ensures zero customer drop-off — every search miss becomes a live lead.
export function buildComponentRequestUrl(searchQuery: string, extra?: { name?: string; note?: string }): string {
  const cleanedQuery = searchQuery.trim()
  const lines = [
    "Hi Go RoBo, I searched for a component on your website but couldn't find it:",
    "",
    cleanedQuery
      ? `🔍 Searched for: "${cleanedQuery}"`
      : "🔍 Looking for a component not listed in the online catalog",
    "",
    "Can you help source this component or suggest an alternative?",
  ]
  if (extra?.name) lines.push(`• From: ${extra.name}`)
  if (extra?.note) lines.push(`• Note: ${extra.note}`)
  lines.push(
    "",
    "⚡ I'd love Buzz Delivery (Delivered in Minutes — Chennai) if available!",
    `Please share availability and pricing. (Ref: ${CONTACT_EMAIL})`,
  )
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`
}

// Pre-filled WhatsApp inquiry for Drone & UAV builds.
export function buildDroneInquiryUrl(details?: { parts?: string[]; note?: string }): string {
  const lines = [
    "Hi Go RoBo, I am working on a Drone / Quadcopter UAV project.",
    "I need hardware components delivered in minutes (Chennai) or pan-India express.",
    "",
    "• Project: Drone flight controllers, ESCs, BLDC motors, and telemetry.",
  ]
  if (details?.parts && details.parts.length > 0) {
    lines.push(`• Required Components: ${details.parts.join(", ")}`)
  }
  if (details?.note) {
    lines.push(`• Note: ${details.note}`)
  }
  lines.push(
    "",
    `Please share pricing, instant stock availability, and dispatch timeline. (Ref: ${CONTACT_EMAIL})`,
  )
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`
}

// Pre-filled WhatsApp inquiry for Autonomous Rovers & Robotics hardware builds.
export function buildRoverInquiryUrl(details?: { parts?: string[]; note?: string }): string {
  const lines = [
    "Hi Go RoBo, I am building an Autonomous Rover / Robotics Hardware project.",
    "I need hardware components delivered in minutes (Chennai) or pan-India express.",
    "",
    "• Project: 4WD chassis, high-torque geared motors, drivers, LiDAR/sensors & compute.",
  ]
  if (details?.parts && details.parts.length > 0) {
    lines.push(`• Required Components: ${details.parts.join(", ")}`)
  }
  if (details?.note) {
    lines.push(`• Note: ${details.note}`)
  }
  lines.push(
    "",
    `Please share pricing, instant stock availability, and dispatch timeline. (Ref: ${CONTACT_EMAIL})`,
  )
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`
}

// Pre-filled WhatsApp inquiry for 3D Printing & Custom Rapid Prototyping.
export function build3DPrintingInquiryUrl(details?: {
  material?: string
  project?: string
  note?: string
}): string {
  const lines = [
    "Hi Go RoBo, I need on-demand 3D printing & rapid prototyping for my robotics project.",
    "",
    "• Service Request: Custom 3D Printed Parts / Robotics Prototyping",
  ]
  if (details?.material) lines.push(`• Preferred Material: ${details.material}`)
  if (details?.project) lines.push(`• Project Type: ${details.project}`)
  if (details?.note) lines.push(`• Specifications: ${details.note}`)
  lines.push(
    "",
    "I have STL / STEP files ready for slicing. Please share instant quote, infill recommendations, and turnaround timeline.",
    `Contact: ${CONTACT_EMAIL}`,
  )
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`
}
