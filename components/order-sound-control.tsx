"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import { Play, Volume2, VolumeX } from "lucide-react"
import {
  getOrderSoundsEnabled,
  isOrderAudioReady,
  listenForOrderSoundUnlock,
  playOrderSound,
  primeOrderAudio,
  setOrderSoundsEnabled,
  subscribeToOrderSounds,
  type OrderSound,
  type OrderSoundAudience,
} from "@/lib/order-sounds"
import { playLanding } from "@/lib/store-sounds"

const enabledOnServer = () => true
const notReadyOnServer = () => false

export function useOrderSounds(audience: OrderSoundAudience) {
  const getEnabled = useCallback(() => getOrderSoundsEnabled(audience), [audience])
  const enabled = useSyncExternalStore(subscribeToOrderSounds, getEnabled, enabledOnServer)
  const ready = useSyncExternalStore(subscribeToOrderSounds, isOrderAudioReady, notReadyOnServer)
  useEffect(() => listenForOrderSoundUnlock(audience), [audience])
  const setEnabled = useCallback((value: boolean) => setOrderSoundsEnabled(audience, value), [audience])
  const play = useCallback((sound: OrderSound, dedupeKey?: string) => playOrderSound(audience, sound, dedupeKey), [audience])
  return { enabled, ready, setEnabled, play, prime: primeOrderAudio }
}

/** Small switch for the shop header. Same setting as the order sounds. */
export function StoreSoundToggle() {
  const getEnabled = useCallback(() => getOrderSoundsEnabled("customer"), [])
  const enabled = useSyncExternalStore(subscribeToOrderSounds, getEnabled, enabledOnServer)
  const label = enabled ? "Turn shop sounds off" : "Turn shop sounds on"

  function toggle() {
    setOrderSoundsEnabled("customer", !enabled)
    if (!enabled) void primeOrderAudio().then((ready) => { if (ready) playLanding() })
  }

  return (
    <button
      type="button"
      data-order-sound-control
      onClick={toggle}
      aria-label={label}
      title={label}
      className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border/80 bg-secondary/60 text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
    >
      {enabled ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4 text-muted-foreground" aria-hidden="true" />}
    </button>
  )
}

export function OrderSoundControl({ audience, compact = false, className = "" }: {
  audience: OrderSoundAudience
  compact?: boolean
  className?: string
}) {
  const { enabled, ready, setEnabled, prime, play } = useOrderSounds(audience)
  const [notice, setNotice] = useState("")

  async function enableAndTest() {
    setEnabled(true)
    const started = await prime()
    setNotice(started ? "" : "Sound could not start. Tap to try again.")
    if (started) play(audience === "admin" ? "new-order" : "order-placed")
  }

  function toggle() {
    if (enabled && ready) {
      setEnabled(false)
      setNotice("")
    } else {
      void enableAndTest()
    }
  }

  const label = !enabled ? "Sounds off" : ready ? "Sounds on" : "Enable sounds"
  const style = audience === "admin"
    ? "border-white/15 bg-white/5 text-white/80 hover:bg-white/10"
    : "border-border bg-card text-foreground hover:bg-muted"

  return (
    <div data-order-sound-control className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={enabled && ready}
        aria-label={enabled && ready ? "Mute order notification sounds" : "Enable order notification sounds"}
        title="Order alerts while this page is open. Your preference is saved on this device."
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${style}`}
      >
        {enabled ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}
        {label}
      </button>
      {enabled && (
        <button
          type="button"
          onClick={() => void enableAndTest()}
          aria-label="Test order notification sound"
          title="Test sound"
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${style}`}
        >
          <Play className="size-3.5" aria-hidden="true" />
          {!compact && "Test sound"}
        </button>
      )}
      {notice && <span role="status" className="w-full text-xs text-amber-500">{notice}</span>}
    </div>
  )
}
