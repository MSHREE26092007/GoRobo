import fs from "fs"
import path from "path"
import { products, type Product } from "./products"
import { sendInquiryEmail } from "./email"
import { escapeHtml } from "./validation"

export interface QuotationItem {
  rawQuery: string
  matchedProduct: Product | null
  productName: string
  category: string
  quantity: number
  unitPrice: number
  lineTotal: number
  confidence: number // 0 to 100
  note?: string
}

export interface Quotation {
  id: string
  createdAt: string
  customerName?: string
  customerEmail?: string
  customerPhone?: string
  rawInput: string
  items: QuotationItem[]
  unmatchedCount: number
  subtotal: number
  discountPercent: number
  discountAmount: number
  subtotalAfterDiscount: number
  shipping: number
  shippingType: string
  grandTotal: number
  validUntil: string
  notes: string[]
  emailSent?: boolean
  emailRecipient?: string
}

// ─── HARDWARE SYNONYM & ALIAS DICTIONARY ──────────────────────────────────────
const HARDWARE_ALIASES: Record<string, string[]> = {
  // Arduino
  "arduino uno": ["arduino uno r3", "uno", "ardunio", "arduinio", "arduno", "uno r3", "atmega328", "atmega328p"],
  "arduino nano": ["nano", "arduino nano r3", "ardunio nano", "nano soldered", "nano un-soldered", "nano type-c"],
  "arduino mega": ["mega", "arduino mega ch340", "ardunio mega", "atmega2560"],
  
  // ESP
  "esp32": ["esp32 nodemcu", "esp 32", "es32", "nodemcu", "esp-32", "esp32 wroom", "esp32 wifi", "esp 32 board", "esp32 dev board"],
  "esp32-cam": ["esp32 cam", "esp cam", "esp32cam", "ov2640", "camera module"],
  "esp8266": ["nodemcu esp8266", "esp 8266", "esp-01", "esp 12e", "esp8266 wifi"],

  // Sensors
  "ultrasonic": ["hc-sr04", "hcsr04", "hc sr04", "ultrasonic distance sensor", "ultrasonic senser", "distance sensor", "sonar sensor"],
  "dht11": ["dht 11", "temperature sensor", "humidity sensor", "temp sensor", "dht"],
  "dht22": ["dht 22", "am2302"],
  "mpu6050": ["mpu 6050", "gyro", "gyroscope", "accelerometer", "6-axis", "imu"],
  "pir": ["pir sensor", "hc-sr501", "hcsr501", "motion sensor", "human motion detector"],
  "ir sensor": ["ir", "infrared sensor", "line tracker", "tcrt5000", "obstacle sensor"],
  "soil moisture": ["soil moisture sensor", "soil sensor", "moisture sensor", "plant sensor"],
  "water level": ["water sensor", "liquid sensor", "water level sensor"],
  "rain sensor": ["rain detection", "raindrop sensor"],
  "gas sensor": ["mq-2", "mq2", "mq-135", "smoke sensor", "lpg sensor"],

  // Motors & Drivers
  "l298n": ["l298", "l 298", "l298n motor driver", "moter driver", "dual h-bridge", "h-bridge", "motor driver module"],
  "l293d": ["l293", "l293d motor shield", "motor shield"],
  "sg90": ["sg 90", "micro servo", "9g servo", "servo motor", "sg-90", "tower pro servo", "servo"],
  "mg996r": ["mg996", "mg 996", "metal servo", "high torque servo", "metal gear servo"],
  "bo motor": ["bo moter", "100 rpm bo motor", "dual shaft bo motor", "gear motor", "dc gear motor", "yellow motor"],
  "bo wheel": ["robot wheel", "car wheel", "bo motor wheel", "robotic wheel"],
  "stepper": ["stepper motor", "28byj-48", "uln2003", "nema17"],

  // Power & Battery
  "18650": ["18650 battery", "li-ion cell", "rechargeable battery", "18650 cell", "lithium battery"],
  "18650 holder": ["battery holder", "cell holder"],
  "tp4056": ["tp 4056", "battery charger", "li-ion charger", "charging module", "18650 charger"],
  "lm2596": ["lm 2596", "buck converter", "step down", "step-down", "dc dc converter", "voltage regulator"],
  "9v battery": ["9v hw battery", "hw battery", "9v cap", "battery snap"],
  "7805": ["5v regulator", "7805 ic", "voltage regulator ic"],

  // Accessories
  "breadboard": ["bread bord", "bread board", "400 points breadboard", "800 point breadboard", "solderless breadboard"],
  "jumper wires": ["jumper wire", "jumpers", "connecting wires", "dupont wires", "male to female", "male to male", "female to female"],
  "multimeter": ["multi meter", "digital multimeter", "tester", "voltage tester", "continuity tester"],
  "soldering iron": ["solder iron", "60w soldering iron", "25w soldering iron", "soldering gun"],
  "glue gun": ["hot glue gun", "glue sticks", "glue gun 60w"],
  "wire stripper": ["stripper", "cutter", "wire cutter"],
  "relay": ["relay module", "1 channel relay", "2 channel relay", "4 channel relay", "5v relay"],

  // Quadcopter & Drones
  "brushless motor": ["bldc", "brushless motor", "1000kv", "1000kv bldc", "920kv", "drone motor", "a2212", "multirotor motor"],
  "simonk esc": ["esc", "30a esc", "electronic speed controller", "brushless esc", "speed controller"],
  "propeller": ["propellers", "drone blades", "10x4.5", "1045", "quadcopter propeller", "props"],
  "flight controller": ["apm", "apm 2.8", "pixhawk", "pixhawk 2.4.8", "pixhawk 6c", "drone controller"],
  "drone frame": ["f550", "f450", "drone frame", "quadcopter frame", "drone kit", "f550 drone frame"],
  "lipo battery": ["lipo", "3s lipo", "11.1v lipo", "2200mah lipo", "lipo rechargeable battery", "lipo battery"],
  "lipo charger": ["b3 imax", "imax charger", "balance charger", "lipo charger", "b3 charger"],
  "gps pixhawk": ["drone gps", "pixhawk gps", "gps module drone", "gps pixhawk"],
  "drone": ["quadcopter", "uav", "multirotor", "drone kit", "diy drone"],
}

