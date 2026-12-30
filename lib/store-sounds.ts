"use client"

import { getOrderAudioContext, getOrderSoundsEnabled, subscribeToOrderSounds } from "@/lib/order-sounds"

/**
 * Machine sounds for the cart and order animations. Everything is synthesised, so
 * there is nothing to download, and the customer's order sound switch covers it.
 */

/** A pitched sound. `to` glides to a second pitch; `wobble` pulses it (propellers). */
type Tone = {
  kind: "tone"
  at: number
  length: number
  level: number
  shape: OscillatorType
  from: number
  to?: number
  attack?: number
  cutoff?: number
  wobble?: readonly [from: number, to: number]
}
/** Filtered noise: clicks, cardboard, tape, air. */
type Noise = {
  kind: "noise"
  at: number
  length: number
  level: number
  filter: "lowpass" | "bandpass" | "highpass"
  from: number
  to?: number
  attack?: number
}
export type Sound = Tone | Noise

/** Struck metal rings at pitches that are not multiples of each other. */
const metal = (at: number, pitch: number, level: number, length: number): Sound[] =>
  [1, 2.32, 3.86, 5.4].map((ratio, i) => ({
    kind: "tone", at, length: length / (1 + i * 0.7), level: level / (1 + i * 0.9), shape: "sine", from: pitch * ratio,
  }))

const click = (at: number, level: number): Sound[] => [
  { kind: "noise", at, length: 0.022, level, filter: "highpass", from: 2600 },
  { kind: "tone", at, length: 0.05, level: level * 0.7, shape: "triangle", from: 1500, to: 900 },
]

/** The part lands in the cart. */
export function scoreLanding(at = 0): Sound[] {
  return [
    { kind: "tone", at, length: 0.14, level: 0.3, shape: "sine", from: 170, to: 68 },
    { kind: "noise", at, length: 0.05, level: 0.1, filter: "bandpass", from: 1500 },
    ...metal(at, 415, 0.075, 0.24),
    { kind: "tone", at: at + 0.05, length: 0.42, level: 0.085, shape: "sine", from: 1318.51 },
    { kind: "tone", at: at + 0.12, length: 0.5, level: 0.06, shape: "sine", from: 1975.53 },
  ]
}

/** Gripper closes, servo carries, part lands. Times in seconds from the click. */
export function scorePickAndPlace(gripsAt: number, landsAt: number): Sound[] {
  const carry = landsAt - gripsAt
  const half = carry / 2
  return [
    { kind: "tone", at: 0, length: gripsAt, level: 0.045, shape: "sawtooth", from: 210, to: 330, attack: 0.03, cutoff: 1300 },
    ...click(gripsAt, 0.12),
    { kind: "tone", at: gripsAt + 0.02, length: half, level: 0.06, shape: "sawtooth", from: 150, to: 390, attack: 0.05, cutoff: 1500 },
    { kind: "tone", at: gripsAt + 0.02, length: half, level: 0.03, shape: "square", from: 302, to: 786, attack: 0.05, cutoff: 1800 },
    { kind: "tone", at: gripsAt + half, length: half, level: 0.055, shape: "sawtooth", from: 390, to: 165, attack: 0.04, cutoff: 1500 },
    { kind: "noise", at: gripsAt + 0.02, length: carry, level: 0.03, filter: "bandpass", from: 2400, to: 3200, attack: 0.1 },
    ...scoreLanding(landsAt),
  ]
}

/** When each step of the order scene happens, in seconds. Picture and sound share it. */
export const LAUNCH = {
  dropTime: 0.38, drops: [0.42, 0.7, 0.98],
  lid: 1.2, tape: 1.85, droneIn: 1.7, grab: 2.5, lift: 2.7, tune: 3.4, away: 3.95, end: 4.2,
} as const

export function scorePackAndLaunch(parts: number): Sound[] {
  const { drops, lid, tape, droneIn, grab, lift, end } = LAUNCH
  return [
    ...drops.slice(0, Math.max(1, parts)).flatMap((at, i): Sound[] => [
      { kind: "tone", at, length: 0.12, level: 0.24, shape: "sine", from: 190 + i * 26, to: 82 },
      { kind: "noise", at, length: 0.07, level: 0.12, filter: "lowpass", from: 900 },
      ...metal(at, 620 + i * 90, 0.022, 0.12),
    ]),
    // Cardboard flaps, then the tape.
    { kind: "noise", at: lid + (tape - lid) * 0.4, length: 0.09, level: 0.15, filter: "lowpass", from: 700 },
    { kind: "noise", at: lid + (tape - lid) * 0.84, length: 0.11, level: 0.2, filter: "lowpass", from: 560 },
    { kind: "noise", at: tape, length: 0.24, level: 0.13, filter: "bandpass", from: 1500, to: 4200, attack: 0.02 },
    // Propellers come in, take the load, and climb away.
    { kind: "tone", at: droneIn, length: lift - droneIn + 0.1, level: 0.09, shape: "sawtooth", from: 92, to: 122, attack: 0.4, cutoff: 760, wobble: [21, 25] },
    ...click(grab, 0.13),
    ...metal(grab, 520, 0.03, 0.14),
    { kind: "tone", at: lift, length: end - lift, level: 0.11, shape: "sawtooth", from: 122, to: 232, attack: 0.08, cutoff: 980, wobble: [25, 44] },
    { kind: "tone", at: lift, length: end - lift, level: 0.065, shape: "sawtooth", from: 124, to: 238, attack: 0.08, cutoff: 1200, wobble: [27, 41] },
    { kind: "noise", at: droneIn, length: end - droneIn, level: 0.09, filter: "bandpass", from: 520, to: 1300, attack: 0.5 },
  ]
}

