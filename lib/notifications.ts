import fs from "fs"
import os from "os"
import path from "path"
import crypto from "crypto"
import { isPostgresConfigured, queryNeon } from "@/lib/postgres-db"
import { getLiveProducts } from "@/lib/products-db"
import { products as staticProducts } from "@/lib/products"
import {
  buildOrderAlertMessage,
  resolveOrderItemName,
  type Order,
  type OrderItem,
} from "@/lib/orders-local"
import { sendOrderNotificationEmail } from "@/lib/email"
import {
  getAdminPhone,
  getTelephonySid,
  getTelephonyToken,
  isTelephonyConfigured,
  sendTwilioSms,
} from "@/lib/twilio"
import { isSafeOutboundUrl } from "@/lib/security"

export interface NotificationSettingsRecord {
  admin_whatsapp_phone: string
  callmebot_api_key: string
  twilio_whatsapp_from: string
  meta_phone_number_id: string
  meta_access_token: string
  webhook_url: string
  twilio_sms_enabled: boolean
  email_enabled: boolean
  updated_at: string
}

export interface NotificationDeliveryResult {
  channel: "callmebot_whatsapp" | "twilio_whatsapp" | "meta_whatsapp" | "agent_webhook" | "twilio_sms" | "email" | "whatsapp_agent"
  status: "sent" | "failed" | "unconfigured"
  detail: string
}

export interface NotificationLogEntry {
  id: string
  order_id: string
  tracking_number: string | null
  channel: string
  status: string
  detail: string
  created_at: string
}

export interface MaskedNotificationStatus {
  admin_whatsapp_phone_masked: string
  has_admin_whatsapp_phone: boolean
  has_callmebot_key: boolean
  twilio_whatsapp_from: string
  has_twilio_creds: boolean
  meta_phone_number_id: string
  has_meta_token: boolean
  webhook_url: string
  twilio_sms_enabled: boolean
  email_enabled: boolean
  whatsapp_configured: boolean
  active_channels: string[]
  updated_at: string
}

let tablesReadyPromise: Promise<void> | null = null

function getPrimarySettingsFile(): string {
  return path.join(process.cwd(), "data", "notification_settings.json")
}

function getTmpSettingsFile(): string {
  return path.join(os.tmpdir(), "gorobo-notification-settings.json")
}

function getTmpLogsFile(): string {
  return path.join(os.tmpdir(), "gorobo-notification-logs.json")
}

function readLocalSettings(): Partial<NotificationSettingsRecord> | null {
  for (const file of [getTmpSettingsFile(), getPrimarySettingsFile()]) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        return JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8")) as Partial<NotificationSettingsRecord>
      }
    } catch {
      // try next path
    }
  }
  return null
}

function writeLocalSettings(settings: NotificationSettingsRecord): void {
  const payload = JSON.stringify(settings, null, 2)
  try {
    const primary = getPrimarySettingsFile()
    const dir = path.dirname(primary)
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true })
    }
    fs.writeFileSync(/*turbopackIgnore: true*/ primary, payload, "utf-8")
    return
  } catch {
    // read-only serverless bundle
  }
  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ getTmpSettingsFile(), payload, "utf-8")
  } catch {
    // ignore
  }
}

function appendLocalLog(entry: NotificationLogEntry): void {
  try {
    let logs: NotificationLogEntry[] = []
    const file = getTmpLogsFile()
    if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
      const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8"))
      if (Array.isArray(parsed)) logs = parsed as NotificationLogEntry[]
    }
    logs.unshift(entry)
    fs.writeFileSync(/*turbopackIgnore: true*/ file, JSON.stringify(logs.slice(0, 50), null, 2), "utf-8")
  } catch {
    // ignore
  }
}

function readLocalLogs(): NotificationLogEntry[] {
  try {
    const file = getTmpLogsFile()
    if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
      const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf-8"))
      if (Array.isArray(parsed)) return parsed as NotificationLogEntry[]
    }
  } catch {
    // ignore
  }
  return []
}

