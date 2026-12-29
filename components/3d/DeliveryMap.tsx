"use client"

import Link from "next/link"
import { useCallback, useState } from "react"
import { ArrowRight, Pause, Play } from "lucide-react"
import { hubsToShow } from "@/lib/delivery-map"
import { HubMap } from "./HubMap"
import { useReducedMotion, useSceneTier } from "./scene-tier"
import { useDeviceAllowsVideo } from "./video-support"
import styles from "./experience.module.css"

const HUBS = hubsToShow(process.env.SHOW_PLACEHOLDER_MEDIA === "1")
const UNCONFIRMED = HUBS.some((h) => !h.confirmed)

/**
 * The hubs on a real map. No order has a GPS position (the couriers do not send one),
 * so there is no rider here. Left out until the shop has confirmed a hub.
 */
export function DeliveryMap({ order = false }: { /** On the page of one order: no tour, which could be taken for the parcel moving. */ order?: boolean }) {
  const [stop, setStop] = useState(-1)
  const [mode, setMode] = useState<"tour" | "paused" | "picked">("tour")
  const reducedMotion = useReducedMotion()
  const tier = useSceneTier()
  const strong = useDeviceAllowsVideo()
  const still = reducedMotion || tier === "off" || tier === "pending" || !strong
  const tour = !order && !still && HUBS.length > 1
  const playing = mode === "tour"
  const onNext = useCallback(() => setStop((s) => (s + 1 < HUBS.length ? s + 1 : -1)), [])
  const pick = useCallback((i: number) => { setMode("picked"); setStop(i) }, [])
  if (!HUBS.length) return null
  const Title = order ? "h3" : "h2"

  return (
    <section className={styles.delivery} data-order={order || undefined} aria-labelledby="delivery-title">
      <HubMap hubs={HUBS} stop={stop} touring={tour && playing} held={mode === "paused"} still={still} onNext={onNext} onPick={pick} />
      <div className={styles.deliveryShade} />
      <div className={styles.deliveryBody}>
        <Title id="delivery-title">Our hubs in Chennai</Title>
        <p>
          {order
            ? "We do not get live positions from riders, so this map shows our hubs and not your parcel."
            : "Choose a hub to see its area. Buzz Delivery is for Chennai, and a courier brings orders to the rest of India."}
        </p>
        <ul>
          {HUBS.length > 1 && <li><button type="button" aria-current={stop < 0 || undefined} onClick={() => pick(-1)}>All hubs</button></li>}
          {HUBS.map((hub, i) => (
            <li key={hub.id}>
              <button type="button" aria-current={i === stop || undefined} onClick={() => pick(i)}>{hub.name} <small>{hub.pincode}</small></button>
            </li>
          ))}
        </ul>
        {!order && (
          <div className={styles.actions}>
            <Link href="/track" className={styles.secondary}>Track an order <ArrowRight className="size-4" aria-hidden="true" /></Link>
            {tour && (
              <button type="button" className={styles.missionPause} aria-label={playing ? "Pause the map" : "Play the map"} onClick={() => setMode(playing ? "paused" : "tour")}>
                {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
              </button>
            )}
          </div>
        )}
        <p className={styles.mapCredit}>
          Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>, TomTom,{" "}
          <a href="https://overturemaps.org" target="_blank" rel="noopener noreferrer">Overture Maps Foundation</a>
        </p>
      </div>
      {UNCONFIRMED && <p className={styles.placeholderMark}>Preview only. These hubs are not confirmed yet.</p>}
    </section>
  )
}

/** The same map as a card on the page of one order, which lies outside the homepage's dark frame. */
export function OrderHubMap() {
  return HUBS.length > 0 && <div className={`${styles.experience} ${styles.orderMap}`}><DeliveryMap order /></div>
}
