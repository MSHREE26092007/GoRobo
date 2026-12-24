/** Smooth-scrolls to an element, or jumps when the visitor prefers reduced motion. */
export function scrollToId(id: string) {
  const el = document.getElementById(id)
  if (!el) return false
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  el.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "start" })
  return true
}