/** Normalizes a phone string into E.164 format (+91... fallback for 10-digit Indian numbers). */
export function normalizeToE164(phone: string): string {
  const trimmed = String(phone || "").trim()
  if (!trimmed) return ""
  const digits = trimmed.replace(/\D/g, "")
  if (!digits) return ""
  if (trimmed.startsWith("+") && digits.length >= 10) return `+${digits}`
  if (digits.length === 10) return `+91${digits}`
  return `+${digits}`
}

function maskPhoneLast4(phone: string): string {
  const digits = phone.replace(/\D/g, "")
  if (digits.length < 4) return phone ? "••••" : ""
  return `+•• ••••••${digits.slice(-4)}`
}

async function ensureNotificationTables(): Promise<void> {
  if (!isPostgresConfigured()) return
  if (!tablesReadyPromise) {
    tablesReadyPromise = (async () => {
      await queryNeon(`
        CREATE TABLE IF NOT EXISTS public.notification_settings (
          id text PRIMARY KEY,
          admin_whatsapp_phone text,
          callmebot_api_key text,
          twilio_whatsapp_from text,
          meta_phone_number_id text,
          meta_access_token text,
          webhook_url text,
          twilio_sms_enabled boolean NOT NULL DEFAULT false,
          email_enabled boolean NOT NULL DEFAULT true,
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `)
      await queryNeon(`
        CREATE TABLE IF NOT EXISTS public.notification_logs (
          id uuid PRIMARY KEY,
          order_id text NOT NULL,
          tracking_number text,
          channel text NOT NULL,
          status text NOT NULL,
          detail text NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `)
    })().catch((err) => {
      tablesReadyPromise = null
      throw err
    })
  }
  await tablesReadyPromise
}

function mergeWithEnvDefaults(stored?: Partial<NotificationSettingsRecord> | null): NotificationSettingsRecord {
  const envAdminPhone = process.env.ADMIN_WHATSAPP_TO || getAdminPhone() || ""
  return {
    admin_whatsapp_phone: stored?.admin_whatsapp_phone?.trim() || envAdminPhone.trim(),
    callmebot_api_key: stored?.callmebot_api_key?.trim() || (process.env.CALLMEBOT_API_KEY || "").trim(),
    twilio_whatsapp_from: stored?.twilio_whatsapp_from?.trim() || (process.env.TWILIO_WHATSAPP_FROM || "").trim(),
    meta_phone_number_id: stored?.meta_phone_number_id?.trim() || (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim(),
    meta_access_token: stored?.meta_access_token?.trim() || (process.env.WHATSAPP_CLOUD_TOKEN || "").trim(),
    webhook_url: stored?.webhook_url?.trim() || (process.env.WHATSAPP_AGENT_WEBHOOK_URL || "").trim(),
    twilio_sms_enabled:
      typeof stored?.twilio_sms_enabled === "boolean"
        ? stored.twilio_sms_enabled
        : process.env.TWILIO_SEND_ADMIN_SMS === "true",
    email_enabled: typeof stored?.email_enabled === "boolean" ? stored.email_enabled : true,
    updated_at: stored?.updated_at || new Date().toISOString(),
  }
}

export async function getEffectiveNotificationSettings(): Promise<NotificationSettingsRecord> {
  if (isPostgresConfigured()) {
    try {
      await ensureNotificationTables()
      const rows = await queryNeon(`SELECT * FROM public.notification_settings WHERE id = 'default' LIMIT 1`)
      if (rows.length > 0) {
        const r = rows[0]
        const dbStored: Partial<NotificationSettingsRecord> = {
          admin_whatsapp_phone: r.admin_whatsapp_phone ? String(r.admin_whatsapp_phone) : undefined,
          callmebot_api_key: r.callmebot_api_key ? String(r.callmebot_api_key) : undefined,
          twilio_whatsapp_from: r.twilio_whatsapp_from ? String(r.twilio_whatsapp_from) : undefined,
          meta_phone_number_id: r.meta_phone_number_id ? String(r.meta_phone_number_id) : undefined,
          meta_access_token: r.meta_access_token ? String(r.meta_access_token) : undefined,
          webhook_url: r.webhook_url ? String(r.webhook_url) : undefined,
          twilio_sms_enabled: Boolean(r.twilio_sms_enabled),
          email_enabled: r.email_enabled === undefined ? true : Boolean(r.email_enabled),
          updated_at:
            r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || new Date().toISOString()),
        }
        return mergeWithEnvDefaults(dbStored)
      }
    } catch (err) {
      console.warn("[notifications] Settings read warning:", err)
    }
  }
  return mergeWithEnvDefaults(readLocalSettings())
}

