"use client"

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { getOrderSoundsEnabled, primeOrderAudio } from "@/lib/order-sounds"
import { playLanding, playPickAndPlace } from "@/lib/store-sounds"
import { ENDS, LANDS, LIFTS, PhotoFlight, type Flight } from "./PhotoFlight"
import styles from "./moments.module.css"

const emptySubscribe = () => () => {}
const useIsClient = () => useSyncExternalStore(emptySubscribe, () => true, () => false)

/** More clicks than this at once still fill the cart, without another photo in the air. */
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

/** The icon of the cart button that is on the screen. */
function pickCartIcon(registeredEl: HTMLElement | null): Element | null {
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
    if (isRectVisibleInViewport(el.getBoundingClientRect(), 0)) return el.querySelector("svg") ?? el
  }
  return null
}

/** Size of a photo that is not on the page, such as the one for a whole kit. */
const TILE = 72

/** Most of it is on the screen, below the header. A copy of a half-hidden photo would pop up over the header. */
function isMostlyVisible({ top, bottom, height }: DOMRect, headerHeight = 56) {
  return Math.min(bottom, window.innerHeight) - Math.max(top, headerHeight) > height * 0.75
}

/** The product's photo inside `source`, if it has loaded and can be seen. */
function findPhoto(source: HTMLElement | null | undefined, image?: string): DOMRect | null {
  if (!source || !image) return null
  const pictures = source instanceof HTMLImageElement ? [source] : Array.from(source.querySelectorAll("img"))
  for (const el of pictures) {
    const rect = el.getAttribute("src") === image && el.naturalWidth ? el.getBoundingClientRect() : null
    if (rect && isRectVisibleInViewport(rect) && isMostlyVisible(rect)) return rect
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
      {flights.map((flight) => <PhotoFlight key={flight.id} {...flight} />)}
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
    return () => {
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
      const cart = pickCartIcon(cartButtonRef.current)
      const photo = findPhoto(sourceElement, imageSrc)
      // Without a photo on the page, the flight starts at the button that was pressed.
      const source = fallbackElement ?? sourceElement
      const flies = !still && !!cart && !!(photo ?? source) && flights.current.size < MAX_FLIGHTS

      // Browsers only allow sound that starts from the click itself.
      if (!silent && getOrderSoundsEnabled("customer")) {
        void primeOrderAudio().then((ready) => {
          if (!ready) return
          if (flies) playPickAndPlace(LIFTS, LANDS)
          else playLanding()
        })
      }

      if (cart && (photo ?? source)) {
        const { left, top, width, height } = photo ?? source!.getBoundingClientRect()
        launchRef.current?.({
          id: ++flightId.current,
          from: photo
            ? { left, top, width, height }
            : { left: left + (width - TILE) / 2, top: top + (height - TILE) / 2, width: TILE, height: TILE },
          cart,
          image: imageSrc?.includes("placeholder") ? undefined : imageSrc,
          loaded: !!photo,
          quantity,
          still: !flies,
        })
      }
      if (!flies) {
        triggerCartImpact()
        return
      }
      const timers = [
        setTimeout(triggerCartImpact, LANDS * 1000),
        setTimeout(() => flights.current.delete(timers), LANDS * 1000 + 50),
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
