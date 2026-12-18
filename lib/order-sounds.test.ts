import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const customerKey = "gorobo:customer-order-sounds:v1"
const adminKey = "gorobo:admin-order-sounds:v1"

class FakeStorage {
  values = new Map<string, string>()
  getItem = vi.fn((key: string) => this.values.get(key) ?? null)
  setItem = vi.fn((key: string, value: string) => { this.values.set(key, value) })
}

class FakeGain {
  gain = {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  }
  connect = vi.fn()
  disconnect = vi.fn()
}

class FakeOscillator {
  frequency = { setValueAtTime: vi.fn() }
  type = "sine"
  onended: (() => void) | null = null
  connect = vi.fn()
  disconnect = vi.fn()
  start = vi.fn()
  stop = vi.fn()
}

let contexts: FakeAudioContext[]
let rejectResume: boolean

class FakeAudioContext {
  state: AudioContextState = "suspended"
  currentTime = 10
  destination = {}
  onstatechange: (() => void) | null = null
  oscillators: FakeOscillator[] = []
  gains: FakeGain[] = []
  constructor() { contexts.push(this) }
  resume = vi.fn(async () => {
    if (rejectResume) throw new Error("Autoplay blocked")
    this.state = "running"
    this.onstatechange?.()
  })
  createOscillator = vi.fn(() => {
    const oscillator = new FakeOscillator()
    this.oscillators.push(oscillator)
    return oscillator
  })
  createGain = vi.fn(() => {
    const gain = new FakeGain()
    this.gains.push(gain)
    return gain
  })
}

