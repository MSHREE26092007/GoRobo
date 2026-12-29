import { useEffect, useRef, useState, type PointerEvent } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowUp,
  Bot,
  ChevronLeft,
  ChevronRight,
  Mail,
  MessageCircle,
  Mic,
  Plus,
  Radio,
  ShoppingCart,
  X,
} from "lucide-react"
import { useCart } from "./cart-context"
import { useVoiceAgent } from "./voice/VoiceAgentContext"
import { CONTACT_EMAIL, WHATSAPP_CHANNEL_URL, buildGeneralInquiryUrl } from "@/lib/contact"
import { formatINR } from "@/lib/products"
import styles from "./mobile-shortcuts.module.css"

const key = "gorobo:shortcuts:v1"
type Position = { x: number; y: number; tucked: boolean }
const clamp = (n: number) => Math.min(1, Math.max(0, n))

// Fractions of the usable area survive rotation and changes to the browser bars.
function restore(): Position | null {
  try {
    const p = JSON.parse(localStorage.getItem(key) || "null")
    if (Number.isFinite(p?.x) && Number.isFinite(p?.y) && typeof p.tucked === "boolean")
      return { x: clamp(p.x), y: clamp(p.y), tucked: p.tucked }
  } catch {}
  return null
}

export function MobileShortcuts({ onChat, compact }: { onChat: () => void; compact: boolean }) {
  const { count, total, lines } = useCart()
  const { openVoiceAgent, isOpen: voiceOpen } = useVoiceAgent()
  const router = useRouter()
  const [point, setPoint] = useState<Position>({ x: 1, y: 0.8, tucked: compact })
  const [open, setOpen] = useState(false)
  const area = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const drag = useRef<{
    id: number
    startX: number
    startY: number
    offsetX: number
    offsetY: number
    bounds: DOMRect
    original: Position
  } | null>(null)
  const moved = useRef(false)
  const touch = useRef(false)
  const left = point.x < 0.5

  useEffect(() => {
    const saved = restore()
    if (saved) {
      setPoint(saved)
      return
    }
    // A new visitor gets a quieter edge tab once they start browsing.
    // Once positioned by hand, the control stays exactly where it was put.
    function firstScroll() {
      if (!drag.current && !restore()) setPoint((p) => ({ ...p, tucked: true }))
    }
    window.addEventListener("scroll", firstScroll, { once: true, passive: true })
    return () => window.removeEventListener("scroll", firstScroll)
  }, [])
  useEffect(() => {
    if (!open) return
    const closeOutside = (event: Event) => {
      if (!(event.target instanceof Node) || !area.current?.contains(event.target)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener("pointerdown", closeOutside, true)
    document.addEventListener("focusin", closeOutside)
    document.addEventListener("scroll", closeOutside, true)
    document.addEventListener("keydown", escape)
    window.addEventListener("resize", closeOutside)
    return () => {
      document.removeEventListener("pointerdown", closeOutside, true)
      document.removeEventListener("focusin", closeOutside)
      document.removeEventListener("scroll", closeOutside, true)
      document.removeEventListener("keydown", escape)
      window.removeEventListener("resize", closeOutside)
    }
  }, [open])

  function commit(p: Position) {
    setPoint(p)
    try {
      localStorage.setItem(key, JSON.stringify(p))
    } catch {}
  }
  // Touch browsers can suppress the compatibility click after an edge drag.
  // Toggle on pointer release and suppress the extra tap on whatever is underneath.
  useEffect(() => {
    const button = trigger.current
    if (!button) return
    const preventGhostTap = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault()
    }
    button.addEventListener("touchend", preventGhostTap, { passive: false })
    return () => button.removeEventListener("touchend", preventGhostTap)
  }, [voiceOpen])

  function toggle() {
    if (point.tucked) commit({ ...point, tucked: false })
    setOpen((value) => !value)
  }

  function start(e: PointerEvent<HTMLButtonElement>) {
    if (!area.current || !e.isPrimary || e.button !== 0) return
    touch.current = e.pointerType === "touch"
    moved.current = false
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - r.left - r.width / 2,
      offsetY: e.clientY - r.top - r.height / 2,
      bounds: area.current.getBoundingClientRect(),
      original: point,
    }
  }
  function move(e: PointerEvent<HTMLButtonElement>, release = false) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!moved.current && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 7) return
    moved.current = true
    setOpen(false)
    const cx = e.clientX - d.offsetX - d.bounds.left
    const cy = e.clientY - d.offsetY - d.bounds.top
    const x = clamp((cx - 24) / Math.max(1, d.bounds.width - 48))
    const y = clamp((cy - 24) / Math.max(1, d.bounds.height - 48))
    const edge = cx < 10 || cx > d.bounds.width - 10
    const p = { x, y, tucked: release && edge }
    if (release) commit(p)
    else setPoint(p)
  }
  function tuck() {
    setOpen(false)
    commit({ x: left ? 0 : 1, y: point.y, tucked: true })
    trigger.current?.focus()
  }
  if (voiceOpen) return null
  const x = open || point.tucked ? (left ? 0 : 100) : point.x * 100
  const y = point.y * 100
  const Icon = point.tucked ? (left ? ChevronRight : ChevronLeft) : open ? X : Plus
  return (
    <div ref={area} className={styles.area} data-mobile-shortcuts="" data-side={left ? "left" : "right"}>
      <button
        type="button"
        ref={trigger}
        className={styles.trigger}
        data-tucked={point.tucked}
        aria-label={point.tucked ? "Show quick actions" : open ? "Close quick actions" : "Quick actions"}
        aria-expanded={open}
        aria-controls={open ? "store-quick-actions" : undefined}
        aria-describedby="store-move-hint"
        style={{ left: x + "%", top: y + "%", transform: "translate(-" + x + "%,-" + y + "%)" }}
        onPointerDown={start}
        onPointerMove={(e) => move(e)}
        onPointerUp={(e) => {
          if (drag.current?.id === e.pointerId) {
            move(e, true)
            drag.current = null
            if (touch.current && !moved.current) toggle()
          }
        }}
        onLostPointerCapture={(e) => {
          if (drag.current?.id === e.pointerId) {
            setPoint(drag.current.original)
            drag.current = null
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (e.detail !== 0 && (moved.current || touch.current)) return
          toggle()
        }}
        onKeyDown={(e) => {
          const dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft")
          const dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")
          if (!dx && !dy) return
          e.preventDefault()
          setOpen(false)
          commit({ x: clamp(point.x + 0.12 * dx), y: clamp(point.y + 0.1 * dy), tucked: false })
        }}
      >
        <Icon size={point.tucked ? 20 : 24} strokeWidth={2.5} aria-hidden="true" />
        {!!count && !open && (
          <span className={styles.count} aria-hidden="true">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>
      <span id="store-move-hint" className="sr-only">
        Drag or use arrow keys to move. Drag to either edge to tuck away.
      </span>
      {open && (
        <div
          id="store-quick-actions"
          role="group"
          aria-label="Store shortcuts"
          className={styles.panel}
          style={{ top: y + "%", transform: "translateY(-" + y + "%)" }}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("button, a")) setOpen(false)
          }}
        >
          <div className={styles.head}>
            <strong>Quick actions</strong>
            <button type="button" onClick={tuck}>
              Tuck away
            </button>
          </div>
          <button className={styles.cart} type="button" onClick={() => router.push("/cart")}>
            <ShoppingCart size={18} />
            <span>View cart ({count})</span>
            <strong>{formatINR(total)}</strong>
          </button>
          {!!lines.length && (
            <div className={styles.parts}>
              {lines
                .slice(-2)
                .reverse()
                .map(({ product, qty }) => (
                  <div key={product.id}>
                    <span>{product.name}</span>
                    <b>× {qty}</b>
                  </div>
                ))}
              {lines.length > 2 && <span>+ {lines.length - 2} more</span>}
            </div>
          )}
          <div className={styles.grid}>
            <button type="button" onClick={onChat}>
              <Bot />
              AI chat
            </button>
            <button type="button" onClick={() => openVoiceAgent()}>
              <Mic />
              AI voice
            </button>
            <a href={buildGeneralInquiryUrl()} target="_blank" rel="noopener noreferrer">
              <MessageCircle />
              WhatsApp
            </a>
            <a href={WHATSAPP_CHANNEL_URL} target="_blank" rel="noopener noreferrer">
              <Radio />
              Join channel
            </a>
            <a href={"mailto:" + CONTACT_EMAIL}>
              <Mail />
              Email
            </a>
            <button
              type="button"
              onClick={() =>
                window.scrollTo({
                  top: 0,
                  behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
                })
              }
            >
              <ArrowUp />
              Back to top
            </button>
          </div>
          <p>Drag the button to move it or slide it to the edge.</p>
        </div>
      )}
    </div>
  )
}
