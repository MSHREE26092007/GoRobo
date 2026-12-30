import { existsSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { canPlayVideo, HERO_VIDEO, showsVideo } from "./hero-video"

const file = (url: string) => join(process.cwd(), "public", url)

describe("homepage video", () => {
  it("never shows a placeholder to shoppers", () => {
    expect(showsVideo({ placeholder: true }, false)).toBe(false)
    expect(showsVideo({ placeholder: true }, true)).toBe(true)
    expect(showsVideo({ placeholder: false }, false)).toBe(true)
  })

  it("plays on an ordinary phone, also when the browser tells nothing about the device", () => {
    expect(canPlayVideo({})).toBe(true)
    expect(canPlayVideo({ memory: 4, cores: 8, connection: "4g" })).toBe(true)
  })

  it.each([
    ["saves data", { saveData: true }],
    ["has little memory", { memory: 2 }],
    ["has a weak processor", { cores: 2 }],
    ["is on 3G", { connection: "3g" }],
    ["is on 2G", { connection: "2g" }],
    ["is on a very slow line", { connection: "slow-2g" }],
  ])("shows the still image to a visitor who %s", (_, device) => {
    expect(canPlayVideo(device)).toBe(false)
  })
})

describe.each([
  ["wide", HERO_VIDEO.wide, 3_000_000],
  ["tall", HERO_VIDEO.tall, 1_800_000],
] as const)("%s homepage video file", (_, cut, limit) => {
  it("is marked as a placeholder exactly when it is one", () => {
    for (const url of [cut.src, cut.poster]) expect(url.includes("placeholder")).toBe(HERO_VIDEO.placeholder)
  })

  it("is small enough for a phone on mobile data", () => {
    expect(statSync(file(cut.src)).size).toBeLessThan(limit)
    expect(statSync(file(cut.poster)).size).toBeLessThan(150_000)
  })

  it("has no sound and starts before it is fully downloaded", () => {
    const bytes = readFileSync(file(cut.src))
    expect(bytes.includes("soun")).toBe(false)
    expect(bytes.indexOf("moov")).toBeLessThan(bytes.indexOf("mdat"))
  })

  it("has a still image", () => expect(existsSync(file(cut.poster))).toBe(true))
})