// ─── LEVENSHTEIN DISTANCE & FUZZY MATCHING ────────────────────────────────────

function levenshteinDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m

  const matrix: number[][] = []

  for (let i = 0; i <= m; i++) {
    matrix[i] = [i]
  }
  for (let j = 0; j <= n; j++) {
    matrix[0][j] = j
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,      // deletion
        matrix[i][j - 1] + 1,      // insertion
        matrix[i - 1][j - 1] + cost // substitution
      )
    }
  }

  return matrix[m][n]
}

function stringSimilarity(s1: string, s2: string): number {
  const clean1 = s1.toLowerCase().trim()
  const clean2 = s2.toLowerCase().trim()

  if (clean1 === clean2) return 1.0
  if (!clean1 || !clean2) return 0.0

  const maxLen = Math.max(clean1.length, clean2.length)
  const dist = levenshteinDistance(clean1, clean2)
  return 1 - dist / maxLen
}

function cleanTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !["the", "for", "with", "and", "nos", "pcs", "units", "pieces", "need", "want", "please", "quote", "price"].includes(w))
}

/**
 * Fuzzy matches a customer query string (even with typos) against the catalog.
 */
export function matchComponent(
  query: string,
  customCatalog?: Product[]
): { product: Product | null; confidence: number; note?: string } {
  const activeCatalog = customCatalog && customCatalog.length > 0 ? customCatalog : products
  const cleanQ = query.toLowerCase().trim()
  if (!cleanQ) return { product: null, confidence: 0 }

  // 0. Exact product ID or normalized exact product name match ALWAYS wins before broad aliases
  const exactMatch = activeCatalog.find(
    (p) => p.name.toLowerCase().trim() === cleanQ || p.id.toLowerCase().trim() === cleanQ
  )
  if (exactMatch) {
    return { product: exactMatch, confidence: 100, note: "Exact catalog match" }
  }

  const qTokens = cleanTokens(cleanQ)

  // 1. Direct Alias Check
  const isAccessoryQuery =
    cleanQ.includes("cable") ||
    cleanQ.includes("wire") ||
    cleanQ.includes("tester") ||
    cleanQ.includes("holder") ||
    cleanQ.includes("stand")

  for (const [key, aliases] of Object.entries(HARDWARE_ALIASES)) {
    const isAliasMatch = aliases.some((a) => {
      if (cleanQ.includes(a)) return true
      return qTokens.some((t) => stringSimilarity(t, a) >= 0.8)
    })

    if (isAliasMatch) {
      // Find the best catalog product matching this canonical alias key
      const candidates = activeCatalog.filter((p) => {
        const pLower = p.name.toLowerCase()
        return pLower.includes(key) || aliases.some((a) => pLower.includes(a))
      })

      if (candidates.length > 0) {
        // Rank candidates: prioritize main board/motor/driver/sensor over accessories
        const sortedCandidates = [...candidates].sort((a, b) => {
          const aLower = a.name.toLowerCase()
          const bLower = b.name.toLowerCase()

          let aScore = 0
          let bScore = 0

          // If user didn't ask for cable/tester/holder, heavily penalize accessories
          if (!isAccessoryQuery) {
            if (
              aLower.includes("cable") ||
              aLower.includes("wire") ||
              aLower.includes("tester") ||
              aLower.includes("holder") ||
              aLower.includes("stand") ||
              aLower.includes("cap")
            )
              aScore -= 100

            if (
              bLower.includes("cable") ||
              bLower.includes("wire") ||
              bLower.includes("tester") ||
              bLower.includes("holder") ||
              bLower.includes("stand") ||
              bLower.includes("cap")
            )
              bScore -= 100
          }

          // Exact prefix / key match bonus
          if (aLower.includes(key)) aScore += 40
          if (bLower.includes(key)) bScore += 40

          // Category relevance bonus
          if (
            [
              "Arduino Boards",
              "ESP Boards & Shields",
              "Motor Driver & Shield",
              "Motors & Actuators",
              "Sensors & Modules",
              "Quadcopter & Drones",
            ].includes(a.category)
          )
            aScore += 50
          if (
            [
              "Arduino Boards",
              "ESP Boards & Shields",
              "Motor Driver & Shield",
              "Motors & Actuators",
              "Sensors & Modules",
              "Quadcopter & Drones",
            ].includes(b.category)
          )
            bScore += 50

          // Combo preference
          const wantsCombo = cleanQ.includes("combo") || cleanQ.includes("pack") || cleanQ.includes("set")
          if (wantsCombo) {
            if (a.name.startsWith("Combo")) aScore += 30
            if (b.name.startsWith("Combo")) bScore += 30
          } else {
            if (a.name.startsWith("Combo")) aScore -= 25
            if (b.name.startsWith("Combo")) bScore -= 25
          }

          return bScore - aScore
        })

        const best = sortedCandidates[0]
        return { product: best, confidence: 96, note: `Matched alias for "${key}"` }
      }
    }
  }

  // 2. Score every product in the catalog
  let bestProduct: Product | null = null
  let highestScore = 0

  for (const prod of activeCatalog) {
    const pName = prod.name.toLowerCase()
    const pTokens = cleanTokens(prod.name)

    let score = 0

    // Penalize accessories if user didn't ask for them
    if (!isAccessoryQuery) {
      if (
        pName.includes("cable") ||
        pName.includes("wire") ||
        pName.includes("tester") ||
        pName.includes("holder") ||
        pName.includes("cap")
      ) {
        score -= 60
      }
    }

    // Exact substring inclusion
    if (pName.includes(cleanQ)) {
      score += 85
    }

    // Token intersection & fuzzy token matching
    let matchedTokenCount = 0
    for (const qTok of qTokens) {
      const directMatch = pTokens.some((pTok) => pTok === qTok)
      if (directMatch) {
        matchedTokenCount += 1
        score += 25
      } else {
        // Fuzzy token similarity
        const bestTokSim = Math.max(...pTokens.map((pTok) => stringSimilarity(pTok, qTok)), 0)
        if (bestTokSim >= 0.75) {
          matchedTokenCount += 0.8
          score += 20 * bestTokSim
        }
      }
    }

    // Penalize if only a small fraction of query tokens matched
    if (qTokens.length > 0) {
      const matchRatio = matchedTokenCount / qTokens.length
      score = score * (0.4 + 0.6 * matchRatio)
    }

    // Overall string similarity bonus
    const fullSim = stringSimilarity(cleanQ, pName)
    score += fullSim * 20

    // Downweight Combo products if the user didn't mention combo or pack
    if (prod.name.startsWith("Combo") && !cleanQ.includes("combo") && !cleanQ.includes("pack") && !cleanQ.includes("set")) {
      score *= 0.85
    }

    if (score > highestScore) {
      highestScore = score
      bestProduct = prod
    }
  }

  // Confidence is normalized to 0-100%
  const normalizedConfidence = Math.min(Math.round(highestScore), 98)

  if (highestScore >= 35 && bestProduct) {
    return {
      product: bestProduct,
      confidence: normalizedConfidence,
      note: normalizedConfidence >= 80 ? "High match confidence" : "Best fuzzy match (verified with catalog)",
    }
  }

  return { product: null, confidence: normalizedConfidence, note: "Item could not be unambiguously matched in catalog" }
}

