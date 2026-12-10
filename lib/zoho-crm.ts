import type { Order, OrderStatus } from "@/lib/orders-local"

/**
 * Go RoBo Server-Side Zoho CRM v8 Connector
 *
 * Synchronizes storefront Leads (Chatbot inquiries, Component Quotes, AI Estimates,
 * Marketing subscribers, Callbacks), Contacts (Phone OTP / Customer accounts), and
 * Deals (Checkout orders & fulfillment stage updates) with Zoho CRM via OAuth2.
 *
 * NEVER import or execute this module in `"use client"` components.
 */

export type ZohoDataCenter = "in" | "com" | "eu" | "com.au" | "jp" | "ca" | "uk" | "sa"

const ZOHO_DC_DOMAINS: Record<ZohoDataCenter, { accounts: string; api: string }> = {
  in: { accounts: "https://accounts.zoho.in", api: "https://www.zohoapis.in" },
  com: { accounts: "https://accounts.zoho.com", api: "https://www.zohoapis.com" },
  eu: { accounts: "https://accounts.zoho.eu", api: "https://www.zohoapis.eu" },
  "com.au": { accounts: "https://accounts.zoho.com.au", api: "https://www.zohoapis.com.au" },
  jp: { accounts: "https://accounts.zoho.jp", api: "https://www.zohoapis.jp" },
  ca: { accounts: "https://accounts.zohocloud.ca", api: "https://www.zohoapis.ca" },
  uk: { accounts: "https://accounts.zoho.uk", api: "https://www.zohoapis.uk" },
  sa: { accounts: "https://accounts.zoho.sa", api: "https://www.zohoapis.sa" },
}

export interface ZohoCrmSyncResult {
  synced: boolean
  skipped?: boolean
  module?: "Leads" | "Contacts" | "Deals"
  recordId?: string
  action?: string
  contactId?: string
  error?: string
}

export interface ZohoLeadInput {
  name?: string
  email?: string
  phone?: string
  company?: string
  source: string
  subject?: string
  message?: string
  estimatedAmount?: number
}

export interface ZohoContactInput {
  name?: string
  email?: string
  phone?: string
  address?: string
  source?: string
}

const REQUEST_TIMEOUT_MS = 6000
const TOKEN_SAFETY_BUFFER_MS = 60_000

let cachedToken: { token: string; apiDomain: string; expiresAt: number } | null = null
let pendingRefreshPromise: Promise<{ token: string; apiDomain: string } | null> | null = null

function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error("lib/zoho-crm.ts is server-only and must never run in the browser")
  }
}

export function resolveZohoDataCenter(): ZohoDataCenter {
  const raw = (process.env.ZOHO_DC || "in").trim().toLowerCase()
  if (raw in ZOHO_DC_DOMAINS) {
    return raw as ZohoDataCenter
  }
  return "in"
}

export function getZohoEndpoints(): { dc: ZohoDataCenter; accountsUrl: string; apiDomain: string } {
  const dc = resolveZohoDataCenter()
  const preset = ZOHO_DC_DOMAINS[dc]
  const accountsUrl = (process.env.ZOHO_ACCOUNTS_URL || preset.accounts).replace(/\/+$/, "")
  const apiDomain = (process.env.ZOHO_API_DOMAIN || preset.api).replace(/\/+$/, "")
  return { dc, accountsUrl, apiDomain }
}

export function isZohoCrmConfigured(): boolean {
  return Boolean(
    process.env.ZOHO_CLIENT_ID?.trim() &&
      process.env.ZOHO_CLIENT_SECRET?.trim() &&
      process.env.ZOHO_REFRESH_TOKEN?.trim()
  )
}

export function getZohoCrmStatusSummary() {
  const { dc, accountsUrl, apiDomain } = getZohoEndpoints()
  const missingVars: string[] = []
  if (!process.env.ZOHO_CLIENT_ID?.trim()) missingVars.push("ZOHO_CLIENT_ID")
  if (!process.env.ZOHO_CLIENT_SECRET?.trim()) missingVars.push("ZOHO_CLIENT_SECRET")
  if (!process.env.ZOHO_REFRESH_TOKEN?.trim()) missingVars.push("ZOHO_REFRESH_TOKEN")

  return {
    configured: missingVars.length === 0,
    dc,
    accountsUrl,
    apiDomain,
    missingVars,
    webhookConfigured: Boolean(process.env.ZOHO_WEBHOOK_SECRET?.trim()),
  }
}

