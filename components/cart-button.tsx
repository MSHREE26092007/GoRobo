"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, ShoppingCart } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { Button } from "@amazecontinuityprojects/amazeui"
import { useCart } from "@/components/cart-context"
import { DesktopShortcut } from "./desktop-shortcut"
import { CartPointer } from "./cart-pointer"
import { useFlyToCart } from "@/components/motion/FlyToCartContext"
import { formatINR } from "@/lib/products"

export function CartButton() {
  const router = useRouter()
  const { count } = useCart()
  const { isCartBouncing } = useFlyToCart()

  return (
    <motion.div
      animate={isCartBouncing ? { scale: [1, 1.3, 0.9, 1.08, 1] } : { scale: 1 }}
      transition={{ duration: 0.4 }}
      className="inline-block"
    >
      <Button
        variant="outline"
        size="icon-sm"
        className="relative"
        aria-label={count > 0 ? `Open cart, ${count} items` : "Open cart"}
        title="Cart"
        onClick={() => router.push("/cart")}
      >
        <ShoppingCart className="size-4" aria-hidden="true" />
        {count > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 overflow-hidden items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={count}
                initial={{ y: -8, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 8, opacity: 0 }}
                transition={{ type: "spring", stiffness: 360, damping: 20 }}
                className="inline-block"
              >
                {count > 99 ? "99+" : count}
              </motion.span>
            </AnimatePresence>
          </span>
        )}
      </Button>
    </motion.div>
  )
}

export function StickyCartButton() {
  const router = useRouter()
  const { count, total } = useCart()
  const { isCartBouncing, cartRippleKey } = useFlyToCart()

  return (
    <motion.button
      type="button"
      data-sticky-cart="true"
      onClick={() => router.push("/cart")}
      aria-label={count > 0 ? `Open cart, ${count} items` : "Open cart"}
      title="View Cart"
      animate={
        isCartBouncing
          ? { scale: [1, 1.12, 0.95, 1.04, 1] }
          : { scale: 1 }
      }
      transition={{ duration: 0.42, ease: "easeOut" }}
      className={`relative flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer shrink-0 ${
        count > 0
          ? "border-emerald-500/50 bg-emerald-600 text-white shadow-md shadow-emerald-500/20 hover:bg-emerald-500"
          : "border-border/80 bg-secondary/60 text-foreground hover:bg-secondary"
      }`}
    >
      <AnimatePresence>
        {cartRippleKey > 0 && (
          <motion.span
            key={cartRippleKey}
            initial={{ scale: 1, opacity: 0.7 }}
            animate={{ scale: 1.5, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45 }}
            className="pointer-events-none absolute inset-0 rounded-full border border-emerald-400"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>
      <ShoppingCart className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="hidden xs:inline sm:inline">Cart</span>
      {count > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-black/20 px-1.5 py-0.5 font-mono text-[11px] leading-none">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={count}
              initial={{ y: -6, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 6, opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 22 }}
              className="inline-block"
            >
              {count > 99 ? "99+" : count}
            </motion.span>
          </AnimatePresence>
          <span className="hidden lg:inline opacity-80">&middot; {formatINR(total)}</span>
        </span>
      )}
    </motion.button>
  )
}

export function FloatingCartButton() {
  const router = useRouter()
  const { count, total } = useCart()
  const { isCartBouncing, cartRippleKey, registerCartButton } = useFlyToCart()
  const btnRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    registerCartButton(btnRef.current)
    return () => registerCartButton(null)
  }, [registerCartButton])

  return (
    <>
      <CartPointer />
      <DesktopShortcut name="cart">
        <AnimatePresence>
          {cartRippleKey > 0 && (
            <motion.span
              key={cartRippleKey}
              initial={{ scale: 1, opacity: 0.9 }}
              animate={{ scale: 2.1, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.58, ease: "easeOut" }}
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-primary bg-primary/20 shadow-[0_0_24px_var(--theme-accent,rgba(16,185,129,0.5))]"
              aria-hidden="true"
            />
          )}
        </AnimatePresence>

        <motion.button
          ref={btnRef}
          id="floating-cart-button"
          data-floating-cart="true"
          type="button"
          onClick={() => router.push("/cart")}
          aria-label={count > 0 ? `View Cart, ${count} items` : "View Cart"}
          title="View cart · Drag to move or dock at an edge · Home to reset"
          animate={
            isCartBouncing
              ? {
                  scale: [1, 1.18, 0.92, 1.06, 1],
                  rotate: [0, -4, 4, -2, 0],
                }
              : { scale: 1, rotate: 0 }
          }
          transition={{ duration: 0.45, ease: "easeInOut" }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className={`relative flex h-12 items-center justify-center rounded-full shadow-2xl backdrop-blur-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            count > 0
              ? "gap-2.5 bg-emerald-600 px-4 text-white border-2 border-emerald-400/50 shadow-emerald-500/30 hover:bg-emerald-500"
              : "w-12 bg-card border-2 border-primary/40 text-foreground hover:bg-secondary"
          }`}
        >
          <div className="relative flex items-center justify-center">
            <ShoppingCart className="size-5 shrink-0" aria-hidden="true" />
            {count > 0 && (
              <span data-cart-count="" className="ml-1.5 inline-flex h-5 min-w-5 overflow-hidden items-center justify-center rounded-full bg-white px-1.5 text-[11px] font-black leading-none text-emerald-700 shadow-xs">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={count}
                    initial={{ y: -10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 10, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 360, damping: 20 }}
                    className="inline-block"
                  >
                    {count > 99 ? "99+" : count}
                  </motion.span>
                </AnimatePresence>
              </span>
            )}
          </div>

          {count > 0 && (
            <div data-shortcut-label="" className="hidden sm:flex items-center gap-1.5 text-xs font-bold leading-none whitespace-nowrap">
              <span className="font-mono">{formatINR(total)}</span>
              <span className="opacity-80">&middot; View Cart</span>
              <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
            </div>
          )}
        </motion.button>
      </DesktopShortcut>
    </>
  )
}