export async function saveNotificationSettings(patch: {
  admin_whatsapp_phone?: string | null
  callmebot_api_key?: string | null
  twilio_whatsapp_from?: string | null
  meta_phone_number_id?: string | null
  meta_access_token?: string | null
  webhook_url?: string | null
  twilio_sms_enabled?: boolean
  email_enabled?: boolean
  clear_callmebot_key?: boolean
  clear_meta_token?: boolean
}): Promise<NotificationSettingsRecord> {
  const current = await getEffectiveNotificationSettings()
  const next: NotificationSettingsRecord = {
    admin_whatsapp_phone:
      patch.admin_whatsapp_phone !== undefined
        ? String(patch.admin_whatsapp_phone || "").trim()
        : current.admin_whatsapp_phone,
    callmebot_api_key: patch.clear_callmebot_key
      ? ""
      : patch.callmebot_api_key && patch.callmebot_api_key.trim()
      ? patch.callmebot_api_key.trim()
      : current.callmebot_api_key,
    twilio_whatsapp_from:
      patch.twilio_whatsapp_from !== undefined
        ? String(patch.twilio_whatsapp_from || "").trim()
        : current.twilio_whatsapp_from,
    meta_phone_number_id:
      patch.meta_phone_number_id !== undefined
        ? String(patch.meta_phone_number_id || "").trim()
        : current.meta_phone_number_id,
    meta_access_token: patch.clear_meta_token
      ? ""
      : patch.meta_access_token && patch.meta_access_token.trim()
      ? patch.meta_access_token.trim()
      : current.meta_access_token,
    webhook_url:
      patch.webhook_url !== undefined ? String(patch.webhook_url || "").trim() : current.webhook_url,
    twilio_sms_enabled:
      patch.twilio_sms_enabled !== undefined ? patch.twilio_sms_enabled : current.twilio_sms_enabled,
    email_enabled: patch.email_enabled !== undefined ? patch.email_enabled : current.email_enabled,
    updated_at: new Date().toISOString(),
  }

  writeLocalSettings(next)

  if (isPostgresConfigured()) {
    await ensureNotificationTables()
    await queryNeon(
      `INSERT INTO public.notification_settings (
        id, admin_whatsapp_phone, callmebot_api_key, twilio_whatsapp_from,
        meta_phone_number_id, meta_access_token, webhook_url,
        twilio_sms_enabled, email_enabled, updated_at
      ) VALUES (
        'default', $1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz
      )
      ON CONFLICT (id) DO UPDATE SET
        admin_whatsapp_phone = EXCLUDED.admin_whatsapp_phone,
        callmebot_api_key = EXCLUDED.callmebot_api_key,
        twilio_whatsapp_from = EXCLUDED.twilio_whatsapp_from,
        meta_phone_number_id = EXCLUDED.meta_phone_number_id,
        meta_access_token = EXCLUDED.meta_access_token,
        webhook_url = EXCLUDED.webhook_url,
        twilio_sms_enabled = EXCLUDED.twilio_sms_enabled,
        email_enabled = EXCLUDED.email_enabled,
        updated_at = EXCLUDED.updated_at`,
      [
        next.admin_whatsapp_phone,
        next.callmebot_api_key,
        next.twilio_whatsapp_from,
        next.meta_phone_number_id,
        next.meta_access_token,
        next.webhook_url,
        next.twilio_sms_enabled,
        next.email_enabled,
        next.updated_at,
      ]
    )
  }

  return next
}