export function splitCustomerName(fullName?: string | null): {
  firstName?: string
  lastName: string
} {
  const clean = (fullName || "").trim().replace(/\s+/g, " ")
  if (!clean) return { lastName: "Go RoBo Customer" }
  const parts = clean.split(" ")
  if (parts.length === 1) {
    return { lastName: parts[0].slice(0, 80) }
  }
  const lastName = parts[parts.length - 1].slice(0, 80)
  const firstName = parts.slice(0, -1).join(" ").slice(0, 40)
  return { firstName, lastName }
}

export function normalizeZohoPhone(phone?: string | null): string | undefined {
  const raw = (phone || "").trim()
  if (!raw) return undefined
  const digits = raw.replace(/\D/g, "")
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91${digits}`
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+${digits}`
  }
  if (digits.length >= 7 && digits.length <= 15) {
    return raw.startsWith("+") ? `+${digits}` : digits
  }
  return undefined
}

export function mapOrderStatusToZohoStage(status?: OrderStatus | string | null): string {
  switch ((status || "").toLowerCase()) {
    case "confirmed":
    case "processing":
      return "Proposal/Price Quote"
    case "shipped":
    case "out_for_delivery":
      return "Negotiation/Review"
    case "delivered":
      return "Closed Won"
    case "cancelled":
      return "Closed Lost"
    case "pending":
    default:
      return "Qualification"
  }
}

export function resetZohoTokenCacheForTests(): void {
  cachedToken = null
  pendingRefreshPromise = null
}

/**
 * Exchanges ZOHO_REFRESH_TOKEN for a cached short-lived Zoho OAuth2 access token.
 */
