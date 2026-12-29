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

/** The delivery time the shop has confirmed, or null when it has not. */
export function confirmedDeliveryTime(mode: DeliveryMode, times: ConfirmedTimes = DELIVERY_TIMES): string | null {
  return mode === "bolt" ? null : times[mode]
}

export function deliveryTimeText(mode: DeliveryMode, times: ConfirmedTimes = DELIVERY_TIMES): string {
  return confirmedDeliveryTime(mode, times) ?? "Time confirmed after you order"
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
    return `Buzz Delivery in Chennai, or courier across India. ${deliveryTimeText("normal", times)}.`
  }
  const time = (mode: DeliveryMode) => confirmedDeliveryTime(mode, times) ?? "time confirmed after you order"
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
