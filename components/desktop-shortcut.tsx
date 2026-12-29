import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from "react"
import styles from "./desktop-shortcut.module.css"

type Position = { x: number; y: number; moved: number }
type Drag = { id: number; startX: number; startY: number; offsetX: number; offsetY: number }
type Props = {
  name: "actions" | "cart" | "voice" | "chat"
  className?: string
  children: ReactNode
  onMoveStart?: () => void
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
const gap = 10
const topInset = 66

function restore(key: string): Position | null {
  try {
    const p = JSON.parse(localStorage.getItem(key) || "null")
    if (p && [p.x, p.y, p.moved].every(Number.isFinite) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) return p
  } catch {}
  return null
}

// Use the actual button dimensions. The cart grows when an item is added.
// Older placements take precedence when two shortcuts would occupy the same spot.
function arrange() {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-desktop-shortcut]"))
    .filter((node) => node.offsetWidth && !node.hasAttribute("data-moving"))
    .sort((a, b) => Number(a.dataset.moved || 0) - Number(b.dataset.moved || 0))
  const placed: { left: number; right: number; top: number; bottom: number }[] = []
  const width = document.documentElement.clientWidth
  for (const node of nodes) {
    if (!node.dataset.moved) {
      placed.push(node.getBoundingClientRect())
      continue
    }
    const w = node.offsetWidth,
      h = node.offsetHeight
    const x = Number(node.dataset.x) * width,
      y = Number(node.dataset.y) * innerHeight
    const inset = node.dataset.edge ? 0 : gap
    const left = clamp(x - w / 2, inset, width - w - inset)
    const bottom = innerHeight - h - gap
    const min = Math.min(topInset, Math.max(0, bottom))
    const desired = clamp(y - h / 2, min, bottom)
    const nearby = placed.filter((p) => left < p.right + gap && left + w + gap > p.left)
    const options = [desired, ...nearby.flatMap((p) => [p.top - h - gap, p.bottom + gap])]
    const top =
      options
        .sort((a, b) => Math.abs(a - desired) - Math.abs(b - desired))
        .find(
          (t) => t >= min && t <= bottom && nearby.every((p) => t + h + gap <= p.top || t >= p.bottom + gap),
        ) ?? desired
    node.style.left = left + "px"
    node.style.top = top + "px"
    node.dataset.side = left + w / 2 < width / 2 ? "left" : "right"
    node.dataset.direction = top + h / 2 < (innerHeight + topInset) / 2 ? "down" : "up"
    const room = node.dataset.direction === "down" ? innerHeight - top - h : top - topInset
    node.style.setProperty("--menu-height", Math.max(52, room - 20) + "px")
    placed.push({ left, right: left + w, top, bottom: top + h })
  }
}

function place(node: HTMLElement, p: Position | null) {
  delete node.dataset.moving
  delete node.dataset.edge
  if (p) {
    const edge = p.x === 0 ? "left" : p.x === 1 ? "right" : null
    if (edge) node.dataset.edge = edge
    node.dataset.x = String(p.x)
    node.dataset.y = String(p.y)
    node.dataset.moved = String(p.moved)
  } else {
    delete node.dataset.moved
    delete node.dataset.side
    delete node.dataset.direction
    node.style.removeProperty("left")
    node.style.removeProperty("top")
    node.style.removeProperty("--menu-height")
  }
  arrange()
}

export function DesktopShortcut({ name, children, className = "", onMoveStart }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const moved = useRef(false)
  const current = useRef<Position | null>(null)
  const key = "gorobo:desktop-shortcut:v1:" + name

  useLayoutEffect(() => {
    const node = root.current!
    current.current = restore(key)
    place(node, current.current)
    const observer = new ResizeObserver(arrange)
    observer.observe(node)
    function cancel() {
      if (!drag.current) return
      drag.current = null
      place(node, current.current)
    }
    window.addEventListener("blur", cancel)
    window.addEventListener("resize", arrange)
    return () => {
      observer.disconnect()
      window.removeEventListener("blur", cancel)
      window.removeEventListener("resize", arrange)
    }
  }, [key])

  function commit(node: HTMLElement, x?: number, y = 0) {
    const width = document.documentElement.clientWidth
    const p =
      x === undefined
        ? null
        : {
            x: x <= 18 ? 0 : x >= width - 18 ? 1 : x / width,
            y: clamp(y / innerHeight, 0, 1),
            moved: Date.now(),
          }
    current.current = p
    place(node, p)
    try {
      if (p) localStorage.setItem(key, JSON.stringify(p))
      else localStorage.removeItem(key)
    } catch {}
  }

  function start(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || drag.current) return
    moved.current = false
    const button = (e.target as Element).closest("button")
    if (!button || button.parentElement !== e.currentTarget) return
    // Moving the button can reveal a draggable product image under the press.
    // Suppress native image dragging so the browser doesn't cancel our pointer.
    if (e.pointerType === "mouse") {
      e.preventDefault()
      button.focus({ preventScroll: true })
    }
    const r = e.currentTarget.getBoundingClientRect()
    button.setPointerCapture(e.pointerId)
    drag.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: r.left + r.width / 2 - e.clientX,
      offsetY: r.top + r.height / 2 - e.clientY,
    }
  }

  function move(e: PointerEvent<HTMLDivElement>, release = false) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (release) drag.current = null
    const node = e.currentTarget
    if (!moved.current) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 6) return
      moved.current = true
      onMoveStart?.()
      node.dataset.moving = ""
      delete node.dataset.edge
    }
    const width = document.documentElement.clientWidth
    const x = e.clientX + d.offsetX,
      y = e.clientY + d.offsetY
    if (release) {
      // Dock by the pointer, even if the user grabbed one end of a wide button.
      commit(node, e.clientX <= 18 || e.clientX >= width - 18 ? e.clientX : clamp(x, 19, width - 19), y)
      return
    }
    node.style.left = clamp(x - node.offsetWidth / 2, 0, width - node.offsetWidth) + "px"
    node.style.top = clamp(y - node.offsetHeight / 2, topInset, innerHeight - node.offsetHeight - gap) + "px"
  }

  return (
    <div
      ref={root}
      data-desktop-shortcut={name}
      className={`store-desktop-shortcut ${styles.shortcut} ${className}`}
      onPointerDown={start}
      onPointerMove={(e) => move(e)}
      onPointerUp={(e) => move(e, true)}
      onLostPointerCapture={(e) => {
        if (e.pointerId !== drag.current?.id) return
        drag.current = null
        place(e.currentTarget, current.current)
      }}
      onClickCapture={(e) => {
        if (moved.current && e.detail !== 0) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
      onKeyDown={(e) => {
        if (
          (e.target as Element).parentElement !== e.currentTarget ||
          drag.current ||
          e.altKey ||
          e.metaKey ||
          e.ctrlKey
        )
          return
        const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")
        const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")
        if (!dx && !dy && e.key !== "Home") return
        e.preventDefault()
        onMoveStart?.()
        const node = e.currentTarget
        const r = node.getBoundingClientRect()
        if (e.key === "Home") return commit(node)
        const width = document.documentElement.clientWidth
        let x = r.left + r.width / 2 + dx * 48
        if (!dx && node.dataset.edge) x = Number(node.dataset.x) * width
        if (dx < 0 && r.left <= gap) x = 0
        if (dx > 0 && r.right >= width - gap) x = width
        commit(node, x, r.top + r.height / 2 + dy * 48)
      }}
    >
      {children}
    </div>
  )
}
