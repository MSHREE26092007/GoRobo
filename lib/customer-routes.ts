const destinations = new Set(["/dashboard", "/dashboard/orders", "/dashboard/billing", "/received-photos"])

// Keep email and OAuth callbacks on the storefront. Only carry the tracking
// reference that the receipt page reads, never arbitrary redirect parameters.
export function customerDestination(raw?: string | null): string {
  const fallback = "/dashboard/orders"
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback
  try {
    const { pathname, searchParams } = new URL(raw, "https://store.invalid")
    if (!destinations.has(pathname)) return fallback
    if (pathname === "/received-photos") {
      const code = searchParams.get("code") || searchParams.get("orderId")
      if (code && /^[a-zA-Z0-9_-]{1,120}$/.test(code)) return pathname + "?code=" + code
    }
    return pathname
  } catch {
    return fallback
  }
}

export function isCustomerPage(path: string) {
  return destinations.has(path) || path.startsWith("/dashboard/") || path === "/orders" || path === "/billing"
}
