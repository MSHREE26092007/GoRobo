import { describe, expect, it } from "vitest"
import chosen from "./chosen.json"
import projects from "./projects.json"
import { addressOf, bigEnough, isAllowed, isLive, needsPhoto, pageOf, partBigEnough, recipe, SOURCES, thumbOf, tally, type Choice } from "./rules"

const commons: Choice = { key: "esp-01", from: "commons", file: "ESP-01.jpg", title: "ESP-01", products: ["ESP-01"] }
const board: Choice = { key: "nucleo", from: "zephyr", file: "boards/st/nucleo f1/doc/img/a.jpg", title: "Nucleo", products: ["NUCLEO"] }

describe("which products still need a photo", () => {
  it("only trusts the live catalogue, never the short list the shop falls back to", () => {
    expect(["postgres", "supabase", "bundled", undefined].map(isLive)).toEqual([true, true, false, false])
  })
  it.each([null, undefined, "", " ", "/placeholder.jpg", "/images/place-holder.png", "/images/parts/esc.svg"])("%s needs one", (image) => {
    expect(needsPhoto(image)).toBe(true)
  })
  it.each(["/images/products/esc.png", "/product-photos/GRB-0001/0123.webp", "https://abc.supabase.co/storage/v1/object/public/a.webp"])("%s is the shop's own and stays", (image) => {
    expect(needsPhoto(image)).toBe(false)
  })
})

describe("which photos may be used", () => {
  it.each(["CC0", "Public domain", "CC BY 2.0", "CC BY-SA 4.0", "CC BY-SA 3.0 de", "Apache 2.0", "MIT"])("%s allows use in a shop", (licence) => {
    expect(isAllowed(licence)).toBe(true)
  })
  it.each(["CC BY-NC 2.0", "CC BY-NC-SA 4.0", "CC BY-ND 4.0", "GPL-3.0", "Fair use", "All rights reserved", ""])("%s does not", (licence) => {
    expect(isAllowed(licence)).toBe(false)
  })
  it("only takes photos from sources with an open licence, never from other shops", () => {
    for (const c of chosen) expect(Object.keys(SOURCES), c.key).toContain(c.from)
    expect(JSON.stringify(SOURCES)).not.toMatch(/robu|robocraze|components101|mouser|digikey|amazon/i)
    for (const s of Object.values(SOURCES)) if ("license" in s) expect(isAllowed(s.license)).toBe(true)
  })
  it("lists each photo and each product once", () => {
    const keys = chosen.map((c) => c.key)
    const products = chosen.flatMap((c) => c.products.map((n) => n.toLowerCase()))
    expect(new Set(keys).size).toBe(keys.length)
    expect(new Set(products).size).toBe(products.length)
    for (const key of keys) expect(key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })
  it("refuses a photo that is too small", () => {
    expect(bigEnough({ width: 640, height: 300 })).toBe(true)
    expect(bigEnough({ width: 330, height: 330 })).toBe(false)
    expect(bigEnough({ width: 900, height: 90 })).toBe(false)
  })
  it("refuses a photo where the part itself is tiny once the empty edge is gone", () => {
    expect(partBigEnough({ width: 430, height: 120 })).toBe(true)
    expect(partBigEnough({ width: 330, height: 330 })).toBe(false)
  })
})

describe("where a photo is fetched", () => {
  it("asks Commons for a ready-made size, never the original", () => {
    const url = "https://upload.wikimedia.org/wikipedia/commons/a/ab/ESP-01.jpg?x=1"
    expect(thumbOf({ url, width: 3000 })).toBe("https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/ESP-01.jpg/960px-ESP-01.jpg")
    expect(thumbOf({ url, width: 960 })).toContain("/500px-")
    expect(thumbOf({ url, width: 300 })).toContain("/250px-")
  })
  it("pins a project's photo to one version, so it cannot change unseen", () => {
    expect(addressOf(board)).toMatch(/^https:\/\/raw\.githubusercontent\.com\/zephyrproject-rtos\/zephyr\/[0-9a-f]{40}\/boards\/st\/nucleo%20f1\/doc\/img\/a\.jpg$/)
    expect(pageOf(board)).toMatch(/^https:\/\/github\.com\/zephyrproject-rtos\/zephyr\/blob\/[0-9a-f]{40}\/boards\/st\/nucleo%20f1\//)
    expect(pageOf(commons)).toBe("https://commons.wikimedia.org/wiki/File:ESP-01.jpg")
  })
})

describe("a maker's own project on GitHub", () => {
  const all = Object.entries(projects)
  it("is pinned to one version, and names who made the photo and under which licence", () => {
    expect(all.length).toBeGreaterThan(0)
    for (const [repo, p] of all) {
      expect(repo).toMatch(/^[\w.-]+\/[\w.-]+$/)
      expect(p.commit, repo).toMatch(/^[0-9a-f]{40}$/)
      expect(p.by.trim(), repo).not.toBe("")
      expect(isAllowed(p.license), repo).toBe(true)
    }
  })
  it("links an MIT licence to the project's own file, because that file names the owner", () => {
    for (const [repo, p] of all) {
      const own = `https://github.com/${repo}/blob/${p.commit}/`
      expect(p.licenseUrl.startsWith(p.license === "MIT" ? own : "https://"), repo).toBe(true)
      expect(p.licenseUrl.startsWith("https://github.com/"), repo).toBe(p.license === "MIT")
    }
  })
  it("gives the photo its address and page", () => {
    const [repo, p] = all[0]
    const photo = { ...board, from: repo, file: "docs/a b.jpg" }
    expect(addressOf(photo)).toBe(`https://raw.githubusercontent.com/${repo}/${p.commit}/docs/a%20b.jpg`)
    expect(pageOf(photo)).toBe(`https://github.com/${repo}/blob/${p.commit}/docs/a%20b.jpg`)
  })
  it("is only listed when a photo comes from it", () => {
    const used = new Set(chosen.map((c) => c.from))
    for (const [repo] of all) expect(used, repo).toContain(repo)
  })
})

describe("the report", () => {
  it("counts photos and products per maker, over all of its projects", () => {
    const [[repo, { name }]] = Object.entries(projects)
    const photos = [{ ...board, from: repo, products: ["A", "a ", "B"] }, commons]
    expect(tally(photos, ["A", "B", "ESP-01"])).toMatchObject({ [name]: { photos: 1, products: 2 }, "Wikimedia Commons": { photos: 1, products: 1 }, "Zephyr Project": { photos: 0, products: 0 } })
  })
})

describe("when a photo is made again", () => {
  it("is when the file or the crop changes, so the picture always matches its credit", () => {
    expect(recipe({ ...commons, title: "Other words" })).toBe(recipe(commons))
    expect(recipe({ ...commons, file: "ESP-02.jpg" })).not.toBe(recipe(commons))
    expect(recipe({ ...commons, crop: [0, 0, 1, 0.5] })).not.toBe(recipe(commons))
  })
})
