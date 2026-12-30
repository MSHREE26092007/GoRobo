/**
 * Draw the map pictures from map.json (see prepare.py), in the colours of the homepage.
 *
 *   npm install --no-save playwright && npx playwright install chromium
 *   node scripts/map/draw.cjs <work folder> public/images/map
 *
 * Writes chennai.webp, the whole city, and tile-<column>-<row>.webp, the close-ups.
 * DETAIL, TILE and BLEED must stay the same as in lib/delivery-map.ts.
 */
const { readFileSync, writeFileSync } = require("node:fs")
const { join } = require("node:path")
const { chromium } = require("playwright")

const [, , work, out] = process.argv
const OVERVIEW = 2000
const DETAIL = { x: 35_000, y: 25_000, columns: 7, rows: 9 }
const TILE = 5000
const TILE_PIXELS = 640
/** Extra pixels round every close-up, so that no hairline shows where two of them meet. */
const BLEED = 2

/** Runs in the browser. x, y, w and h are map units. */
function paint({ x, y, w, h, pixels, detail }) {
  const c = document.createElement("canvas")
  const k = pixels / w
  c.width = pixels
  c.height = Math.round(h * k)
  const g = c.getContext("2d")
  g.lineJoin = g.lineCap = "round"
  const add = (path, a) => {
    path.moveTo((a[0] - x) * k, (a[1] - y) * k)
    for (let i = 2; i < a.length; i += 2) path.lineTo((a[i] - x) * k, (a[i + 1] - y) * k)
  }
  const near = (a) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i < a.length; i += 2) {
      x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1])
    }
    const m = 60 / k
    return x1 > x - m && x0 < x + w + m && y1 > y - m && y0 < y + h + m
  }
  const lines = (list) => { const p = new Path2D(); for (const a of list) if (near(a)) add(p, a); return p }
  const areas = (list) => { const p = new Path2D(); for (const rings of list) if (near(rings[0])) for (const a of rings) { add(p, a); p.closePath() } return p }
  const stroke = (p, colour, width) => { g.strokeStyle = colour; g.lineWidth = width; g.stroke(p) }

  g.fillStyle = "#0d1727"
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = "rgba(52, 150, 104, 0.17)"
  g.fill(areas(map.park))
  const sea = areas(map.sea)
  g.save()
  g.clip(sea, "evenodd")
  g.fillStyle = "#07101f"
  g.fillRect(0, 0, c.width, c.height)
  // Lighter towards the beach.
  for (const [reach, alpha] of [[2600, 0.12], [1300, 0.16], [420, 0.22]]) {
    g.filter = `blur(${reach * k * 0.5}px)`
    stroke(sea, `rgba(64, 132, 190, ${alpha})`, reach * k)
  }
  g.restore()
  stroke(sea, "rgba(132, 190, 235, 0.5)", detail ? 1.6 : 1.1)
  const lake = areas(map.lake)
  g.fillStyle = "#123250"
  g.fill(lake, "evenodd")
  stroke(lake, "rgba(110, 170, 220, 0.35)", 0.8)
  stroke(lines(map.river), "#143a5c", detail ? 5 : 2)
  stroke(lines(map.stream), "#122f4b", detail ? 1.8 : 0.8)
  stroke(lines(map.rail), "rgba(150, 165, 190, 0.3)", detail ? 1.4 : 0.8)

  const widths = detail
    ? { e: [0.32, 1.15], d: [0.54, 2], c: [0.68, 2.6], b: [0.8, 3.3], a: [0.92, 4.2] }
    : { e: [0.17, 0.65], d: [0.36, 0.85], c: [0.5, 1.1], b: [0.62, 1.4], a: [0.74, 1.8] }
  const colour = { e: "126, 156, 196", d: "140, 172, 212", c: "156, 188, 226", b: "176, 202, 234", a: "204, 222, 244" }
  g.save()
  g.filter = `blur(${detail ? 7 : 4}px)`
  stroke(lines(map.roads.b), "rgba(120, 170, 225, 0.2)", detail ? 11 : 5)
  stroke(lines(map.roads.a), "rgba(150, 195, 240, 0.28)", detail ? 14 : 7)
  g.restore()
  for (const level of ["e", "d", "c", "b", "a"]) stroke(lines(map.roads[level]), `rgba(${colour[level]}, ${widths[level][0]})`, widths[level][1])
  return c
}

/** Runs in the browser. Cuts one large drawing into pictures. */
function cut({ job, pieces, quality }) {
  const whole = paint(job)
  return pieces.map(({ x, y, w, h }) => {
    const c = document.createElement("canvas")
    c.width = w
    c.height = h
    c.getContext("2d").drawImage(whole, x, y, w, h, 0, 0, w, h)
    return c.toDataURL("image/webp", quality)
  })
}

async function main() {
  const map = readFileSync(join(work, "map.json"), "utf8")
  const { width, height } = JSON.parse(map)
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.addScriptTag({ content: `const map = ${map}\n${paint}` })
  const save = async (names, args) => {
    const urls = await page.evaluate(cut, args)
    urls.forEach((url, i) => writeFileSync(join(out, names[i]), Buffer.from(url.split(",")[1], "base64")))
  }
  await save(["chennai.webp"], {
    job: { x: 0, y: 0, w: width, h: height, pixels: OVERVIEW, detail: false },
    pieces: [{ x: 0, y: 0, w: OVERVIEW, h: Math.round((height * OVERVIEW) / width) }],
    quality: 0.55,
  })
  const names = []
  const pieces = []
  const size = TILE_PIXELS + 2 * BLEED
  for (let row = 0; row < DETAIL.rows; row++) {
    for (let column = 0; column < DETAIL.columns; column++) {
      names.push(`tile-${column}-${row}.webp`)
      pieces.push({ x: column * TILE_PIXELS, y: row * TILE_PIXELS, w: size, h: size })
    }
  }
  const edge = (BLEED * TILE) / TILE_PIXELS
  await save(names, {
    job: {
      x: DETAIL.x - edge, y: DETAIL.y - edge, w: DETAIL.columns * TILE + 2 * edge, h: DETAIL.rows * TILE + 2 * edge,
      pixels: DETAIL.columns * TILE_PIXELS + 2 * BLEED, detail: true,
    },
    pieces,
    quality: 0.55,
  })
  await browser.close()
}

main()