// ─── NATURAL LANGUAGE QUOTATION LIST PARSER ──────────────────────────────────

/**
 * Extracts line items and quantities from unstructured customer input.
 * E.g.:
 *  "2 ardunio uno"
 *  "3 esp 32"
 *  "5 ultrasonic sensers"
 *  "2x l298n moter driver"
 *  "sg 90 servo - 4"
 */
export function parseQuotationList(rawText: string): Array<{ rawItem: string; quantity: number }> {
  const lines = rawText
    .split(/[\n,;]|\band\b/i)
    .map((l) => l.trim())
    .filter((l) => l.length > 1)

  const parsedItems: Array<{ rawItem: string; quantity: number }> = []

  for (const line of lines) {
    // Skip greeting or filler phrases
    if (/^(hi|hello|hey|give me quote|calculate|can you|please|i need|quote for|pricing for)\b/i.test(line) && line.split(/\s+/).length <= 4) {
      continue
    }

    // Pattern A: Number at start -> "2 ardunio uno", "2x esp32", "5 pcs ultrasonic"
    const startNumMatch = line.match(/^\s*(?:-\s*|\d+[\.\)]\s*)?(\d+)\s*(?:x|pcs|pieces|nos|units|qty)?\s*[:\-]?\s*(.+)$/i)
    if (startNumMatch) {
      const qty = parseInt(startNumMatch[1], 10)
      const itemName = startNumMatch[2].trim()
      if (itemName) {
        parsedItems.push({ rawItem: itemName, quantity: isNaN(qty) || qty <= 0 ? 1 : qty })
        continue
      }
    }

    // Pattern B: Number at end -> require separator, unit, or whitespace (never split "DHT11" into "DHT" + 11)
    const endSepMatch = line.match(
      /^(.+?)(?:\s*(?:x|\*|×|qty|quantity|:|-)\s*(\d+)\s*(?:pcs|pieces|nos|units)?|\s+(\d+)\s*(?:pcs|pieces|nos|units))$/i
    )
    const endSpaceMatch = !endSepMatch ? line.match(/^(.+?)\s+(\d+)$/) : null
    const matchedEnd = endSepMatch || endSpaceMatch
    if (matchedEnd) {
      const itemName = matchedEnd[1].trim()
      const qtyRaw = matchedEnd[2] || endSepMatch?.[3] || "1"
      const qty = parseInt(qtyRaw, 10)
      const isModelSuffix = !endSepMatch && /^(?:esp|dht|lm|ne|ic|mpu|mq|l|hc|bmp|bme|ina|tcs|vl|max|ws|nrf|at|atmega)$/i.test(itemName)
      if (itemName && !isModelSuffix && !/^(total|sum|price|rs|inr)$/i.test(itemName)) {
        parsedItems.push({ rawItem: itemName, quantity: isNaN(qty) || qty <= 0 ? 1 : qty })
        continue
      }
    }

    // Pattern C: No explicit quantity -> default to 1
    const cleanLine = line.replace(/^\s*(?:-\s*|\d+[\.\)]\s*)/, "").trim()
    if (cleanLine && cleanLine.length >= 3) {
      parsedItems.push({ rawItem: cleanLine, quantity: 1 })
    }
  }

  return parsedItems
}