export function buildMaskedNotificationStatus(settings: NotificationSettingsRecord): MaskedNotificationStatus {
  const hasTwilioCreds = isTelephonyConfigured()
  const activeChannels: string[] = []
  if (settings.callmebot_api_key && settings.admin_whatsapp_phone) activeChannels.push("CallMeBot WhatsApp")
  if (settings.twilio_whatsapp_from && hasTwilioCreds && settings.admin_whatsapp_phone) activeChannels.push("Twilio WhatsApp")
  if (settings.meta_access_token && settings.meta_phone_number_id && settings.admin_whatsapp_phone) {
    activeChannels.push("Meta WhatsApp Cloud")
  }
  if (settings.webhook_url) activeChannels.push("Agent Webhook")
  if (settings.twilio_sms_enabled && hasTwilioCreds && settings.admin_whatsapp_phone) activeChannels.push("Twilio SMS")
  if (settings.email_enabled) activeChannels.push("Admin Email")

  const whatsappConfigured =
    Boolean(settings.admin_whatsapp_phone) &&
    Boolean(
      settings.callmebot_api_key ||
        (settings.twilio_whatsapp_from && hasTwilioCreds) ||
        (settings.meta_access_token && settings.meta_phone_number_id) ||
        settings.webhook_url
    )

  return {
    admin_whatsapp_phone_masked: maskPhoneLast4(settings.admin_whatsapp_phone),
    has_admin_whatsapp_phone: Boolean(settings.admin_whatsapp_phone),
    has_callmebot_key: Boolean(settings.callmebot_api_key),
    twilio_whatsapp_from: settings.twilio_whatsapp_from,
    has_twilio_creds: hasTwilioCreds,
    meta_phone_number_id: settings.meta_phone_number_id,
    has_meta_token: Boolean(settings.meta_access_token),
    webhook_url: settings.webhook_url,
    twilio_sms_enabled: settings.twilio_sms_enabled,
    email_enabled: settings.email_enabled,
    whatsapp_configured: whatsappConfigured,
    active_channels: activeChannels,
    updated_at: settings.updated_at,
  }
}

async function recordNotificationLogs(
  orderId: string,
  trackingNumber: string | null,
  results: NotificationDeliveryResult[]
): Promise<void> {
  const now = new Date().toISOString()
  for (const r of results) {
    const entry: NotificationLogEntry = {
      id: crypto.randomUUID(),
      order_id: orderId,
      tracking_number: trackingNumber,
      channel: r.channel,
      status: r.status,
      detail: r.detail.slice(0, 500),
      created_at: now,
    }
    appendLocalLog(entry)
    if (isPostgresConfigured()) {
      try {
        await ensureNotificationTables()
        await queryNeon(
          `INSERT INTO public.notification_logs (id, order_id, tracking_number, channel, status, detail, created_at)
           VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::timestamptz)`,
          [entry.id, entry.order_id, entry.tracking_number, entry.channel, entry.status, entry.detail, entry.created_at]
        )
      } catch (err) {
        console.warn("[notifications] Log write warning:", err)
      }
    }
  }
}

export async function getRecentNotificationLogs(limit = 20): Promise<NotificationLogEntry[]> {
  if (isPostgresConfigured()) {
    try {
      await ensureNotificationTables()
      const rows = await queryNeon(
        `SELECT * FROM public.notification_logs ORDER BY created_at DESC LIMIT $1`,
        [Math.max(1, Math.min(50, limit))]
      )
      return rows.map((r) => ({
        id: String(r.id),
        order_id: String(r.order_id),
        tracking_number: r.tracking_number ? String(r.tracking_number) : null,
        channel: String(r.channel),
        status: String(r.status),
        detail: String(r.detail || ""),
        created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ""),
      }))
    } catch {
      // fall back cleanly
    }
  }
  return readLocalLogs().slice(0, limit)
}