const hiss = new WeakMap<BaseAudioContext, AudioBuffer>()
function noiseBuffer(ctx: BaseAudioContext) {
  let buffer = hiss.get(ctx)
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    hiss.set(ctx, buffer)
  }
  return buffer
}

/** Schedules a score into `out`. Also used with an offline context to check levels. */
export function schedule(ctx: BaseAudioContext, out: AudioNode, score: Sound[], start: number) {
  for (const s of score) {
    const at = start + s.at
    const end = at + s.length
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.linearRampToValueAtTime(s.level, at + Math.min(s.attack ?? 0.004, s.length / 2))
    // Motors hold their level and then let go; everything else rings out from the start.
    if (s.attack) gain.gain.setValueAtTime(s.level, at + s.length * 0.7)
    gain.gain.exponentialRampToValueAtTime(0.0001, end)
    gain.connect(out)

    const filter = ctx.createBiquadFilter()
    filter.connect(gain)
    let source: OscillatorNode | AudioBufferSourceNode
    if (s.kind === "noise") {
      const noise = ctx.createBufferSource()
      noise.buffer = noiseBuffer(ctx)
      noise.loop = true
      filter.type = s.filter
      filter.frequency.setValueAtTime(s.from, at)
      if (s.to) filter.frequency.exponentialRampToValueAtTime(s.to, end)
      source = noise
    } else {
      const tone = ctx.createOscillator()
      tone.type = s.shape
      tone.frequency.setValueAtTime(s.from, at)
      if (s.to) tone.frequency.exponentialRampToValueAtTime(s.to, end)
      filter.type = "lowpass"
      filter.frequency.setValueAtTime(s.cutoff ?? 12000, at)
      if (s.wobble) {
        const pulse = ctx.createOscillator()
        const depth = ctx.createGain()
        pulse.frequency.setValueAtTime(s.wobble[0], at)
        pulse.frequency.linearRampToValueAtTime(s.wobble[1], end)
        pulse.connect(depth)
        // Pulses the pitch's own volume, before the envelope fades it.
        const tremolo = ctx.createGain()
        depth.gain.value = 0.35
        tremolo.gain.value = 0.65
        depth.connect(tremolo.gain)
        filter.connect(tremolo)
        filter.disconnect(gain)
        tremolo.connect(gain)
        pulse.start(at)
        pulse.stop(end)
      }
      source = tone
    }
    source.connect(filter)
    source.start(at)
    source.stop(end + 0.02)
  }
}

const playing = new Set<() => void>()
let watching = false

function play(score: Sound[]): () => void {
  let out: GainNode | undefined
  try {
    const ctx = getOrderAudioContext("customer")
    if (!ctx) return () => {}
    if (!watching) {
      watching = true
      // Switching the sound off also silences what is already playing.
      subscribeToOrderSounds(() => {
        if (!getOrderSoundsEnabled("customer")) playing.forEach((stop) => stop())
      })
    }
    const gain = (out = ctx.createGain())
    gain.connect(ctx.destination)
    schedule(ctx, gain, score, ctx.currentTime + 0.02)
    const stop = () => {
      if (!playing.delete(stop)) return
      clearTimeout(timer)
      try {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
      } catch {
        // The context may be closed already.
      }
      setTimeout(() => gain.disconnect(), 250)
    }
    const length = Math.max(...score.map((s) => s.at + s.length))
    const timer = setTimeout(stop, (length + 0.2) * 1000)
    playing.add(stop)
    return stop
  } catch {
    out?.disconnect() // Whatever had started already must not play on, out of reach of the sound switch.
    return () => {} // Sound must never get in the way of shopping.
  }
}

export const playPickAndPlace = (gripsAt: number, landsAt: number) => play(scorePickAndPlace(gripsAt, landsAt))
export const playLanding = () => play(scoreLanding())
export const playPackAndLaunch = (parts: number) => play(scorePackAndLaunch(parts))