// ─── QUOTATION GENERATOR & CALCULATOR ────────────────────────────────────────

export function calculateQuotation(
  rawInput: string,
  customerInfo?: { name?: string; email?: string; phone?: string },
  customCatalog?: Product[]
): Quotation {
  const parsed = parseQuotationList(rawInput)
  const items: QuotationItem[] = []
  let unmatchedCount = 0

  for (const entry of parsed) {
    const match = matchComponent(entry.rawItem, customCatalog)

    if (match.product) {
      const unitPrice = match.product.price
      const lineTotal = unitPrice * entry.quantity

      items.push({
        rawQuery: entry.rawItem,
        matchedProduct: match.product,
        productName: match.product.name,
        category: match.product.category,
        quantity: entry.quantity,
        unitPrice,
        lineTotal,
        confidence: match.confidence,
        note: match.note,
      })
    } else {
      unmatchedCount += 1
      // Add unconfirmed placeholder with 0 price so customer & sales team see what was requested
      items.push({
        rawQuery: entry.rawItem,
        matchedProduct: null,
        productName: `[Unmatched: ${entry.rawItem}] (Requires manual review)`,
        category: "Custom Request",
        quantity: entry.quantity,
        unitPrice: 0,
        lineTotal: 0,
        confidence: 0,
        note: "Not found in standard catalog — manual price confirmation needed",
      })
    }
  }

  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0)
  
  // 2% promotional quote discount as defined in Go RoBo policy
  const discountPercent = 2
  const discountAmount = Math.round((subtotal * discountPercent) / 100)
  const subtotalAfterDiscount = subtotal - discountAmount

  // Free standard shipping on orders above ₹999, else flat ₹50
  const isFreeShipping = subtotalAfterDiscount >= 999
  const shipping = subtotal > 0 ? (isFreeShipping ? 0 : 50) : 0
  const shippingType = isFreeShipping
    ? "Free Standard All-India Delivery (Orders ≥ ₹999)"
    : "Flat ₹50 All-India Courier (BlueDart / DTDC / India Post)"

  const grandTotal = subtotalAfterDiscount + shipping

  const quoteId = `QUO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`
  const validUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })

  const notes = [
    "Prices are matched from live Go RoBo inventory with 100% pre-tested QA check.",
    "⚡ Buzz Delivery available in Chennai (2-4 hours delivery via Dunzo/Porter).",
    "Official Tax Invoice with HSN breakdown included on order confirmation.",
    "Includes 7-Day Replacement Guarantee for DOA / defective electronic components.",
  ]

  const quotation: Quotation = {
    id: quoteId,
    createdAt: new Date().toISOString(),
    customerName: customerInfo?.name || "Customer",
    customerEmail: customerInfo?.email || "",
    customerPhone: customerInfo?.phone || "",
    rawInput,
    items,
    unmatchedCount,
    subtotal,
    discountPercent,
    discountAmount,
    subtotalAfterDiscount,
    shipping,
    shippingType,
    grandTotal,
    validUntil,
    notes,
  }

  // Save quotation to local file storage for backup & auditing
  saveQuotation(quotation)

  return quotation
}

