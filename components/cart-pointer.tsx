import { useEffect, useRef, useState } from "react"
import { ShoppingCart } from "lucide-react"
import { useCart } from "./cart-context"
import { formatINR } from "@/lib/products"
import styles from "./cart-pointer.module.css"

const cartTarget = '[data-sticky-cart], [data-floating-cart], button[title="Cart"]'
const skip =
  'input, textarea, select, [contenteditable="true"], [role="dialog"], [aria-modal="true"], aside, nav, video, iframe, [data-desktop-shortcut]:not([data-desktop-shortcut="cart"])'
type Feedback = { productId: string; quantity: number }

export function CartPointer() {
  const { activeCartId, items, lines, total, count } = useCart()
  const pop = useRef<HTMLDivElement>(null)
  const previous = useRef({ activeCartId, items })
  const [added, setAdded] = useState<Feedback | null>(null)
  const showAddition = useRef<(() => void) | null>(null)
  const empty = !count
  const lastPress = useRef<{ x: number; y: number; time: number } | null>(null)

  useEffect(() => {
    function remember(e: PointerEvent) {
      lastPress.current =
        e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY, time: performance.now() } : null
    }
    window.addEventListener("pointerdown", remember, { passive: true, capture: true })
    return () => window.removeEventListener("pointerdown", remember, true)
  }, [])

  useEffect(() => {
    const element = pop.current
    if (!element || empty) return
    const node = element
    const media = matchMedia(
      "(min-width: 48rem) and (hover: hover) and (pointer: fine) and (forced-colors: none)",
    )
    const reduced = matchMedia("(prefers-reduced-motion: reduce)")
    let x = 0,
      y = 0,
      raf = 0,
      hideTimer = 0,
      addedUntil = 0,
      overCart = false,
      inside = false
    function hide() {
      clearTimeout(hideTimer)
      cancelAnimationFrame(raf)
      raf = 0
      inside = false
      overCart = false
      addedUntil = 0
      node.dataset.mode = "off"
    }
    function paint() {
      raf = 0
      if (!inside) return
      const fresh = performance.now() < addedUntil
      const mode = overCart ? "details" : fresh ? "added" : "small"
      if (node.dataset.mode !== mode) node.dataset.mode = mode
      const w = node.offsetWidth,
        h = node.offsetHeight
      // Leave the electric pin and the control directly under it clear.
      const left = x + 32 + w > innerWidth - 12 ? x - w - 24 : x + 32
      const top = y + 32 + h > innerHeight - 12 ? y - h - 18 : y + 32
      node.style.transform =
        "translate3d(" + Math.round(Math.max(8, left)) + "px," + Math.round(Math.max(8, top)) + "px,0)"
    }
    function schedule() {
      if (!raf) raf = requestAnimationFrame(paint)
    }
    function move(e: PointerEvent) {
      if (
        e.pointerType !== "mouse" ||
        e.buttons ||
        !(e.target instanceof Element) ||
        e.target.closest(skip)
      ) {
        if (inside) hide()
        return
      }
      overCart = !!e.target.closest(cartTarget)
      if (reduced.matches && !overCart) {
        if (inside) hide()
        return
      }
      x = e.clientX
      y = e.clientY
      inside = true
      clearTimeout(hideTimer)
      if (!overCart) {
        hideTimer = window.setTimeout(hide, Math.max(1250, addedUntil - performance.now()))
      }
      schedule()
    }
    function detail() {
      addedUntil = performance.now() + 2900
      clearTimeout(hideTimer)
      const press = lastPress.current
      if (press && performance.now() - press.time < 900) {
        x = press.x
        y = press.y
        inside = true
      }
      if (!inside) {
        // Keyboard add without a recent pointer position.
        const rect = document.querySelector("[data-sticky-cart]")?.getBoundingClientRect()
        if (!rect) return
        x = rect.right
        y = rect.bottom
        inside = true
      }
      schedule()
      hideTimer = window.setTimeout(() => {
        if (!overCart) hide()
        else schedule()
      }, 3000)
    }
    function sync() {
      hide()
      window.removeEventListener("pointermove", move)
      showAddition.current = null
      if (media.matches) {
        window.addEventListener("pointermove", move, { passive: true })
        if (!reduced.matches) showAddition.current = detail
      }
    }
    sync()
    media.addEventListener("change", sync)
    reduced.addEventListener("change", sync)
    window.addEventListener("blur", hide)
    window.addEventListener("resize", hide)
    window.addEventListener("keydown", hide)
    document.addEventListener("scroll", hide, true)
    document.documentElement.addEventListener("pointerleave", hide)
    return () => {
      hide()
      showAddition.current = null
      media.removeEventListener("change", sync)
      reduced.removeEventListener("change", sync)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("blur", hide)
      window.removeEventListener("resize", hide)
      window.removeEventListener("keydown", hide)
      document.removeEventListener("scroll", hide, true)
      document.documentElement.removeEventListener("pointerleave", hide)
    }
  }, [empty, activeCartId])

  useEffect(() => {
    const prev = previous.current
    previous.current = { activeCartId, items }
    if (!activeCartId || prev.activeCartId !== activeCartId || !items.length) {
      setAdded(null)
      return
    }
    const amounts = new Map(prev.items.map((i) => [i.productId, i.qty]))
    const item = items.find((i) => i.qty > (amounts.get(i.productId) ?? 0))
    if (!item) {
      if (pop.current?.dataset.mode === "added") pop.current.dataset.mode = "details"
      setAdded(null)
      return
    }
    setAdded({ productId: item.productId, quantity: item.qty - (amounts.get(item.productId) ?? 0) })
    showAddition.current?.()
  }, [activeCartId, items])

  const recent = lines.find((line) => line.product.id === added?.productId)
  const ordered = recent ? [recent, ...lines.filter((line) => line !== recent)] : lines
  return (
    <div ref={pop} data-cart-pointer="" className={styles.preview} aria-hidden="true">
      <div className={styles.summary}>
        <ShoppingCart size={15} />
        <strong>
          {count} {count === 1 ? "item" : "items"}
        </strong>
        <span>{formatINR(total)}</span>
      </div>
      <div className={styles.list}>
        {ordered.slice(0, 3).map(({ product, qty }) => (
          <div key={product.id}>
            {recent?.product.id === product.id && <b className={styles.plus}>+{added?.quantity}</b>}
            <span>{product.name}</span>
            <b>× {qty}</b>
          </div>
        ))}
        {ordered.length > 3 && <small>+ {ordered.length - 3} more</small>}
      </div>
    </div>
  )
}
