/**
 * Pages that keep prices and totals in the bottom right corner, where the assistant buttons float.
 * There the buttons become slim tabs on the screen edge, so they never cover an amount.
 */
const PAGES_WITH_TOTALS = ["/track", "/cart"]

export function usesEdgeTabs(pathname: string | null): boolean {
  return PAGES_WITH_TOTALS.some((page) => pathname === page || pathname?.startsWith(`${page}/`))
}