// ─── PERSISTENCE HELPER ───────────────────────────────────────────────────────

function saveQuotation(quote: Quotation) {
  try {
    const dir = path.join(process.cwd(), "data")
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    const filePath = path.join(dir, "quotations.json")

    let existing: Quotation[] = []
    if (fs.existsSync(filePath)) {
      try {
        existing = JSON.parse(fs.readFileSync(filePath, "utf-8"))
      } catch {
        existing = []
      }
    }

    existing.unshift(quote)
    // Keep last 100 quotations
    if (existing.length > 100) existing = existing.slice(0, 100)

    fs.writeFileSync(filePath, JSON.stringify(existing, null, 2), "utf-8")
  } catch (err) {
    console.warn("[lib/quotation] Failed to persist quotation locally:", err)
  }
}

// ─── EMAIL NOTIFICATION SENDER TO GOROBOSERVICES@GMAIL.COM ────────────────────

export async function sendQuotationEmailToGoRobo(quotation: Quotation): Promise<{ success: boolean; message: string }> {
  const targetEmail = "goroboservices@gmail.com"
  const ccEmail = "goroboservices@gmail.com"

  const timeFormatted = escapeHtml(
    new Date(quotation.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
  )
  const safeQuoteId = escapeHtml(quotation.id)
  const safeCustomerName = escapeHtml(quotation.customerName || "Anonymous Online Visitor")
  const safeCustomerEmail = quotation.customerEmail ? escapeHtml(quotation.customerEmail) : ""
  const safeCustomerPhone = escapeHtml(quotation.customerPhone || "Not provided")
  const safeValidUntil = escapeHtml(quotation.validUntil)
  const safeRawInput = escapeHtml(quotation.rawInput).replace(/\r?\n/g, "<br/>")
  const safeMailto = quotation.customerEmail
    ? encodeURIComponent(quotation.customerEmail.replace(/[\r\n<>"]/g, "").trim())
    : ""

  // Construct item rows with strict HTML escaping
  const itemRows = quotation.items
    .map(
      (item, idx) => `
      <tr style="border-bottom: 1px solid #e2e8f0; font-size: 13px;">
        <td style="padding: 10px; color: #64748b; text-align: center;">${idx + 1}</td>
        <td style="padding: 10px;">
          <strong style="color: #0f172a;">${escapeHtml(item.productName)}</strong><br/>
          <span style="font-size: 11px; color: #64748b;">Requested: <em>"${escapeHtml(item.rawQuery)}"</em> · ${escapeHtml(item.category)} (Match: ${item.confidence}%)</span>
        </td>
        <td style="padding: 10px; text-align: center; font-weight: 600;">${item.quantity}</td>
        <td style="padding: 10px; text-align: right; color: #334155;">₹${item.unitPrice.toLocaleString("en-IN")}</td>
        <td style="padding: 10px; text-align: right; font-weight: 700; color: #0284c7;">₹${item.lineTotal.toLocaleString("en-IN")}</td>
      </tr>
    `
    )
    .join("")

  const emailHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.5; color: #1e293b; background-color: #f1f5f9; margin: 0; padding: 20px; }
          .card { max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
          .header { background: linear-gradient(135deg, #0284c7, #2563eb, #1d4ed8); padding: 24px 30px; color: #ffffff; }
          .badge { display: inline-block; background: rgba(255,255,255,0.2); padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
          .title { font-size: 22px; font-weight: 800; margin: 10px 0 4px; }
          .subtitle { font-size: 13px; opacity: 0.9; margin: 0; }
          .content { padding: 28px 30px; }
          .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin-bottom: 22px; }
          .meta-item { font-size: 13px; }
          .meta-label { color: #64748b; font-size: 11px; text-transform: uppercase; font-weight: 700; display: block; margin-bottom: 2px; }
          .meta-value { font-weight: 600; color: #0f172a; }
          table { width: 100%; border-collapse: collapse; margin: 16px 0; }
          th { background: #f8fafc; padding: 10px; font-size: 11px; text-transform: uppercase; font-weight: 700; color: #475569; text-align: left; border-bottom: 2px solid #e2e8f0; }
          .totals-table { width: 100%; margin-top: 14px; }
          .totals-table td { padding: 6px 10px; font-size: 14px; text-align: right; }
          .total-row { font-size: 17px !important; font-weight: 800; color: #0f172a; border-top: 2px solid #0284c7; padding-top: 10px !important; }
          .raw-box { background: #f8fafc; border-left: 4px solid #0284c7; padding: 12px 16px; font-family: monospace; font-size: 12px; color: #334155; margin: 18px 0; border-radius: 4px; }
          .footer { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 30px; font-size: 12px; color: #64748b; text-align: center; }
          .btn { display: inline-block; background: #2563eb; color: #ffffff !important; padding: 10px 18px; border-radius: 6px; font-weight: 700; font-size: 13px; text-decoration: none; margin-top: 8px; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <span class="badge">Go RoBo Automated Quotation System</span>
            <div class="title">New Customer Component Quotation</div>
            <p class="subtitle">Quotation ID: <strong>${safeQuoteId}</strong> · Generated: ${timeFormatted}</p>
          </div>

          <div class="content">
            <div class="meta-grid">
              <div class="meta-item">
                <span class="meta-label">Customer Name</span>
                <span class="meta-value">${safeCustomerName}</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">Customer Email</span>
                <span class="meta-value">${safeCustomerEmail ? `<a href="mailto:${safeMailto}">${safeCustomerEmail}</a>` : "Not provided (guest chat)"}</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">Customer Phone</span>
                <span class="meta-value">${safeCustomerPhone}</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">Quotation Validity</span>
                <span class="meta-value">${safeValidUntil} (7 Days)</span>
              </div>
            </div>

            <p style="font-weight: 700; margin: 0 0 8px; font-size: 14px; color: #0f172a;">Customer's Original Requested List:</p>
            <div class="raw-box">${safeRawInput}</div>

            <p style="font-weight: 700; margin: 20px 0 8px; font-size: 14px; color: #0f172a;">Matched Components &amp; Price Breakdown:</p>
            <table>
              <thead>
                <tr>
                  <th style="width: 30px; text-align: center;">#</th>
                  <th>Component / SKU</th>
                  <th style="text-align: center;">Qty</th>
                  <th style="text-align: right;">Unit Price</th>
                  <th style="text-align: right;">Line Total</th>
                </tr>
              </thead>
              <tbody>
                ${itemRows}
              </tbody>
            </table>

            <table class="totals-table">
              <tr>
                <td style="color: #64748b;">Subtotal (${quotation.items.length} items):</td>
                <td style="width: 140px; font-weight: 600;">₹${quotation.subtotal.toLocaleString("en-IN")}</td>
              </tr>
              <tr>
                <td style="color: #16a34a;">Promotional Quote Discount (2%):</td>
                <td style="color: #16a34a; font-weight: 600;">-₹${quotation.discountAmount.toLocaleString("en-IN")}</td>
              </tr>
              <tr>
                <td style="color: #64748b;">${escapeHtml(quotation.shippingType)}:</td>
                <td style="font-weight: 600;">${quotation.shipping === 0 ? "FREE" : `₹${quotation.shipping}`}</td>
              </tr>
              <tr>
                <td class="total-row">Estimated Grand Total:</td>
                <td class="total-row">₹${quotation.grandTotal.toLocaleString("en-IN")}</td>
              </tr>
            </table>

            <div style="margin-top: 24px; padding: 14px; background: #e0f2fe; border-radius: 8px; font-size: 13px; color: #0369a1;">
              <strong>⚡ Action Required:</strong> To fulfill this quotation, reply to the customer or prepare this order in the Admin Dashboard.
            </div>
          </div>

          <div class="footer">
            <p style="margin: 0;">Sent automatically by Go RoBo AI Assistant to <strong>${escapeHtml(targetEmail)}</strong></p>
            <p style="margin: 4px 0 0; font-size: 11px;">Go RoBo Services · Chennai, Tamil Nadu, India · <a href="https://gorobo.in">gorobo.in</a></p>
          </div>
        </div>
      </body>
    </html>
  `

  const emailPayload = {
    customerName: quotation.customerName || "Component Quotation Visitor",
    customerEmail: quotation.customerEmail || "goroboservices@gmail.com",
    customerPhone: quotation.customerPhone,
    subject: `⚡ New Component Quotation Request [${quotation.id}] — ₹${quotation.grandTotal.toLocaleString("en-IN")}`,
    message: `New Quotation ${quotation.id} generated for ${quotation.items.length} components. Total: ₹${quotation.grandTotal}. Customer request: ${quotation.rawInput}`,
    source: "Go RoBo AI Chatbot Component Calculator",
    htmlContent: emailHtml,
    toEmail: targetEmail,
    metadata: {
      quotationId: quotation.id,
      grandTotal: quotation.grandTotal,
      itemCount: quotation.items.length,
      targetMail: targetEmail,
      ccMail: ccEmail,
    },
  }

  try {
    const res = await sendInquiryEmail(emailPayload)
    const sentLive = Boolean(res.success && res.provider !== "simulated")
    return {
      success: sentLive,
      message: sentLive
        ? `Quotation dispatched to ${targetEmail} (via ${res.provider})`
        : res.success
          ? `Quotation calculated (sales email not sent — ${res.message})`
          : res.message,
    }
  } catch (err: any) {
    console.warn("[lib/quotation] Error sending quotation email:", err)
    return {
      success: false,
      message: err.message || "Failed to dispatch email",
    }
  }
}

// ─── FORMAT MARKDOWN QUOTATION FOR CHATBOT ───────────────────────────────────

export function formatQuotationMarkdown(quotation: Quotation): string {
  const itemLines = quotation.items
    .map(
      (item, idx) =>
        `| ${idx + 1} | **${item.productName}** | ${item.quantity} | ₹${item.unitPrice.toLocaleString("en-IN")} | ₹${item.lineTotal.toLocaleString("en-IN")} |`
    )
    .join("\n")

  const dispatchBanner = quotation.emailSent
    ? `> ✉️ **Live Update:** This exact quotation and component list have been dispatched to **${quotation.emailRecipient || "goroboservices@gmail.com"}**. Our engineering sales desk is notified and will follow up.`
    : `> 📋 **Quotation Calculated:** Share reference \`${quotation.id}\` with our support desk or use Checkout to place this order directly.`

  return `
### 🧾 Official Go RoBo Component Quotation
**Quote Reference:** \`${quotation.id}\`  
**Valid Until:** ${quotation.validUntil} (7 Days)

| # | Component / Matched SKU | Qty | Unit Price | Total |
|:-:|:---|:-:|:-:|:-:|
${itemLines}

---
• **Subtotal:** ₹${quotation.subtotal.toLocaleString("en-IN")}  
• **Promotional Discount (2%):** -₹${quotation.discountAmount.toLocaleString("en-IN")}  
• **Delivery:** ${quotation.shipping === 0 ? "FREE Standard Courier" : "₹50 (Flat All-India)"}  
• **⚡ Estimated Grand Total:** **₹${quotation.grandTotal.toLocaleString("en-IN")}**

${dispatchBanner}

*Notes:*
- ⚡ **Buzz Delivery:** Same-day 2–4 hr express delivery available in Chennai.
- 📦 **QA Verified:** All microcontrollers, drivers, and sensors are pre-tested before dispatch.
- 📄 **Tax Invoice:** Certified invoice with itemized breakdown will be issued on order confirmation.
`.trim()
}
