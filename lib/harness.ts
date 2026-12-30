import type { KitWire, StageKey } from "@/lib/kit-wires"

/** How the cables between the part cards hang: below the cards when they stand in a row, beside them when they are stacked. */

export type Card = { key: StageKey; x: number; y: number; width: number; height: number }
type Point = { x: number; y: number }
export type Strand = { path: string; /** The eight numbers of the curve. */ curve: number[] }
export type Cable = {
  wire: KitWire
  /** Where the signal leaves and arrives. */
  start: Point
  end: Point
  /** How far the cable hangs away from the cards. */
  depth: number
  across: boolean
  strands: Strand[]
  /** The middle of the cable, in the direction of the signal. */
  middle: Strand
}

/** Middle to middle of two strands, in pixels. */
export const strandGap = (across: boolean) => (across ? 2.6 : 1.9)
/** How deep a cable hangs that passes this many cards, as a share of the free space. */
const SAG = [0, 0.4, 0.62, 0.8, 0.96]

function curve(a: number, b: number, edge: number, depth: number, across: boolean): Strand {
  // The middle of such a curve lies three quarters of the way to its handles.
  const far = across ? edge + (depth * 4) / 3 : edge - (depth * 4) / 3
  const c = across ? [a, edge, a, far, b, far, b, edge] : [edge, a, far, a, far, b, edge, b]
  const n = c.map((v) => Math.round(v * 10) / 10)
  return { path: `M${n[0]} ${n[1]}C${n.slice(2).join(" ")}`, curve: c }
}

export function harness(cards: readonly Card[], wires: readonly KitWire[], space: number): Cable[] {
  const place = new Map(cards.map((c, i) => [c.key, i]))
  const across = cards.length < 2 || cards[1].x > cards[0].x
  const joined = wires.filter((w) => place.has(w.from) && place.has(w.to))

  /** The plugs of one card in order, so that every cable lies inside or outside its neighbours and none cross. */
  const plug = (wire: KitWire, at: StageKey) => {
    const me = place.get(at)!
    const other = (w: KitWire) => place.get(w.from === at ? w.to : w.from)!
    const back = joined.filter((w) => (w.from === at || w.to === at) && other(w) < me).sort((a, b) => other(b) - other(a))
    const on = joined.filter((w) => (w.from === at || w.to === at) && other(w) > me).sort((a, b) => other(b) - other(a))
    const all = [...back, ...on]
    const share = (all.indexOf(wire) + 1) / (all.length + 1)
    const card = cards[me]
    return across ? card.x + card.width * share : card.y + card.height * share
  }

  return joined.map((wire) => {
    const [from, to] = [cards[place.get(wire.from)!], cards[place.get(wire.to)!]]
    const [a, b] = [plug(wire, wire.from), plug(wire, wire.to)]
    // Cards in one row may differ in height; the cables start from the lowest edge.
    const edge = across ? Math.max(from.y + from.height, to.y + to.height) : Math.min(from.x, to.x)
    const gap = strandGap(across)
    const half = ((wire.strands - 1) * gap) / 2
    const span = Math.min(SAG.length - 1, Math.abs(place.get(wire.from)! - place.get(wire.to)!))
    const depth = Math.max(half + 6, space * SAG[span] - half)
    const way = Math.sign(b - a)
    const strands = Array.from({ length: wire.strands }, (_, i) => {
      const o = i * gap - half
      return curve(a + o * way, b - o * way, edge, depth - o, across)
    })
    const point = (v: number): Point => (across ? { x: v, y: edge } : { x: edge, y: v })
    return { wire, start: point(a), end: point(b), depth, across, strands, middle: curve(a, b, edge, depth, across) }
  })
}
