import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"
import knowledgeBase from "@/lib/knowledgeBase.json"

/**
 * Nothing a customer can read may state a figure or a live feed the shop cannot back up.
 * Delivery times belong in lib/store-facts.ts, product counts come from the loaded catalogue.
 */

const ROOT = join(__dirname, "..")

// Staff screens, and the parser that reads couriers' own pages.
const NOT_SHOWN_TO_CUSTOMERS = [/^app\/admin\//, /^lib\/hyperlocal-tracking\.ts$/, /^lib\/store-facts\.ts$/]

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(join(ROOT, path)).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

/** The words in a file: JSX text and string literals, never comments or code. */
function wordsIn(path: string): { line: number; text: string }[] {
  const source = ts.createSourceFile(
    path,
    readFileSync(join(ROOT, path), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
  const found: { line: number; text: string }[] = []
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) || ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      node.text.split("\n").forEach((part, i) => {
        const text = part.replace(/\s+/g, " ").trim()
        if (text) found.push({ line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 + i, text })
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

const DELIVERY = "deliver|dispatch|express|buzz|chennai|courier|shipping|(?<!on-)arriv|air\\b|டெலிவரி|डिलीवरी"
const TIME = "(?:\\d+|in|within)\\s*(?:(?:-|–|to|से|முதல்)\\s*\\d+)?\\s*-?\\s*(?:mins?\\b|minutes?\\b|hours?\\b|hrs?\\b|h\\b|(?:business |working )?days?\\b|நிமிட|मिनट|வேலை நாட்|நாட்கள|दिन|कार्य)"

const UNPROVEN: [string, RegExp][] = [
  ["a fixed product count", /\b\d[\d,]*\s*\+\s*(?:[a-z&-]+\s+){0,3}(?:skus?|components|parts|products|items)\b|\b6[,.]?(?:568|569|960)\b|\d+\+ SKU/i],
  ["a delivery time", new RegExp(`(?:${DELIVERY})[^.]{0,60}?\\b${TIME}|${TIME}[^.]{0,45}?(?:${DELIVERY})`, "i")],
  ["a delivery time", /delivered in minutes|\bin minutes\b|\d\s*mins?\b(?=.*(?:badge|hub))|same[- ]day|\b1-day\b|\d+-min\b|minutes delivery|dynamic (?:delivery )?minutes|turnaround in hours|rapid turnaround|lead time: \d|^\W*minutes$/i],
  ["a live feed that does not exist", /live (?:gps (?!location)|telemetry (?!screen)|telemetry$|courier|rider|dispatch|delivery time|sync|whatsapp tracking|semantic|hardware sourcing|time|arrival)|real-?time (?:gps|inventory|tracking|order|stock)|gps (?:courier|telemetry|locked)|satellite telemetry|dispatch telemetry|fulfillment telemetry|express telemetry|delivery telemetry|telemetry scan|telemetry initiali[sz]ed|live demo/i],
  ["an unproven quality claim", /pre-?tested|\b\d+(?:\.\d+)?%\s*(?:match|on-?time|accura|qa|pre)|on-time record|\bqa verified\b|voltage tested|pre-dispatch qa|qa check|qa batch|bench-tested|quality inspected|inspection passed|packaging certificate|(?:qa|inspection|security|holographic) seal|components? (?:are |is |undergo |are undergoing )?(?:tested|inspected|inspection)|safety inspection|tested batch|stage · vcc|pin 1-4 · i\/o|inspect pinouts|factory calibrated|bootloader verified|verified tolerance|bench qc|barcode qa|verified for (?:high|robotics)|validated for|sealed packaging|100% genuine|gorobo genuine|most popular|latency: \d|in \d+\s?ms\b/i],
  ["a certificate nobody issued", /(?:digitally|computer)[- ]certified|certified (?:gst|invoice|tax)|-VERIFIED$|(?:verified|certified) delivery seal|delivered & verified|valid for 100%|verified go robo/i],
  ["a video that is really an animation", /4k (?:cinematic|assembly|video)|1080p|studio live/i],
  ["an unproven ranking", /world(?:'|’|&apos;)?s most|india(?:'|’|&apos;)?s (?:leading|premier|largest|#1|best)/i],
]

function claimsIn(entries: { where: string; text: string }[]) {
  return entries.flatMap(({ where, text }) => {
    const hit = UNPROVEN.find(([, pattern]) => pattern.test(text))
    return hit ? [`${where} ${hit[0]}: ${text.slice(0, 140)}`] : []
  })
}

describe("claims the shop makes to customers", () => {
  it("spots each kind of unproven claim, and leaves ordinary wording alone", () => {
    const flagged = (text: string) => claimsIn([{ where: "", text }]).length > 0
    for (const claim of [
      "6,960+ active SKUs",
      "380+ Drone Flight SKUs",
      "380+ In-Stock SKUs",
      "890+ In-Stock SKUs",
      "Delivered in Minutes",
      "Buzz Delivery (2-4 hours via Porter)",
      "Standard Courier (1-3 Days)",
      "சென்னையில் 30 நிமிட Buzz டெலிவரி",
      "चेन्नई में 30 मिनट की बज़ डिलीवरी",
      "Live GPS courier tracking",
      "98.4% On-Time Record",
      "Go RoBo Certified Anti-Static Packaging Certificate",
      "Components Inspection Passed",
      "Average printing lead time: 3–6 hours in Chennai",
      "⚡ Minutes",
      "Tested Batch",
      "STAGE · VCC",
      "Digitally Certified & Authorized",
      "Watch 4K Assembly Video",
      "printed with rapid turnaround",
      "Valid for 100% academic reimbursement",
      "The world's most intelligent engine",
    ]) {
      expect(flagged(claim), claim).toBe(true)
    }
    for (const plain of [
      "Buzz Delivery (Chennai)",
      "Time confirmed after you order",
      "Your code is valid for 10 minutes",
      "915MHz telemetry radio, 100mW",
      "7-day replacement for dead-on-arrival parts",
      "Free delivery above ₹999",
    ]) {
      expect(flagged(plain), plain).toBe(false)
    }
  })

  it("has no unproven claim in any page, component or message", () => {
    const files = ["app", "components", "lib"]
      .flatMap(sourceFiles)
      .filter((path) => !NOT_SHOWN_TO_CUSTOMERS.some((skip) => skip.test(relative("", path))))
    expect(files.length).toBeGreaterThan(100)

    const claims = claimsIn(files.flatMap((path) => wordsIn(path).map(({ line, text }) => ({ where: `${path}:${line}`, text }))))
    expect(claims).toEqual([])
  })

  it("has no unproven claim in the app listing or the assistant's knowledge", () => {
    const strings = (value: unknown): string[] =>
      typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : []
    const listing = JSON.parse(readFileSync(join(ROOT, "public/manifest.json"), "utf8"))
    expect(claimsIn(strings(listing).map((text) => ({ where: "manifest.json", text })))).toEqual([])
    expect(claimsIn(strings(knowledgeBase).map((text) => ({ where: "knowledgeBase.json", text })))).toEqual([])
  })

  it("never has the assistant quote a product price from memory", () => {
    // The catalogue holds the prices. Only the delivery charge and the free-delivery limit are fixed.
    const fixedPrice = /₹\s?(?!(?:50|999)\b)\d|\b(?!50\b)\d+ rupees|(?:hundred|-five|forty)[a-z -]* rupees/i
    const quoted = ["app/api/chat/route.ts", "lib/voice-bot.ts"].flatMap((path) =>
      wordsIn(path).filter(({ text }) => fixedPrice.test(text)).map(({ line, text }) => `${path}:${line} ${text.slice(0, 100)}`)
    )
    expect(quoted).toEqual([])
    for (const { category, popularItems } of knowledgeBase.featuredCategories) {
      for (const item of popularItems) expect(item, `${category}: ${item.name}`).not.toHaveProperty("price")
    }
  })
})
