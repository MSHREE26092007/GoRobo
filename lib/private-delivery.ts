import type { Order } from "./orders-db"
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto"


function key() {
  const secret =
    process.env.DELIVERY_SECRET ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.ADMIN_TOKEN_SECRET ||
    process.env.ADMIN_SECRET_KEY ||
    process.env.ADMIN_PASSWORD ||
    (process.env.NODE_ENV !== "production" && process.env.VERCEL !== "1"
      ? "gorobo-dev-private-delivery-key"
      : "")
  if (!secret) throw new Error("Private delivery storage is unavailable")
  return createHmac("sha256", secret).update("gorobo/private-delivery/v1").digest()
}

export function sealDelivery(id: string, url: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(), iv)
  cipher.setAAD(Buffer.from(id))
  const body = Buffer.concat([cipher.update(url, "utf8"), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")
}

export function readDelivery(id: string, notes?: string | null): string | null {
  try {
    const token = JSON.parse(notes || "{}")?.privateDelivery
    if (!token) return null
    const data = Buffer.from(token, "base64url")
    const decipher = createDecipheriv("aes-256-gcm", key(), data.subarray(0,12))
    decipher.setAAD(Buffer.from(id))
    decipher.setAuthTag(data.subarray(12,28))
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8")
  } catch { return null }
}

export function publicCode(order: Order) {
  const code = order.tracking_number || ""
  return /^GRB-[a-z0-9-]{1,80}$/i.test(code) ? code : null
}

export function customerOrder(order: Order) {
  return {
    id: order.id, created_at: order.created_at, status: order.status,
    tracking_number: publicCode(order), customer_name: order.customer_name,
    phone: order.phone, delivery_mode: order.delivery_mode, items: order.items,
    subtotal: order.subtotal, delivered_at: order.delivered_at,
    payment_status: order.payment_status, doorstep_address: order.doorstep_address,
    estimated_delivery: order.estimated_delivery ?? null,
    estimated_delivery_updated_at: order.estimated_delivery_updated_at ?? null,
    carrier: "Go RoBo", carrier_tracking_url: null, notes: null, maps_url: null,
  }
}

// Only a validated duration or clock time can leave this parser.
const hosts = ["porter.in", "prtr.in", "rapido.bike", "rapido.link", "rpd.link", "dunzo.com", "dnzo.in"]

export function courierURL(input: string): URL | null {
  try {
    const url = new URL(input)
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null
    return hosts.some(h => url.hostname === h || url.hostname.endsWith("." + h)) ? url : null
  } catch { return null }
}

export function parseETA(html: string): string | null {
  const source = html.replace(/\\"/g, '"').replace(/<[^>]{1,500}>/g, " ").replace(/&nbsp;/gi, " ")
  const labels = /(?:\b(?:delivery[_ ]?eta|drop[_ ]?eta|estimated[_ ]?(?:arrival|delivery)(?:[_ ]?time)?|eta|arriv(?:es|ing)(?: in| by| at)?|delivery by)\b)["']?\s*[:=\-]?\s*["']?/gi
  for (const match of source.matchAll(labels)) {
    if (/(?:pickup|pick.up|vendor|warehouse|origin)[\s_"':-]*$/i.test(source.slice(Math.max(0, match.index - 35), match.index))) continue
    const value = source.slice(match.index + match[0].length, match.index + match[0].length + 60)
    if (/^(?:\d+\s*(?:minutes?|mins?)|\d{1,2}:\d{2})\s*(?:to|at|until)\s+(?:the\s+)?(?:pickup|warehouse|vendor|origin)/i.test(value)) continue
    const mins = value.match(/^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*(?:min(?:ute)?s?)\b/i)
    if (mins && (!mins[2] || +mins[2] >= +mins[1])) return String(+mins[1]) + (mins[2] ? "–" + Number(mins[2]) : "") + " min"
    const clock = value.match(/^(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*([ap]m)\b/i)
    if (clock) return Number(clock[1]) + ":" + (clock[2] || "00") + " " + clock[3].toUpperCase()
    const hour = value.match(/^([01]?\d|2[0-3]):([0-5]\d)(?![:\d])/)
    if (hour) return hour[1].padStart(2,"0") + ":" + hour[2]
  }
  return null
}

export async function deliveryETA(input: string): Promise<string | null> {
  let url = courierURL(input)
  const signal = AbortSignal.timeout(5500)
  try {
    for (let i = 0; url && i < 5; i++) {
      const res = await fetch(url, { redirect: "manual", signal, cache: "no-store", headers: { Accept: "text/html,application/json" } })
      const location = res.headers.get("location")
      if (res.status >= 300 && res.status < 400 && location) {
        await res.body?.cancel()
        url = courierURL(new URL(location, url).href)
        continue
      }
      if (!res.ok || !res.body) return null
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let html = ""
      try {
        while (html.length < 1500000) {
          const chunk = await reader.read()
          if (chunk.done) break
          html += decoder.decode(chunk.value, { stream: true })
        }
      } finally { await reader.cancel() }
      return parseETA(html)
    }
  } catch { /* Never log private URLs or provider responses. */ }
  return null
}

