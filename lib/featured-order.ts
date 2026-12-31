/** The shop's normal order: parts a customer can see in a photo come first, then the parts that only have a drawing. */
import { isFreePhoto } from "./free-photos"
import { isDrawing } from "./product-picture"

type Listed = { category: string; image: string; inStock: boolean }

/** The first part of each category, then the second of each, and so on. */
function byTurns<T extends Listed>(list: T[]): T[] {
  const turns: T[][] = []
  const seen = new Map<string, number>()
  for (const p of list) {
    const turn = seen.get(p.category) ?? 0
    seen.set(p.category, turn + 1)
    ;(turns[turn] ??= []).push(p)
  }
  return turns.flat()
}

export function featuredOrder<T extends Listed>(list: T[]): T[] {
  const own: T[] = []
  const example: T[] = []
  const rest: T[] = []
  for (const p of list) (!p.inStock || isDrawing(p.image) ? rest : isFreePhoto(p.image) ? example : own).push(p)
  return [...byTurns(own), ...byTurns(example), ...rest]
}
