import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  getZohoEndpoints,
  isZohoCrmConfigured,
  mapOrderStatusToZohoStage,
  normalizeZohoPhone,
  resetZohoTokenCacheForTests,
  splitCustomerName,
  syncLeadToZohoCrm,
  syncOrderToZohoCrm,
  verifyZohoCrmConnection,
} from "@/lib/zoho-crm"

const ENV_KEYS = [
  "ZOHO_DC",
  "ZOHO_ACCOUNTS_URL",
  "ZOHO_API_DOMAIN",
  "ZOHO_CLIENT_ID",
  "ZOHO_CLIENT_SECRET",
  "ZOHO_REFRESH_TOKEN",
  "ZOHO_WEBHOOK_SECRET",
] as const

describe("Zoho CRM v8 Connector", () => {
  const prevEnv: Record<string, string | undefined> = {}

  beforeEach(() => {
    for (const k of ENV_KEYS) {
      prevEnv[k] = process.env[k]
      delete process.env[k]
    }
    resetZohoTokenCacheForTests()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    for (const k of ENV_KEYS) {
      if (prevEnv[k] === undefined) delete process.env[k]
      else process.env[k] = prevEnv[k]
    }
    resetZohoTokenCacheForTests()
  })

  it("splits customer names cleanly into Zoho First_Name and required Last_Name", () => {
    expect(splitCustomerName("")).toEqual({ lastName: "Go RoBo Customer" })
    expect(splitCustomerName("Karthik")).toEqual({ lastName: "Karthik" })
    expect(splitCustomerName("Rohan Varma Sharma")).toEqual({
      firstName: "Rohan Varma",
      lastName: "Sharma",
    })
  })

  it("normalizes Indian mobile numbers and rejects invalid strings", () => {
    expect(normalizeZohoPhone("98401 23456")).toBe("+919840123456")
    expect(normalizeZohoPhone("919150474495")).toBe("+919150474495")
    expect(normalizeZohoPhone("+14155550123")).toBe("+14155550123")
    expect(normalizeZohoPhone("123")).toBeUndefined()
  })

  it("maps Go RoBo order statuses to Zoho CRM Deal stages", () => {
    expect(mapOrderStatusToZohoStage("pending")).toBe("Qualification")
    expect(mapOrderStatusToZohoStage("confirmed")).toBe("Proposal/Price Quote")
    expect(mapOrderStatusToZohoStage("processing")).toBe("Proposal/Price Quote")
    expect(mapOrderStatusToZohoStage("shipped")).toBe("Negotiation/Review")
    expect(mapOrderStatusToZohoStage("out_for_delivery")).toBe("Negotiation/Review")
    expect(mapOrderStatusToZohoStage("delivered")).toBe("Closed Won")
    expect(mapOrderStatusToZohoStage("cancelled")).toBe("Closed Lost")
  })

  it("resolves Zoho endpoints by data center with India (.in) default", () => {
    expect(getZohoEndpoints()).toEqual({
      dc: "in",
      accountsUrl: "https://accounts.zoho.in",
      apiDomain: "https://www.zohoapis.in",
    })

    process.env.ZOHO_DC = "com"
    expect(getZohoEndpoints()).toEqual({
      dc: "com",
      accountsUrl: "https://accounts.zoho.com",
      apiDomain: "https://www.zohoapis.com",
    })
  })

  it("skips sync cleanly without throwing when Zoho env vars are absent", async () => {
    expect(isZohoCrmConfigured()).toBe(false)
    const leadRes = await syncLeadToZohoCrm({
      name: "Priya",
      email: "priya@example.com",
      source: "Test",
    })
    expect(leadRes.synced).toBe(false)
    expect(leadRes.skipped).toBe(true)
  })

  it("refreshes OAuth access token and upserts Leads, Contacts, Deals, and verifies org", async () => {
    process.env.ZOHO_DC = "in"
    process.env.ZOHO_CLIENT_ID = "1000.TESTCLIENT"
    process.env.ZOHO_CLIENT_SECRET = "test-secret"
    process.env.ZOHO_REFRESH_TOKEN = "1000.REFRESHTOKEN"

    const calls: Array<{ url: string; body?: unknown }> = []
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString()
      const parsedBody =
        typeof init?.body === "string" && init.body.startsWith("{")
          ? JSON.parse(init.body)
          : init?.body
      calls.push({ url, body: parsedBody })

      if (url.endsWith("/oauth/v2/token")) {
        return new Response(
          JSON.stringify({
            access_token: "1000.ACCESS_TOKEN",
            expires_in: 3600,
            api_domain: "https://www.zohoapis.in",
          }),
          { status: 200 }
        )
      }

      if (url.endsWith("/crm/v8/org")) {
        return new Response(
          JSON.stringify({
            org: [{ company_name: "Go RoBo Services", currency: "INR", country: "IN" }],
          }),
          { status: 200 }
        )
      }

      if (url.includes("/crm/v8/Contacts/upsert")) {
        return new Response(
          JSON.stringify({
            data: [{ status: "success", action: "insert", details: { id: "zoho_cnt_1" } }],
          }),
          { status: 200 }
        )
      }

      if (url.includes("/crm/v8/Deals/upsert")) {
        return new Response(
          JSON.stringify({
            data: [{ status: "success", action: "insert", details: { id: "zoho_deal_1" } }],
          }),
          { status: 200 }
        )
      }

      return new Response(
        JSON.stringify({
          data: [{ status: "success", action: "insert", details: { id: "zoho_lead_1" } }],
        }),
        { status: 200 }
      )
    })

    const leadRes = await syncLeadToZohoCrm({
      name: "Aarav Kumar",
      email: "aarav@iit.ac.in",
      phone: "9840123456",
      source: "Component Quotation",
      estimatedAmount: 4250,
      message: "Need Arduino + 4x N20 motors",
    })
    expect(leadRes).toEqual({
      synced: true,
      module: "Leads",
      recordId: "zoho_lead_1",
      action: "insert",
    })

    const orderRes = await syncOrderToZohoCrm({
      id: "ord_123",
      created_at: "2026-12-03T10:00:00.000Z",
      customer_name: "Meera Nair",
      phone: "9840098400",
      delivery_mode: "buzz",
      items: [{ itemId: "arduino-uno-r3", name: "Arduino Uno R3", quantity: 2, price: 450 }],
      subtotal: 900,
      status: "shipped",
      tracking_number: "GRB-8812A",
      carrier: "Porter Express",
      notes: null,
      maps_url: "https://www.google.com/maps?q=13.0067,80.2025",
      customer_email: "meera@example.com",
      doorstep_address: "Guindy Industrial Estate, Chennai",
    })
    expect(orderRes).toEqual({
      synced: true,
      module: "Deals",
      recordId: "zoho_deal_1",
      action: "insert",
      contactId: "zoho_cnt_1",
    })

    const dealCall = calls.find((c) => c.url.endsWith("/crm/v8/Deals/upsert"))
    const dealPayload = (dealCall?.body as { data: Array<Record<string, unknown>> }).data[0]
    expect(dealPayload.Deal_Name).toBe("Go RoBo GRB-8812A - Meera Nair")
    expect(dealPayload.Stage).toBe("Negotiation/Review")
    expect(dealPayload.Amount).toBe(900)
    expect(dealPayload.Contact_Name).toEqual({ id: "zoho_cnt_1" })

    const orgCheck = await verifyZohoCrmConnection()
    expect(orgCheck.connected).toBe(true)
    expect(orgCheck.orgName).toBe("Go RoBo Services")

    // Access token should be cached across all 4 API calls (only 1 OAuth refresh request!)
    const oauthCalls = calls.filter((c) => c.url.endsWith("/oauth/v2/token"))
    expect(oauthCalls.length).toBe(1)
  })
})
