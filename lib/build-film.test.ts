import { readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { BUILD_FILM, BUILD_PLAYBACK_RATE, FilmHead, stepAt } from "./build-film"
import { SEQUENCE_STEPS } from "./homepage-experience"
import { BUILD_TALL } from "@/components/3d/video-support"

const END = 16
const FRAME = 1 / 60

/** Runs the head for this long and returns every moment it asked for. */
function run(head: FilmHead, seconds: number) {
  const shown: number[] = []
  for (let t = 0; t < seconds; t += FRAME) {
    const at = head.tick(FRAME)
    if (at === null) break
    shown.push(at)
  }
  return shown
}

describe("scrolling through the build film", () => {
  it("leaves the film to play by itself until the visitor scrolls", () => {
    const head = new FilmHead(END)
    expect(head.scrubbing).toBe(false)
    expect(head.tick(FRAME)).toBeNull()
  })

  it("moves the film on by the share of the section that was scrolled", () => {
    const head = new FilmHead(END)
    head.playing = false
    head.scroll(0.25, 2)
    expect(run(head, 2).at(-1)).toBeCloseTo(6, 1)
  })

  it("goes back when scrolling up, but not before the start", () => {
    const head = new FilmHead(END)
    head.playing = false
    head.scroll(-0.25, 6)
    expect(run(head, 2).at(-1)).toBeCloseTo(2, 1)
    head.scroll(-0.9, 2)
    expect(run(head, 2).at(-1)).toBeCloseTo(0, 1)
  })

  it("starts from the picture that is up, without a jump", () => {
    const head = new FilmHead(END)
    head.scroll(0.2, 5)
    const [first, second] = run(head, 0.1)
    expect(first).toBeGreaterThan(5)
    expect(first).toBeLessThan(6)
    expect(second).toBeGreaterThan(first)
  })

  it("does not add autoplay to slow scrolling", () => {
    const head = new FilmHead(END)
    let at = 3
    for (let i = 0; i < 60; i++) {
      head.scroll(0.0005, at)
      at = head.tick(FRAME) ?? at
    }
    expect(at).toBeLessThan(3.5)
    expect(run(head, 1).at(-1)).toBeCloseTo(3 + 60 * 0.0005 * END)
  })

  it("limits a sudden jump at any refresh rate", () => {
    for (const hz of [30, 60, 120, 144]) {
      const head = new FilmHead(END)
      head.scroll(1, 0)
      let at = 0
      for (let i = 0; i < hz; i++) at = head.tick(1 / hz) ?? at
      expect(at).toBeCloseTo(END / 2)
    }
  })

  it("hands back to the player soon after the scrolling stops", () => {
    const head = new FilmHead(END)
    head.scroll(0.1, 3)
    const seconds = run(head, 5).length * FRAME
    expect(seconds).toBeGreaterThan(0.1)
    expect(seconds).toBeLessThan(0.8)
    expect(head.scrubbing).toBe(false)
  })

  it("lets the finished robot drive on when the visitor scrolls past the end", () => {
    const head = new FilmHead(END)
    head.scroll(0.1, END + 1)
    expect(head.scrubbing).toBe(false)
    let at = 8
    for (let i = 0; i < 60; i++) {
      head.scroll(0.03, at)
      at = head.tick(FRAME) ?? at
    }
    // Let the final seek settle before native playback continues past the build.
    expect(run(head, 2).at(-1)).toBeCloseTo(END)
    expect(head.scrubbing).toBe(false)
  })

  it("comes back from the end when scrolling up", () => {
    const head = new FilmHead(END)
    head.playing = false
    head.scroll(-0.25, END + 1.5)
    expect(run(head, 2).at(-1)).toBeCloseTo(12, 1)
  })

  it("ignores a scroll event that did not move the section", () => {
    const head = new FilmHead(END)
    head.scroll(0, 4)
    expect(head.scrubbing).toBe(false)
  })
})

describe("captions of the build film", () => {
  it("has one moment for every step of the story, in order", () => {
    expect(BUILD_FILM.steps).toHaveLength(SEQUENCE_STEPS.length)
    expect(BUILD_FILM.steps[0]).toBe(0)
    expect([...BUILD_FILM.steps].sort((a, b) => a - b)).toEqual([...BUILD_FILM.steps])
    expect(BUILD_FILM.finish).toBeGreaterThan(BUILD_FILM.steps.at(-1)!)
  })

  it("shows the caption that belongs to the picture", () => {
    BUILD_FILM.steps.forEach((from, i) => expect(stepAt(from + 0.01)).toBe(i))
    expect(stepAt(0)).toBe(0)
    expect(stepAt(9999)).toBe(SEQUENCE_STEPS.length - 1)
  })
})

/** Reads a number from the first box with this name in an MP4 file. */
const box = (bytes: Buffer, name: string, offset: number) => bytes.readUInt32BE(bytes.indexOf(name) + 4 + offset)

describe.each([
  ["wide", BUILD_FILM.wide, 5_000_000],
  ["tall", BUILD_FILM.tall, 3_000_000],
] as const)("%s build film file", (_, cut, limit) => {
  const path = (url: string) => join(process.cwd(), "public", url)

  it("is small enough for a phone on mobile data", () => {
    expect(statSync(path(cut.src)).size).toBeLessThan(limit)
    for (const image of [cut.poster, cut.still]) expect(statSync(path(image)).size).toBeLessThan(150_000)
  })

  it("has no sound and starts before it is fully downloaded", () => {
    const bytes = readFileSync(path(cut.src))
    expect(bytes.includes("soun")).toBe(false)
    expect(bytes.indexOf("moov")).toBeLessThan(bytes.indexOf("mdat"))
  })

  it("has a full picture at least every 8 frames, so scrolling back is smooth", () => {
    const bytes = readFileSync(path(cut.src))
    const full = Array.from({ length: box(bytes, "stss", 4) }, (_, i) => box(bytes, "stss", 8 + i * 4))
    const next = [...full.slice(1), box(bytes, "stsz", 8) + 1]
    expect(full[0]).toBe(1)
    expect(Math.max(...next.map((n, i) => n - full[i]))).toBeLessThanOrEqual(8)
  })

  it("runs on past the finish, which is where scrolling ends", () => {
    const bytes = readFileSync(path(cut.src))
    const seconds = box(bytes, "mvhd", 16) / box(bytes, "mvhd", 12)
    expect(BUILD_FILM.finish).toBeLessThan(seconds - 1)
    expect(seconds / BUILD_PLAYBACK_RATE).toBeCloseTo(30, 1)
  })
})

describe("the cut for upright screens", () => {
  it("goes with the layout for upright screens", () => {
    const css = readFileSync(join(process.cwd(), "components/3d/experience.module.css"), "utf8")
    const layout = css.slice(css.lastIndexOf("@media", css.indexOf("  .sequence { height: 300svh; }")))
    expect(layout.startsWith(`@media ${BUILD_TALL} {`)).toBe(true)
  })

  it("is not for a phone held sideways", () => {
    // Either of these picks the upright cut.
    expect(BUILD_TALL.split(", ")).toEqual(["(max-width: 820px) and (min-height: 501px)", "(max-width: 1100px) and (orientation: portrait)"])
  })
})
