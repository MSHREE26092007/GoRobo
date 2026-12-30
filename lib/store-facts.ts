/**
 * Figures the shop states to customers, kept in one place.
 *
 * A delivery time stays null until the shop has confirmed it. Fill it in here
 * (for example buzz: "60 to 90 minutes") and every page, message, invoice and English reply of the assistant shows it.
 */
export type DeliveryMode = "normal" | "buzz" | "bolt"

type ConfirmedTimes = { buzz: string | null; normal: string | null }

const DELIVERY_TIMES: ConfirmedTimes = {
  buzz: null,
  normal: null,
}

const DELIVERY_NAMES: Record<DeliveryMode, { name: string; area?: string }> = {
  buzz: { name: "Buzz Delivery", area: "Chennai" },
  bolt: { name: "Bolt Delivery", area: "Chennai" },
  normal: { name: "Normal Delivery" },
}

/** What a delivery says while no time is confirmed. A courier's time and charge are the delivery partner's, not ours. */
const UNCONFIRMED: Record<DeliveryMode, string> = {
  buzz: "Time confirmed after you order",
  bolt: "Time confirmed after you order",
  normal: "Time depends on the delivery partner",
}

/** The shop sets no delivery charge of its own: the delivery partner does, so no amount is stated or added to a total. */
export const DELIVERY_CHARGE = "Depends on the delivery partner"
export const DELIVERY_CHARGE_NOTE = "The delivery charge depends on the delivery partner. We confirm it after you order."

/** The shop has no GST registration, so an invoice must not show a tax number, a tax amount or the words "tax invoice". */
export const INVOICE_NOTE =
  "Every order has an invoice you can download from your dashboard. It is not a GST tax invoice, because Go RoBo has no GST number. If your college or company only accepts GST invoices, please check with them before you order."

/** The same in one line, for the invoice itself. */
export const INVOICE_SHORT_NOTE = "This is not a GST tax invoice. No GST is charged."

/** The shop makes no fixed replacement or return promise. */
export const FAULT_NOTE =
  "Go RoBo has no fixed return or replacement offer. If a part arrives damaged or does not work, send us your order number and a photo, and we will tell you what we can do."

export const DISCOUNT_NOTE = "There are no discounts or promo codes at the moment."

/** The delivery time the shop has confirmed, or null when it has not. */
export function confirmedDeliveryTime(mode: DeliveryMode, times: ConfirmedTimes = DELIVERY_TIMES): string | null {
  return mode === "bolt" ? null : times[mode]
}

export function deliveryTimeText(mode: DeliveryMode, times: ConfirmedTimes = DELIVERY_TIMES): string {
  return confirmedDeliveryTime(mode, times) ?? UNCONFIRMED[mode]
}

/** For example "Buzz Delivery (Chennai)", with the time added once it is confirmed. */
export function deliveryLabel(mode: DeliveryMode, times: ConfirmedTimes = DELIVERY_TIMES): string {
  const { name, area } = DELIVERY_NAMES[mode]
  const details = [area, confirmedDeliveryTime(mode, times)].filter(Boolean).join(", ")
  return details ? `${name} (${details})` : name
}

/** For example "Buzz Delivery (Chennai)", for places that print the time separately. */
export function deliveryName(mode: DeliveryMode): string {
  return deliveryLabel(mode, { buzz: null, normal: null })
}

/** Both deliveries in one line, each with its own time. */
export function deliverySummary(times: ConfirmedTimes = DELIVERY_TIMES): string {
  if (!times.buzz && !times.normal) {
    return "Buzz Delivery in Chennai, or courier across India. We confirm the time and the charge after you order."
  }
  const time = (mode: DeliveryMode) => confirmedDeliveryTime(mode, times) ?? UNCONFIRMED[mode].replace("Time", "time")
  return `Buzz Delivery in Chennai: ${time("buzz")}. Courier across India: ${time("normal")}.`
}

/** The line printed on an invoice: only what the order's own status shows. */
export function orderSeal(status: string | null | undefined): string {
  if (status === "delivered") return "ORDER DELIVERED"
  if (status === "cancelled") return "ORDER CANCELLED"
  return "ORDER RECEIVED"
}

export type CatalogueSource = "static" | "api" | "bundled" | "loading"

/**
 * How many products the shop lists, or null while only the short built-in list is on screen:
 * that list is a stand-in, so its length is not the shop's total.
 */
export function catalogueSize(items: readonly unknown[], source: CatalogueSource): number | null {
  return source === "api" || source === "static" ? items.length : null
}
