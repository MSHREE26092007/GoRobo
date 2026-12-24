/**
 * Smooth-scrolls to an element, or jumps when the visitor prefers reduced motion.
 * Focus moves there too, so Tab continues from the target as after a normal anchor link.
 */
export function scrollToId(id: string) {
  const el = document.getElementById(id)
  if (!el) return false
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  if (!el.hasAttribute("tabindex")) {
    el.setAttribute("tabindex", "-1")
    el.style.outline = "none"
    el.addEventListener("blur", () => {
      el.removeAttribute("tabindex")
      el.style.outline = ""
    }, { once: true })
  }
  el.focus({ preventScroll: true })
  el.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "start" })
  return true
}
