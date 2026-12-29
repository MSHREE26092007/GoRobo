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

function confirmedTime(mode: DeliveryMode, times: ConfirmedTimes): string | null {
  return mode === "bolt" ? null : times[mode]
}

export function deliveryTimeText(mode: DeliveryMode, times: ConfirmedTimes = DELIVERY_TIMES): string {
  return confirmedTime(mode, times) ?? "Time confirmed after you order"
}

/** For example "Buzz Delivery (Chennai)", with the time added once it is confirmed. */
export function deliveryLabel(mode: DeliveryMode, times: ConfirmedTimes = DELIVERY_TIMES): string {
  const { name, area } = DELIVERY_NAMES[mode]
  const details = [area, confirmedTime(mode, times)].filter(Boolean).join(", ")
  return details ? `${name} (${details})` : name
}

export type CatalogueSource = "static" | "api" | "bundled" | "loading"

/**
 * How many products the shop lists, or null while only the short built-in list is on screen:
 * that list is a stand-in, so its length is not the shop's total.
 */
export function catalogueSize(items: readonly unknown[], source: CatalogueSource): number | null {
  return source === "api" || source === "static" ? items.length : null
}
