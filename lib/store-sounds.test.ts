import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() })
const audioNode = () => ({ gain: param(), frequency: param(), type: "", loop: false, buffer: null, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() })
type FakeNode = ReturnType<typeof audioNode>

let gains: FakeNode[]
let sources: FakeNode[]
let broken: boolean

class FakeAudioContext {
  state: AudioContextState = "suspended"
  currentTime = 5
  sampleRate = 100
  destination = {}
  onstatechange = null
  resume = async () => { this.state = "running" }
  private source = () => {
    if (broken) throw new Error("no audio device")
    const node = audioNode()
    sources.push(node)
    return node
  }
  createOscillator = this.source
  createBufferSource = this.source
  createBiquadFilter = audioNode
  createGain = () => { const node = audioNode(); gains.push(node); return node }
  createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
}

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  gains = []
  sources = []
  broken = false
  const store = new Map<string, string>()
  vi.stubGlobal("window", Object.assign(new EventTarget(), {
    AudioContext: FakeAudioContext,
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
  }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const load = async () => ({ orders: await import("./order-sounds"), store: await import("./store-sounds") })

describe("shop sounds", () => {
  it("lands with the part, and the whole score is playable", async () => {
    const { store } = await load()
    const pick = store.scorePickAndPlace(0.2, 0.9)
    expect(pick.some((s) => s.at === 0.9)).toBe(true)
    for (const s of [...pick, ...store.scorePackAndLaunch(3)]) {
      expect(s.length).toBeGreaterThan(0)
      expect(s.at).toBeGreaterThanOrEqual(0)
      expect(s.from).toBeGreaterThan(0) // ramps cannot reach zero
      expect(s.level).toBeLessThanOrEqual(0.3)
    }
  })

  it("plays one drop per part, up to three, and ends with the scene", async () => {
    const { store } = await load()
    const count = (n: number) => store.scorePackAndLaunch(n).length
    expect(count(2)).toBeGreaterThan(count(1))
    expect(count(9)).toBe(count(3))
    expect(count(0)).toBe(count(1))
    for (const s of store.scorePackAndLaunch(3)) expect(s.at + s.length).toBeLessThanOrEqual(store.LAUNCH.end + 0.01)
  })

  it("is silent until the browser allows sound, and when switched off", async () => {
    const { orders, store } = await load()
    store.playLanding()
    expect(sources).toHaveLength(0)
    await orders.primeOrderAudio()
    orders.setOrderSoundsEnabled("customer", false)
    store.playPickAndPlace(0.2, 0.9)
    expect(sources).toHaveLength(0)
    orders.setOrderSoundsEnabled("customer", true)
    store.playPickAndPlace(0.2, 0.9)
    expect(sources.length).toBeGreaterThan(0)
  })

  it("stops at once when sound is switched off half way", async () => {
    const { orders, store } = await load()
    await orders.primeOrderAudio()
    store.playPackAndLaunch(3)
    const master = gains[0]
    expect(master.gain.setTargetAtTime).not.toHaveBeenCalled()
    orders.setOrderSoundsEnabled("customer", false)
    expect(master.gain.setTargetAtTime).toHaveBeenCalledTimes(1)
  })

  it("never throws into the shop", async () => {
    const { orders, store } = await load()
    await orders.primeOrderAudio()
    broken = true
    expect(() => store.playPickAndPlace(0.2, 0.9)()).not.toThrow()
  })

  it("leaves nothing playing when it fails half way", async () => {
    const { orders, store } = await load()
    await orders.primeOrderAudio()
    const push = sources.push.bind(sources)
    sources.push = (...nodes) => { broken = true; return push(...nodes) } // the first sound starts, the next one fails
    store.playPackAndLaunch(3)
    expect(sources[0].start).toHaveBeenCalled()
    expect(gains[0].disconnect).toHaveBeenCalled()
  })
})