export async function getZohoAccessToken(): Promise<{ token: string; apiDomain: string } | null> {
  assertServerOnly()
  if (!isZohoCrmConfigured()) return null

  const now = Date.now()
  if (cachedToken && cachedToken.expiresAt > now + TOKEN_SAFETY_BUFFER_MS) {
    return { token: cachedToken.token, apiDomain: cachedToken.apiDomain }
  }

  if (pendingRefreshPromise) {
    return pendingRefreshPromise
  }

  pendingRefreshPromise = (async () => {
    try {
      const { accountsUrl, apiDomain: defaultApiDomain } = getZohoEndpoints()
      const params = new URLSearchParams({
        grant_type: "refresh_token",
        client_id: process.env.ZOHO_CLIENT_ID!.trim(),
        client_secret: process.env.ZOHO_CLIENT_SECRET!.trim(),
        refresh_token: process.env.ZOHO_REFRESH_TOKEN!.trim(),
      })

      const res = await fetch(`${accountsUrl}/oauth/v2/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store",
      })

      if (!res.ok) {
        console.warn(`[zoho-crm] OAuth refresh failed with HTTP ${res.status}`)
        return null
      }

      const data = (await res.json()) as {
        access_token?: string
        expires_in?: number
        api_domain?: string
        error?: string
      }

      if (!data.access_token) {
        console.warn("[zoho-crm] OAuth response missing access_token:", data.error || "unknown")
        return null
      }

      const resolvedDomain = (data.api_domain || defaultApiDomain).replace(/\/+$/, "")
      const ttlMs = Math.max(120, Number(data.expires_in) || 3600) * 1000
      cachedToken = {
        token: data.access_token,
        apiDomain: resolvedDomain,
        expiresAt: Date.now() + ttlMs,
      }
      return { token: cachedToken.token, apiDomain: cachedToken.apiDomain }
    } catch (err: unknown) {
      console.warn(
        "[zoho-crm] OAuth refresh error:",
        err instanceof Error ? err.message : "unknown"
      )
      return null
    } finally {
      pendingRefreshPromise = null
    }
  })()

  return pendingRefreshPromise
}

async function zohoInsertOrUpsertRecord(
  module: "Leads" | "Contacts" | "Deals",
  record: Record<string, unknown>,
  duplicateCheckFields: string[],
  options?: { createOnly?: boolean }
): Promise<ZohoCrmSyncResult> {
  assertServerOnly()
  if (!isZohoCrmConfigured()) {
    return { synced: false, skipped: true, module, error: "Zoho CRM not configured" }
  }

  const auth = await getZohoAccessToken()
  if (!auth) {
    return { synced: false, module, error: "Failed to obtain Zoho OAuth access token" }
  }

  try {
    const endpoint = options?.createOnly
      ? `${auth.apiDomain}/crm/v8/${module}`
      : `${auth.apiDomain}/crm/v8/${module}/upsert`
    const payload = options?.createOnly
      ? { data: [record] }
      : { data: [record], duplicate_check_fields: duplicateCheckFields, trigger: ["workflow"] }

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Zoho-oauthtoken ${auth.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    })

    const json = (await res.json().catch(() => ({}))) as {
      data?: Array<{
        code?: string
        status?: string
        action?: string
        message?: string
        details?: { id?: string }
      }>
      message?: string
    }

    if (!res.ok) {
      return {
        synced: false,
        module,
        error: json.message || `Zoho API HTTP ${res.status}`,
      }
    }

    const first = json.data?.[0]
    if (first?.status === "error") {
      return {
        synced: false,
        module,
        error: first.message || first.code || (options?.createOnly ? "Zoho insert rejected" : "Zoho upsert rejected"),
      }
    }

    return {
      synced: true,
      module,
      recordId: first?.details?.id,
      action: first?.action || (options?.createOnly ? "created" : "upserted"),
    }
  } catch (err: unknown) {
    return {
      synced: false,
      module,
      error: err instanceof Error ? err.message : "Zoho CRM request failed",
    }
  }
}

async function zohoUpsertRecord(
  module: "Leads" | "Contacts" | "Deals",
  record: Record<string, unknown>,
  duplicateCheckFields: string[]
): Promise<ZohoCrmSyncResult> {
  return zohoInsertOrUpsertRecord(module, record, duplicateCheckFields)
}

/**
 * Creates or updates a Lead in Zoho CRM from storefront inquiries, quotes, estimates, calls, or newsletter signups.
 * Pass `{ createOnly: true }` for smoke tests so existing customer leads are never overwritten.
 */
export async function syncLeadToZohoCrm(
  input: ZohoLeadInput,
  options?: { createOnly?: boolean }
): Promise<ZohoCrmSyncResult> {
  assertServerOnly()
  const email = input.email?.trim()
  const phone = normalizeZohoPhone(input.phone)
  if (!email && !phone) {
    return { synced: false, skipped: true, module: "Leads", error: "Email or phone required for Lead" }
  }

  const { firstName, lastName } = splitCustomerName(input.name)
  const record: Record<string, unknown> = {
    Last_Name: lastName,
    Lead_Source: input.source,
    Lead_Status: "Not Contacted",
    Description: [
      input.subject ? `Subject: ${input.subject}` : null,
      typeof input.estimatedAmount === "number" && input.estimatedAmount > 0
        ? `Estimated Value: INR ${input.estimatedAmount.toLocaleString("en-IN")}`
        : null,
      input.message || null,
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 32000),
  }

  if (firstName) record.First_Name = firstName
  if (email) record.Email = email
  if (phone) record.Phone = phone
  if (input.company) record.Company = input.company.slice(0, 120)

  const duplicateFields = [
    ...(email ? ["Email"] : []),
    ...(phone ? ["Phone"] : []),
  ]
  if (options?.createOnly) {
    return zohoInsertOrUpsertRecord("Leads", record, duplicateFields, { createOnly: true })
  }
  return zohoUpsertRecord("Leads", record, duplicateFields)
}

/**
 * Upserts a Contact in Zoho CRM for OTP sign-ins and ordering customers.
 */
export async function upsertContactToZohoCrm(input: ZohoContactInput): Promise<ZohoCrmSyncResult> {
  assertServerOnly()
  const email = input.email?.trim()
  const phone = normalizeZohoPhone(input.phone)
  if (!email && !phone) {
    return { synced: false, skipped: true, module: "Contacts", error: "Email or phone required for Contact" }
  }

  const { firstName, lastName } = splitCustomerName(input.name)
  const record: Record<string, unknown> = {
    Last_Name: lastName,
    Lead_Source: input.source || "Go RoBo Storefront",
  }

  if (firstName) record.First_Name = firstName
  if (email) record.Email = email
  if (phone) record.Phone = phone
  if (input.address) record.Mailing_Street = input.address.slice(0, 250)

  const duplicateFields = [
    ...(email ? ["Email"] : []),
    ...(phone ? ["Phone"] : []),
  ]

  return zohoUpsertRecord("Contacts", record, duplicateFields)
}

async function findExistingDealIdByOrderId(
  orderId: string
): Promise<string | undefined> {
  const cleanOrderId = String(orderId || "").trim()
  if (!cleanOrderId) return undefined
  const auth = await getZohoAccessToken()
  if (!auth) return undefined

  try {
    const res = await fetch(
      `${auth.apiDomain}/crm/v8/Deals/search?word=${encodeURIComponent(cleanOrderId)}`,
      {
        headers: { Authorization: `Zoho-oauthtoken ${auth.token}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store",
      }
    )
    if (!res.ok) return undefined
    const json = (await res.json().catch(() => ({}))) as {
      data?: Array<{ id?: string; Description?: string }>
    }
    const matched = (json.data || []).find(
      (d) =>
        typeof d?.id === "string" &&
        typeof d?.Description === "string" &&
        d.Description.includes(`Order ID: ${cleanOrderId}`)
    )
    return matched?.id
  } catch {
    return undefined
  }
}

/**
 * Upserts the ordering customer into Contacts and creates/updates a Deal in Zoho CRM
 * reflecting the authoritative order subtotal and delivery fulfillment stage.
 */
export async function syncOrderToZohoCrm(order: Order): Promise<ZohoCrmSyncResult> {
  assertServerOnly()
  if (!isZohoCrmConfigured()) {
    return { synced: false, skipped: true, module: "Deals", error: "Zoho CRM not configured" }
  }

  const contactRes = await upsertContactToZohoCrm({
    name: order.customer_name,
    phone: order.phone,
    email: order.customer_email || undefined,
    address: order.doorstep_address || undefined,
    source: "Go RoBo Checkout",
  })

  const trackingTag = order.tracking_number || order.id
  const itemSummary = (order.items || [])
    .map((it) => `${it.quantity}x ${it.name || it.itemId} (@ INR ${it.price ?? 0})`)
    .join("\n")

  const createdDate = new Date(order.created_at || Date.now())
  const closingDate = (Number.isNaN(createdDate.getTime()) ? new Date() : createdDate)
    .toISOString()
    .slice(0, 10)

  const dealRecord: Record<string, unknown> = {
    Deal_Name: `Go RoBo ${trackingTag} - ${order.customer_name}`.slice(0, 120),
    Stage: mapOrderStatusToZohoStage(order.status),
    Amount: Math.round(Number(order.subtotal) || 0),
    Closing_Date: closingDate,
    Lead_Source: "Go RoBo Storefront",
    Description: [
      `Order ID: ${order.id}`,
      `Tracking Code: ${trackingTag}`,
      `Delivery Mode: ${order.delivery_mode}`,
      `Customer Phone: ${order.phone}`,
      order.doorstep_address ? `Address: ${order.doorstep_address}` : null,
      order.carrier ? `Carrier: ${order.carrier}` : null,
      order.maps_url ? `Map Pin: ${order.maps_url}` : null,
      `Payment Status: ${order.payment_status || "pending"}`,
      itemSummary ? `\nItems:\n${itemSummary}` : null,
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 32000),
  }

  if (contactRes.recordId) {
    dealRecord.Contact_Name = { id: contactRes.recordId }
  }

  const existingDealId = await findExistingDealIdByOrderId(order.id)
  if (existingDealId) {
    dealRecord.id = existingDealId
  }

  const result = await zohoUpsertRecord(
    "Deals",
    dealRecord,
    existingDealId ? ["id"] : ["Deal_Name"]
  )
  const contactOk = contactRes.synced || Boolean(contactRes.skipped)
  if (!contactOk) {
    return {
      ...result,
      synced: false,
      contactId: contactRes.recordId,
      error: [contactRes.error, result.error].filter(Boolean).join("; ") || "Contact sync failed",
    }
  }
  return {
    ...result,
    contactId: contactRes.recordId,
  }
}

/**
 * Verifies live Zoho CRM OAuth connectivity by querying `/crm/v8/org`.
 */
export async function verifyZohoCrmConnection(): Promise<{
  configured: boolean
  connected: boolean
  dc: ZohoDataCenter
  orgName?: string
  currency?: string
  country?: string
  error?: string
}> {
  assertServerOnly()
  const { dc } = getZohoEndpoints()
  if (!isZohoCrmConfigured()) {
    return {
      configured: false,
      connected: false,
      dc,
      error: "Add ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, and ZOHO_REFRESH_TOKEN to enable Zoho CRM.",
    }
  }

  const auth = await getZohoAccessToken()
  if (!auth) {
    return {
      configured: true,
      connected: false,
      dc,
      error: "OAuth refresh failed. Verify ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN, and ZOHO_DC.",
    }
  }

  try {
    const res = await fetch(`${auth.apiDomain}/crm/v8/org`, {
      method: "GET",
      headers: { Authorization: `Zoho-oauthtoken ${auth.token}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    })
    const json = (await res.json().catch(() => ({}))) as {
      org?: Array<{ company_name?: string; currency?: string; country?: string }>
      message?: string
    }
    if (!res.ok || !Array.isArray(json.org)) {
      return {
        configured: true,
        connected: false,
        dc,
        error: json.message || `Zoho org endpoint returned HTTP ${res.status}`,
      }
    }
    const org = json.org[0]
    return {
      configured: true,
      connected: true,
      dc,
      orgName: org?.company_name || "Zoho CRM Organization",
      currency: org?.currency,
      country: org?.country,
    }
  } catch (err: unknown) {
    return {
      configured: true,
      connected: false,
      dc,
      error: err instanceof Error ? err.message : "Failed to reach Zoho CRM API",
    }
  }
}