let storage: FakeStorage
let browser: EventTarget & {
  localStorage: FakeStorage
  AudioContext?: typeof FakeAudioContext
  webkitAudioContext?: typeof FakeAudioContext
}
let page: EventTarget

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-12-18T09:00:00Z"))
  contexts = []
  rejectResume = false
  storage = new FakeStorage()
  browser = Object.assign(new EventTarget(), { localStorage: storage, AudioContext: FakeAudioContext })
  page = new EventTarget()
  vi.stubGlobal("window", browser)
  vi.stubGlobal("document", page)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("order sound behavior", () => {
  it("is safe during server rendering and in browsers without Web Audio", async () => {
    vi.stubGlobal("window", undefined)
    const sound = await import("./order-sounds")
    await expect(sound.primeOrderAudio()).resolves.toBe(false)
    expect(sound.playOrderSound("customer", "order-placed")).toBe(false)
    vi.stubGlobal("window", browser)
    delete browser.AudioContext
    await expect(sound.primeOrderAudio()).resolves.toBe(false)
    expect(sound.playOrderSound("admin", "new-order")).toBe(false)
  })

  it("does not autoplay or queue an old order event before the browser is unlocked", async () => {
    const sound = await import("./order-sounds")
    expect(sound.playOrderSound("customer", "order-placed", "old-order")).toBe(false)
    expect(contexts).toHaveLength(0)
    await expect(sound.primeOrderAudio()).resolves.toBe(true)
    expect(contexts[0].oscillators).toHaveLength(0)
    vi.advanceTimersByTime(5000)
    expect(contexts[0].oscillators).toHaveLength(0)
    expect(sound.playOrderSound("customer", "order-placed", "new-order")).toBe(true)
    expect(contexts[0].oscillators.length).toBeGreaterThan(0)
  })

  it("keeps ordering safe when the browser rejects audio activation", async () => {
    rejectResume = true
    const sound = await import("./order-sounds")
    await expect(sound.primeOrderAudio()).resolves.toBe(false)
    expect(sound.isOrderAudioReady()).toBe(false)
    expect(sound.playOrderSound("admin", "new-order")).toBe(false)
    expect(contexts[0].oscillators).toHaveLength(0)
    rejectResume = false
    await expect(sound.primeOrderAudio()).resolves.toBe(true)
    expect(contexts).toHaveLength(1)
  })

  it("reuses the audio context and can resume it after a browser interruption", async () => {
    const sound = await import("./order-sounds")
    await sound.primeOrderAudio()
    await sound.primeOrderAudio()
    expect(contexts).toHaveLength(1)
    contexts[0].state = "suspended"
    expect(sound.playOrderSound("customer", "delivered")).toBe(false)
    await sound.primeOrderAudio()
    expect(sound.playOrderSound("customer", "delivered")).toBe(true)
    expect(contexts).toHaveLength(1)
  })

  it("supports the prefixed AudioContext used by older Safari browsers", async () => {
    delete browser.AudioContext
    browser.webkitAudioContext = FakeAudioContext
    const sound = await import("./order-sounds")
    await expect(sound.primeOrderAudio()).resolves.toBe(true)
    expect(sound.playOrderSound("customer", "status-update")).toBe(true)
  })

  it("keeps customer and admin preferences separate and restores saved mute", async () => {
    storage.values.set(customerKey, "off")
    storage.values.set(adminKey, "on")
    const sound = await import("./order-sounds")
    await sound.primeOrderAudio()
    expect(sound.getOrderSoundsEnabled("customer")).toBe(false)
    expect(sound.getOrderSoundsEnabled("admin")).toBe(true)
    expect(sound.playOrderSound("customer", "order-placed")).toBe(false)
    expect(sound.playOrderSound("admin", "new-order")).toBe(true)
    sound.setOrderSoundsEnabled("admin", false)
    expect(storage.values.get(adminKey)).toBe("off")
    sound.setOrderSoundsEnabled("customer", true)
    expect(storage.values.get(customerKey)).toBe("on")
    expect(sound.getOrderSoundsEnabled("admin")).toBe(false)
  })

  it("honors mute in memory when browser storage is unavailable", async () => {
    storage.getItem.mockImplementation(() => { throw new Error("Storage blocked") })
    storage.setItem.mockImplementation(() => { throw new Error("Storage blocked") })
    const sound = await import("./order-sounds")
    await sound.primeOrderAudio()
    sound.setOrderSoundsEnabled("customer", false)
    expect(sound.getOrderSoundsEnabled("customer")).toBe(false)
    expect(sound.playOrderSound("customer", "status-update")).toBe(false)
    expect(sound.getOrderSoundsEnabled("admin")).toBe(true)
  })

  it("does not let stale persisted settings override mute when a write fails", async () => {
    storage.values.set(customerKey, "on")
    const sound = await import("./order-sounds")
    expect(sound.getOrderSoundsEnabled("customer")).toBe(true)
    storage.setItem.mockImplementation(() => { throw new Error("Storage quota exceeded") })
    sound.setOrderSoundsEnabled("customer", false)
    await sound.primeOrderAudio()
    expect(sound.getOrderSoundsEnabled("customer")).toBe(false)
    expect(sound.playOrderSound("customer", "order-placed")).toBe(false)
  })

  it("does not ring again for a duplicate order event after the cooldown", async () => {
    const sound = await import("./order-sounds")
    await sound.primeOrderAudio()
    expect(sound.playOrderSound("admin", "new-order", "order-123")).toBe(true)
    const firstCount = contexts[0].oscillators.length
    vi.advanceTimersByTime(2000)
    expect(sound.playOrderSound("admin", "new-order", "order-123")).toBe(false)
    expect(contexts[0].oscillators).toHaveLength(firstCount)
    expect(sound.playOrderSound("admin", "new-order", "order-124")).toBe(true)
  })

  it("avoids overlapping bursts and does not queue suppressed alerts", async () => {
    const sound = await import("./order-sounds")
    await sound.primeOrderAudio()
    expect(sound.playOrderSound("admin", "new-order", "first")).toBe(true)
    const firstCount = contexts[0].oscillators.length
    vi.advanceTimersByTime(1000)
    expect(sound.playOrderSound("admin", "new-order", "second")).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(contexts[0].oscillators).toHaveLength(firstCount)
    expect(sound.playOrderSound("admin", "new-order", "third")).toBe(true)
  })

  it("stops all scheduled notes immediately when the listener mutes", async () => {
    const sound = await import("./order-sounds")
    await sound.primeOrderAudio()
    sound.playOrderSound("admin", "new-order")
    const nodes = contexts[0].oscillators
    expect(nodes.length).toBeGreaterThan(0)
    sound.setOrderSoundsEnabled("admin", false)
    for (const node of nodes) {
      expect(node.stop).toHaveBeenLastCalledWith()
      expect(node.disconnect).toHaveBeenCalled()
    }
    expect(sound.playOrderSound("admin", "new-order")).toBe(false)
  })

  it("syncs a mute from another tab and notifies subscribed controls", async () => {
    const sound = await import("./order-sounds")
    const changed = vi.fn()
    const unsubscribe = sound.subscribeToOrderSounds(changed)
    await sound.primeOrderAudio()
    sound.playOrderSound("customer", "order-placed")
    storage.values.set(customerKey, "off")
    const event = Object.assign(new Event("storage"), { key: customerKey, newValue: "off" })
    browser.dispatchEvent(event)
    expect(sound.getOrderSoundsEnabled("customer")).toBe(false)
    expect(changed).toHaveBeenCalled()
    expect(contexts[0].oscillators[0].stop).toHaveBeenLastCalledWith()
    unsubscribe()
  })

  it("restores changes made in another tab while every sound control was unmounted", async () => {
    storage.values.set(customerKey, "on")
    const sound = await import("./order-sounds")
    const unsubscribe = sound.subscribeToOrderSounds(vi.fn())
    expect(sound.getOrderSoundsEnabled("customer")).toBe(true)
    unsubscribe()

    // There is intentionally no storage event listener during this interval.
    storage.values.set(customerKey, "off")
    const remounted = sound.subscribeToOrderSounds(vi.fn())
    expect(sound.getOrderSoundsEnabled("customer")).toBe(false)
    await sound.primeOrderAudio()
    expect(sound.playOrderSound("customer", "order-placed")).toBe(false)
    remounted()
  })

  it("unlocks on a page gesture and removes the listener on unmount", async () => {
    const sound = await import("./order-sounds")
    const cleanup = sound.listenForOrderSoundUnlock("customer")
    page.dispatchEvent(new Event("pointerdown"))
    expect(contexts).toHaveLength(1)
    await Promise.resolve()
    expect(sound.isOrderAudioReady()).toBe(true)
    cleanup()
    contexts[0].state = "suspended"
    page.dispatchEvent(new Event("pointerdown"))
    expect(sound.isOrderAudioReady()).toBe(false)
  })

  it("does not interrupt ordering if the audio device fails while scheduling", async () => {
    const sound = await import("./order-sounds")
    await sound.primeOrderAudio()
    contexts[0].createOscillator.mockImplementation(() => { throw new Error("Device disconnected") })
    expect(sound.playOrderSound("customer", "order-placed")).toBe(false)
  })
})