async function sendViaCallMeBot(
  phoneE164: string,
  apiKey: string,
  message: string
): Promise<NotificationDeliveryResult> {
  const digits = phoneE164.replace(/\D/g, "")
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(digits)}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(apiKey)}`
  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(10000) })
    const text = await res.text()
    const cleanText = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    if (!res.ok || /error|invalid|not registered/i.test(cleanText)) {
      return {
        channel: "callmebot_whatsapp",
        status: "failed",
        detail: `HTTP ${res.status}: ${cleanText.slice(0, 200) || "CallMeBot rejected request"}`,
      }
    }
    return {
      channel: "callmebot_whatsapp",
      status: "sent",
      detail: cleanText.slice(0, 180) || "Message queued by CallMeBot WhatsApp",
    }
  } catch (err) {
    return {
      channel: "callmebot_whatsapp",
      status: "failed",
      detail: err instanceof Error ? err.message : String(err),
    }
  }
}

async function sendViaTwilioWhatsApp(
  phoneE164: string,
  fromRaw: string,
  message: string
): Promise<NotificationDeliveryResult> {
  const sid = getTelephonySid()
  const token = getTelephonyToken()
  if (!isTelephonyConfigured()) {
    return {
      channel: "twilio_whatsapp",
      status: "unconfigured",
      detail: "TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN missing",
    }
  }
  const normalizedFrom = fromRaw.startsWith("whatsapp:") ? fromRaw : `whatsapp:${normalizeToE164(fromRaw)}`
  const normalizedTo = `whatsapp:${phoneE164}`
  const form = new URLSearchParams({ From: normalizedFrom, To: normalizedTo, Body: message })
  const authHeader = "Basic " + Buffer.from(`${sid}:${token}`).toString("base64")
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
      signal: AbortSignal.timeout(10000),
    })
    const body = (await res.json().catch(() => ({}))) as { sid?: string; message?: string; status?: string }
    if (!res.ok) {
      return {
        channel: "twilio_whatsapp",
        status: "failed",
        detail: body.message || `Twilio HTTP ${res.status}`,
      }
    }
    return {
      channel: "twilio_whatsapp",
      status: "sent",
      detail: `Twilio WhatsApp SID ${body.sid || "queued"} (${body.status || "accepted"})`,
    }
  } catch (err) {
    return {
      channel: "twilio_whatsapp",
      status: "failed",
      detail: err instanceof Error ? err.message : String(err),
    }
  }
}

async function sendViaMetaWhatsApp(
  phoneE164: string,
  phoneNumberId: string,
  accessToken: string,
  message: string
): Promise<NotificationDeliveryResult> {
  const recipient = phoneE164.replace(/\D/g, "")
  try {
    const res = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: recipient,
        type: "text",
        text: { preview_url: false, body: message },
      }),
      signal: AbortSignal.timeout(10000),
    })
    const body = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>
      error?: { message?: string }
    }
    if (!res.ok) {
      return {
        channel: "meta_whatsapp",
        status: "failed",
        detail: body.error?.message || `Meta Cloud API HTTP ${res.status}`,
      }
    }
    return {
      channel: "meta_whatsapp",
      status: "sent",
      detail: `Meta message ID ${body.messages?.[0]?.id || "sent"}`,
    }
  } catch (err) {
    return {
      channel: "meta_whatsapp",
      status: "failed",
      detail: err instanceof Error ? err.message : String(err),
    }
  }
}

async function sendViaAgentWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<NotificationDeliveryResult> {
  if (!isSafeOutboundUrl(webhookUrl)) {
    return {
      channel: "agent_webhook",
      status: "failed",
      detail: "Blocked unsafe webhook URL",
    }
  }
  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) {
      return {
        channel: "agent_webhook",
        status: "failed",
        detail: `Webhook HTTP ${res.status}`,
      }
    }
    return {
      channel: "agent_webhook",
      status: "sent",
      detail: `Delivered HTTP ${res.status} to webhook agent`,
    }
  } catch (err) {
    return {
      channel: "agent_webhook",
      status: "failed",
      detail: err instanceof Error ? err.message : String(err),
    }
  }
}

async function buildCatalogNameMap(): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  try {
    const live = await getLiveProducts()
    for (const p of live.items || []) {
      if (p.id && p.name) map.set(p.id.toLowerCase(), p.name)
    }
  } catch {
    // static fallback below
  }
  for (const p of staticProducts) {
    if (p.id && p.name && !map.has(p.id.toLowerCase())) {
      map.set(p.id.toLowerCase(), p.name)
    }
  }
  return map
}

export async function enrichOrderItemsWithFullNames(items: OrderItem[]): Promise<OrderItem[]> {
  const nameMap = await buildCatalogNameMap()
  return (items || []).map((it) => ({
    ...it,
    name: resolveOrderItemName(it, nameMap),
  }))
}

async function deliverTextAlertAcrossChannels(input: {
  settings: NotificationSettingsRecord
  orderId: string
  trackingNumber: string | null
  message: string
  webhookPayload: Record<string, unknown>
  emailTask?: Promise<NotificationDeliveryResult> | null
}): Promise<NotificationDeliveryResult[]> {
  const { settings, orderId, trackingNumber, message, webhookPayload, emailTask } = input
  const adminPhoneE164 = normalizeToE164(settings.admin_whatsapp_phone)
  const tasks: Array<Promise<NotificationDeliveryResult>> = []
  let hasWhatsappTransport = false

  if (settings.callmebot_api_key && adminPhoneE164) {
    hasWhatsappTransport = true
    tasks.push(sendViaCallMeBot(adminPhoneE164, settings.callmebot_api_key, message))
  }

  if (settings.twilio_whatsapp_from && adminPhoneE164) {
    hasWhatsappTransport = true
    tasks.push(sendViaTwilioWhatsApp(adminPhoneE164, settings.twilio_whatsapp_from, message))
  }

  if (settings.meta_access_token && settings.meta_phone_number_id && adminPhoneE164) {
    hasWhatsappTransport = true
    tasks.push(
      sendViaMetaWhatsApp(
        adminPhoneE164,
        settings.meta_phone_number_id,
        settings.meta_access_token,
        message
      )
    )
  }

  if (settings.webhook_url) {
    hasWhatsappTransport = true
    tasks.push(
      sendViaAgentWebhook(settings.webhook_url, {
        ...webhookPayload,
        adminPhone: adminPhoneE164 || null,
      })
    )
  }

  if (!hasWhatsappTransport) {
    tasks.push(
      Promise.resolve({
        channel: "whatsapp_agent",
        status: "unconfigured",
        detail:
          "No automated WhatsApp agent configured yet. Open /admin -> WhatsApp Alerts to connect CallMeBot (1-click free) or Webhook/Cloud API.",
      })
    )
  }

  if (settings.twilio_sms_enabled && adminPhoneE164) {
    tasks.push(
      sendTwilioSms(adminPhoneE164, message).then((smsRes) => ({
        channel: "twilio_sms" as const,
        status: smsRes.simulated ? ("failed" as const) : ("sent" as const),
        detail: smsRes.simulated
          ? smsRes.error || "Twilio SMS simulated (no purchased sender)"
          : `Twilio SMS SID ${smsRes.sid || "sent"}`,
      }))
    )
  }

  if (emailTask) {
    tasks.push(emailTask)
  }

  const settled = await Promise.all(tasks)
  await recordNotificationLogs(orderId, trackingNumber, settled)
  return settled
}

/**
 * Dispatches "Order Came!" alerts across all configured WhatsApp Agent gateways,
 * custom webhooks, Twilio SMS (if enabled), and Admin email, persisting audit logs.
 */
export async function dispatchOrderCameNotifications(order: {
  id: string
  tracking_number?: string | null
  customer_name: string
  customer_email?: string | null
  phone: string
  delivery_mode: string
  items: OrderItem[]
  subtotal: number
  total?: number
  doorstep_address?: string | null
  maps_url?: string | null
}): Promise<NotificationDeliveryResult[]> {
  const settings = await getEffectiveNotificationSettings()
  const resolvedItems = await enrichOrderItemsWithFullNames(order.items || [])
  const totalAmount = order.total ?? order.subtotal
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://go-robo.vercel.app"

  const message = buildOrderAlertMessage({
    orderId: order.id,
    trackingNumber: order.tracking_number,
    customerName: order.customer_name,
    phone: order.phone,
    deliveryMode: order.delivery_mode,
    items: resolvedItems,
    total: totalAmount,
    address: order.doorstep_address,
    mapsUrl: order.maps_url,
    appUrl,
  })

  const emailTask = settings.email_enabled
    ? sendOrderNotificationEmail({
        orderId: order.tracking_number || order.id,
        customerName: order.customer_name,
        customerPhone: order.phone,
        customerEmail: order.customer_email || undefined,
        deliveryMode: order.delivery_mode,
        items: resolvedItems.map((it) => ({
          name: it.name || it.itemId,
          quantity: it.quantity,
          price: it.price || 0,
        })),
        subtotal: order.subtotal,
        total: totalAmount,
      })
        .then((emailRes) => ({
          channel: "email" as const,
          status:
            emailRes.provider === "simulated"
              ? ("unconfigured" as const)
              : emailRes.success
              ? ("sent" as const)
              : ("failed" as const),
          detail: emailRes.message,
        }))
        .catch((err) => ({
          channel: "email" as const,
          status: "failed" as const,
          detail: err instanceof Error ? err.message : String(err),
        }))
    : null

  return deliverTextAlertAcrossChannels({
    settings,
    orderId: order.id,
    trackingNumber: order.tracking_number || null,
    message,
    webhookPayload: {
      event: "order.came",
      title: `Order Came! (#${order.tracking_number || order.id})`,
      message,
      order: {
        ...order,
        items: resolvedItems,
        total: totalAmount,
      },
    },
    emailTask,
  })
}

