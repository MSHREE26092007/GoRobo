"use client"

export type OrderSoundAudience = "customer" | "admin"
export type OrderSound = "order-placed" | "new-order" | "status-update" | "delivered" | "cancelled"

const preferenceKeys: Record<OrderSoundAudience, string> = {
  customer: "gorobo:customer-order-sounds:v1",
  admin: "gorobo:admin-order-sounds:v1",
}
const memoryPreferences: Record<OrderSoundAudience, boolean> = { customer: true, admin: true }
const failedPreferenceWrites = new Set<OrderSoundAudience>()
const listeners = new Set<() => void>()
const playedEvents = new Set<string>()
const activeTones = new Map<OscillatorNode, { gain: GainNode; audience: OrderSoundAudience }>()
let audioContext: AudioContext | null = null
let lastPlayedAt = -Infinity

function emitChange() {
  listeners.forEach((listener) => listener())
}

export function getOrderSoundsEnabled(audience: OrderSoundAudience): boolean {
  if (typeof window === "undefined") return true
  if (failedPreferenceWrites.has(audience)) return memoryPreferences[audience]
  try {
    const stored = window.localStorage.getItem(preferenceKeys[audience])
    memoryPreferences[audience] = stored !== "off"
  } catch {
    // Private browsing or blocked storage must never interrupt ordering.
  }
  return memoryPreferences[audience]
}

export function isOrderAudioReady(): boolean {
  return audioContext?.state === "running"
}

function stopTones(audience: OrderSoundAudience) {
  activeTones.forEach(({ gain, audience: owner }, oscillator) => {
    if (owner !== audience) return
    try {
      oscillator.stop()
      oscillator.disconnect()
      gain.disconnect()
    } catch {
      // A short tone may have ended already.
    }
    activeTones.delete(oscillator)
  })
}

export function setOrderSoundsEnabled(audience: OrderSoundAudience, enabled: boolean) {
  memoryPreferences[audience] = enabled
  try {
    window.localStorage.setItem(preferenceKeys[audience], enabled ? "on" : "off")
    failedPreferenceWrites.delete(audience)
  } catch {
    // The preference still works in memory when storage is unavailable.
    failedPreferenceWrites.add(audience)
  }
  if (!enabled) stopTones(audience)
  emitChange()
}

function onStorage(event: StorageEvent) {
  for (const audience of ["customer", "admin"] as const) {
    if (event.key !== null && event.key !== preferenceKeys[audience]) continue
    memoryPreferences[audience] = event.newValue !== "off"
    failedPreferenceWrites.delete(audience)
    if (!getOrderSoundsEnabled(audience)) stopTones(audience)
  }
  emitChange()
}

export function subscribeToOrderSounds(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1 && typeof window !== "undefined") {
    window.addEventListener("storage", onStorage)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage)
    }
  }
}

/** Call synchronously from a click, key press, or touch before awaiting an API. */
export function primeOrderAudio(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false)
  try {
    const AudioContextClass = window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioContextClass) return Promise.resolve(false)
    if (!audioContext || audioContext.state === "closed") {
      audioContext = new AudioContextClass()
      audioContext.onstatechange = emitChange
    }
    const context = audioContext
    if (context.state === "running") {
      emitChange()
      return Promise.resolve(true)
    }
    return context.resume().then(() => {
      emitChange()
      return context.state === "running"
    }).catch(() => false)
  } catch {
    return Promise.resolve(false)
  }
}

/** The running audio context, or null while sound is off, blocked or unsupported. */
export function getOrderAudioContext(audience: OrderSoundAudience): AudioContext | null {
  return getOrderSoundsEnabled(audience) && isOrderAudioReady() ? audioContext : null
}

/** No queued playback: old events must not ring later when a browser unlocks audio. */
export function playOrderSound(audience: OrderSoundAudience, sound: OrderSound, dedupeKey?: string): boolean {
  if (!getOrderSoundsEnabled(audience) || !isOrderAudioReady() || !audioContext) return false
  const eventKey = dedupeKey ? `${audience}:${dedupeKey}` : null
  if (eventKey && playedEvents.has(eventKey)) return false
  const now = Date.now()
  if (now - lastPlayedAt < 1200) return false

  // Original, gently enveloped notes; no media downloads or third-party audio.
  const melodies: Record<OrderSound, readonly (readonly [number, number, number])[]> = {
    "order-placed": [[659.25, 0, 0.18], [783.99, 0.11, 0.18], [1046.5, 0.22, 0.24], [1318.51, 0.36, 0.55], [1046.5, 0.36, 0.55]],
    "new-order": [[783.99, 0, 0.16], [1046.5, 0.19, 0.22], [783.99, 0.48, 0.16], [1046.5, 0.67, 0.3]],
    "status-update": [[659.25, 0, 0.18], [880, 0.16, 0.28]],
    delivered: [[523.25, 0, 0.18], [659.25, 0.12, 0.18], [783.99, 0.24, 0.2], [1046.5, 0.4, 0.4]],
    cancelled: [[440, 0, 0.22], [349.23, 0.22, 0.32]],
  }

  try {
    const start = audioContext.currentTime + 0.025
    for (const [frequency, offset, duration] of melodies[sound]) {
      const oscillator = audioContext.createOscillator()
      const gain = audioContext.createGain()
      const at = start + offset
      oscillator.type = "sine"
      oscillator.frequency.setValueAtTime(frequency, at)
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(sound === "new-order" ? 0.15 : 0.1, at + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.001, at + duration)
      oscillator.connect(gain)
      gain.connect(audioContext.destination)
      activeTones.set(oscillator, { gain, audience })
      oscillator.onended = () => {
        oscillator.disconnect()
        gain.disconnect()
        activeTones.delete(oscillator)
      }
      oscillator.start(at)
      oscillator.stop(at + duration + 0.025)
    }
    lastPlayedAt = now
    if (eventKey) {
      playedEvents.add(eventKey)
      if (playedEvents.size > 256) playedEvents.delete(playedEvents.values().next().value!)
    }
    return true
  } catch {
    stopTones(audience)
    return false
  }
}

export function listenForOrderSoundUnlock(audience: OrderSoundAudience) {
  if (typeof document === "undefined") return () => {}
  const unlock = (event: Event) => {
    // The explicit controls handle their own gesture, before their async work.
    const target = event.target as Element | null
    if (target?.closest?.("[data-order-sound-control]")) return
    if (getOrderSoundsEnabled(audience) && !isOrderAudioReady()) void primeOrderAudio()
  }
  document.addEventListener("pointerdown", unlock, { passive: true })
  document.addEventListener("touchend", unlock, { passive: true })
  document.addEventListener("keydown", unlock)
  return () => {
    document.removeEventListener("pointerdown", unlock)
    document.removeEventListener("touchend", unlock)
    document.removeEventListener("keydown", unlock)
  }
}
