"use client"

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { getOrderSoundsEnabled, primeOrderAudio } from "@/lib/order-sounds"
import { playLanding, playPickAndPlace } from "@/lib/store-sounds"
import { CLAW_PICTURES, ENDS, GRIPS, LANDS, GONE, PickAndPlace, type Flight } from "./PickAndPlace"
import styles from "./moments.module.css"

const emptySubscribe = () => () => {}
const useIsClient = () => useSyncExternalStore(emptySubscribe, () => true, () => false)

/** More clicks than this at once still fill the cart, without another gripper. */
const MAX_FLIGHTS = 3

type TriggerFlyToCart = (
  sourceElement: HTMLElement | null,
  imageSrc?: string,
  fallbackElement?: HTMLElement | null,
  quantity?: number,
  silent?: boolean,
) => void

interface CartMotion {
  isCartBouncing: boolean
  cartRippleKey: number
  lastAddedAt: number
  registerCartButton: (el: HTMLElement | null) => void
}

const TriggerContext = createContext<TriggerFlyToCart>(() => {})
const FlyToCartContext = createContext<CartMotion>({
  isCartBouncing: false,
  cartRippleKey: 0,
  lastAddedAt: 0,
  registerCartButton: () => {},
})

/** For cart buttons: how the cart reacts when a part lands. */
export const useFlyToCart = () => useContext(FlyToCartContext)

/** For add buttons. Never changes, so product cards do not re-render with each flight. */
export const useFlyToCartTrigger = () => useContext(TriggerContext)

/** `headerHeight` hides a part that has scrolled under the header; the cart button may be in it. */
function isRectVisibleInViewport(rect: DOMRect, headerHeight = 48): boolean {
  if (typeof window === "undefined") return false
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > headerHeight &&
    rect.top < window.innerHeight - 12 &&
    rect.right > 0 &&
    rect.left < window.innerWidth
  )
}

function pickBestTargetRect(registeredEl: HTMLElement | null): DOMRect | null {
  const candidates: (Element | null)[] = [
    registeredEl,
    document.querySelector('[data-floating-cart="true"]'),
    document.querySelector("#floating-cart-button"),
    document.querySelector('[data-sticky-cart="true"]'),
    document.querySelector('button[title="View Cart"]'),
    document.querySelector('button[title="Cart"]'),
  ]

  for (const el of candidates) {
    if (!el) continue
    const rect = el.getBoundingClientRect()
    if (isRectVisibleInViewport(rect, 0)) {
      return rect
    }
  }
  return null
}

/** Draws the flights. Keeps its own state so that only this layer re-renders. */
function FlightLayer({ launchRef }: { launchRef: React.RefObject<((flight: Flight) => void) | null> }) {
  const [flights, setFlights] = useState<Flight[]>([])

  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>()
    launchRef.current = (flight) => {
      setFlights((all) => [...all, flight])
      const timer = setTimeout(() => {
        timers.delete(timer)
        setFlights((all) => all.filter((f) => f.id !== flight.id))
      }, ENDS * 1000 + 50)
      timers.add(timer)
    }
    return () => {
      launchRef.current = null
      timers.forEach(clearTimeout)
    }
  }, [launchRef])

  return createPortal(
    <div data-fly-to-cart-portal="true" className={styles.layer} aria-hidden="true">
      {flights.map((flight) => <PickAndPlace key={flight.id} {...flight} />)}
    </div>,
    document.body,
  )
}

export function FlyToCartProvider({ children }: { children: React.ReactNode }) {
  const [isCartBouncing, setIsCartBouncing] = useState(false)
  const [cartRippleKey, setCartRippleKey] = useState(0)
  const [lastAddedAt, setLastAddedAt] = useState(0)
  const mounted = useIsClient()
  const cartButtonRef = useRef<HTMLElement | null>(null)
  const bounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const launchRef = useRef<((flight: Flight) => void) | null>(null)
  const flights = useRef(new Set<ReturnType<typeof setTimeout>[]>())
  const flightId = useRef(0)

  useEffect(() => {
    const underWay = flights.current
    // The gripper (10 KB) should be there for the first click.
    const preload = setTimeout(() => CLAW_PICTURES.forEach((src) => { new Image().src = src }), 2500)
    return () => {
      clearTimeout(preload)
      underWay.forEach((timers) => timers.forEach(clearTimeout))
      if (bounceTimerRef.current) clearTimeout(bounceTimerRef.current)
    }
  }, [])

  const registerCartButton = useCallback((el: HTMLElement | null) => {
    cartButtonRef.current = el
  }, [])

  const triggerCartImpact = useCallback(() => {
    if (bounceTimerRef.current) clearTimeout(bounceTimerRef.current)
    setIsCartBouncing(true)
    setCartRippleKey((k) => k + 1)
    setLastAddedAt(Date.now())
    bounceTimerRef.current = setTimeout(() => {
      setIsCartBouncing(false)
    }, 650)
  }, [])

  const triggerFlyToCart = useCallback<TriggerFlyToCart>(
    (sourceElement, imageSrc, fallbackElement, quantity = 1, silent = false) => {
      if (typeof window === "undefined") return

      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      const cartRect = pickBestTargetRect(cartButtonRef.current)
      const visible = [sourceElement, fallbackElement].find((el) => el && isRectVisibleInViewport(el.getBoundingClientRect()))
      const source = visible ?? sourceElement ?? fallbackElement
      const flies = !still && !!cartRect && !!source && flights.current.size < MAX_FLIGHTS

      // Browsers only allow sound that starts from the click itself.
      if (!silent && getOrderSoundsEnabled("customer")) {
        void primeOrderAudio().then((ready) => {
          if (!ready) return
          if (flies) playPickAndPlace(GRIPS, LANDS)
          else playLanding()
        })
      }

      if (cartRect && source) {
        const from = source.getBoundingClientRect()
        launchRef.current?.({
          id: ++flightId.current,
          from: [from.left + from.width / 2, from.top + from.height / 2],
          cart: [cartRect.left + cartRect.width / 2, cartRect.top + cartRect.height / 2],
          image: imageSrc,
          quantity,
          still: !flies, // only the "+1"
        })
      }
      if (!flies) {
        triggerCartImpact()
        return
      }
      const timers = [
        setTimeout(triggerCartImpact, LANDS * 1000),
        setTimeout(() => flights.current.delete(timers), GONE * 1000),
      ]
      flights.current.add(timers)
    },
    [triggerCartImpact],
  )

  const motion = useMemo(
    () => ({ isCartBouncing, cartRippleKey, lastAddedAt, registerCartButton }),
    [isCartBouncing, cartRippleKey, lastAddedAt, registerCartButton],
  )

  return (
    <TriggerContext.Provider value={triggerFlyToCart}>
      <FlyToCartContext.Provider value={motion}>
        {children}
        {mounted && <FlightLayer launchRef={launchRef} />}
      </FlyToCartContext.Provider>
    </TriggerContext.Provider>
  )
}