/** Notifies admin via WhatsApp/Webhook when a customer uploads received component photos. */
export async function dispatchReceivedPhotosAlert(input: {
  orderId: string
  trackingNumber: string | null
  customerName: string
  phone: string
  itemNames: string[]
  photoCount: number
  customerNote?: string | null
}): Promise<NotificationDeliveryResult[]> {
  const settings = await getEffectiveNotificationSettings()
  const code = input.trackingNumber || input.orderId.slice(0, 8)
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://go-robo.vercel.app").replace(/\/+$/, "")
  const message = [
    `📸 Received Component Photos Uploaded (#${code})`,
    `👤 Customer: ${input.customerName}`,
    `🖼️ Photos: ${input.photoCount}`,
    ...input.itemNames.map((n) => `• ${n}`),
    ...(input.customerNote ? [`📝 Note: ${input.customerNote}`] : []),
    `🔗 View in Admin: ${appUrl}/admin`,
  ].join("\n")

  return deliverTextAlertAcrossChannels({
    settings,
    orderId: input.orderId,
    trackingNumber: input.trackingNumber,
    message,
    webhookPayload: {
      event: "order.received_photos",
      title: `Received Photos Uploaded (#${code})`,
      message,
      orderId: input.orderId,
      trackingNumber: input.trackingNumber,
      photoCount: input.photoCount,
      itemNames: input.itemNames,
    },
  })
}

export async function dispatchOrderObjectAlert(order: Order): Promise<NotificationDeliveryResult[]> {
  return dispatchOrderCameNotifications({
    id: order.id,
    tracking_number: order.tracking_number,
    customer_name: order.customer_name,
    customer_email: order.customer_email,
    phone: order.phone,
    delivery_mode: order.delivery_mode,
    items: order.items,
    subtotal: order.subtotal,
    total: order.subtotal,
    doorstep_address: order.doorstep_address,
    maps_url: order.maps_url,
  })
}
