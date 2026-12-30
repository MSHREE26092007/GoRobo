/**
 * Goes straight to an element, without the long ride past everything above it. The page above may still be
 * loading and growing, so this keeps the element in place for a moment, until the visitor does something.
 */
export function jumpToId(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  const go = () => el.scrollIntoView({ behavior: "instant", block: "start" })
  const taken = ["wheel", "touchstart", "pointerdown", "keydown"] as const
  const watch = new ResizeObserver(go)
  const stop = () => {
    watch.disconnect()
    taken.forEach((name) => window.removeEventListener(name, stop))
  }
  go()
  watch.observe(document.body)
  taken.forEach((name) => window.addEventListener(name, stop, { passive: true }))
  setTimeout(stop, 2500)
}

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
