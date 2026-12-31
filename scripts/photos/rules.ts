/** Which photos the shop may use, and where they come from. Used by scripts/fetch-missing-images.ts. */
import { isDrawing } from "../../lib/product-picture"
import projects from "./projects.json"

/** A photo that a person looked at and matched to exact product names. They are listed in chosen.json. */
export type Choice = {
  key: string
  /** A name in SOURCES: "commons", or a project such as "waveshareteam/ESP32-C5-Zero". */
  from: string
  /** The file name on Commons, or the path in the project. */
  file: string
  title: string
  products: string[]
  /** Left, top, right and bottom, as parts of the whole. */
  crop?: number[]
  /** The photographer, when Commons words it badly. */
  by?: string
  /** Why the photo is not used after all. It is kept in the list so that nobody picks it again. */
  skip?: string
}

type Project = { name: string; repo: string; commit: string; by: string; license: string; licenseUrl: string }
type Source = Project | { name: string }

/**
 * Every one of them allows use in a shop. Photos in other shops do not.
 * projects.json lists the makers' own projects on GitHub, each one pinned to the version whose licence was read.
 */
export const SOURCES: Record<string, Source> = {
  zephyr: {
    name: "Zephyr Project", repo: "zephyrproject-rtos/zephyr", commit: "ccd07d00e1904a5d1fd5e615de986e6d96242723",
    by: "The Zephyr Project contributors", license: "Apache 2.0", licenseUrl: "https://www.apache.org/licenses/LICENSE-2.0",
  },
  "esp-dev-kits": {
    name: "Espressif documentation", repo: "espressif/esp-dev-kits", commit: "aaa12ed05912ef3cda43debe8e4a45f06781da18",
    by: "Espressif Systems", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  commons: { name: "Wikimedia Commons" },
  ...Object.fromEntries(Object.entries(projects).map(([repo, about]) => [repo, { repo, ...about }])),
}

const project = (from: string) => {
  const source: Source | undefined = SOURCES[from]
  if (!source) throw new Error(`Unknown source: ${from}`)
  return "repo" in source ? source : null
}

export const needsPhoto = (image: string | null | undefined) => !image?.trim() || /place-?holder/.test(image) || isDrawing(image)

export const isAllowed = (license: string) => /^(CC0|Public domain|Apache 2\.0|MIT|CC BY(-SA)? \d\.\d( [a-z]{2})?)$/.test(license)

export const bigEnough = ({ width, height }: { width: number; height: number }) => Math.max(width, height) >= 500 && Math.min(width, height) >= 200

/** Without its database the shop answers with a short built-in list. Working from that would delete most photos. */
export const isLive = (source?: string) => source === "postgres" || source === "supabase"

/** The part without the empty edge around it. A smaller one would look blurred once it fills the picture. */
export const partBigEnough = ({ width, height }: { width: number; height: number }) => Math.max(width, height) >= 380

/** Commons asks programs to use its ready-made sizes, not the original. */
export function thumbOf({ url, width }: { url: string; width: number }): string {
  const [folder, name] = url.split("?")[0].split("/commons/")[1].split(/\/(?=[^/]+$)/)
  return `https://thumb.wikimedia.org/wikipedia/commons/thumb/${folder}/${name}/${[960, 500, 330].find((s) => s < width) ?? 250}px-${name}`
}

const inUrl = (path: string) => path.split("/").map(encodeURIComponent).join("/")

/** The address of a project's photo, or null for Commons, which has to be asked. */
export function addressOf({ from, file }: Choice): string | null {
  const p = project(from)
  return p && `https://raw.githubusercontent.com/${p.repo}/${p.commit}/${inUrl(file)}`
}

/** The page a visitor can open to see where the photo comes from. */
export function pageOf({ from, file }: Choice): string {
  const p = project(from)
  return p ? `https://github.com/${p.repo}/blob/${p.commit}/${inUrl(file)}` : `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replaceAll(" ", "_"))}`
}

export const creditFrom = (from: string) => project(from)

export const plain = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase()

/** How many photos came from each maker, and how many of the wanted products got one. */
export function tally(photos: Choice[], wanted: string[]) {
  const groups = Map.groupBy(photos, (c) => SOURCES[c.from].name)
  return Object.fromEntries([...new Set(Object.values(SOURCES).map((s) => s.name))].map((name) => {
    const own = groups.get(name) ?? []
    const names = new Set(own.flatMap((c) => c.products.map(plain)))
    return [name, { photos: own.length, products: wanted.filter((product) => names.has(plain(product))).length }]
  }))
}

/** Raise it when pictures are made in another way, and all of them are made again. */
const METHOD = "2"

/** Changes when the picture itself has to be made again. */
export const recipe = ({ from, file, crop }: Choice) => [METHOD, from, project(from)?.commit.slice(0, 12), file, crop?.join(",")].filter(Boolean).join(" | ")
