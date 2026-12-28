import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { catalogLookup, parseList, parseRows, readListFile } from "./component-list"
import { contactSchema, MAX_ITEMS } from "./component-request"
import { queryNeon } from "./postgres-db"
import { POST } from "@/app/api/component-requests/route"

vi.mock("./postgres-db", () => ({ queryNeon: vi.fn() }))

describe("Component list import", () => {
  it("reads paste formats and preserves quantities, duplicates and unknown parts", () => {
    expect(parseList("1. 2x Arduino Uno, 3 SG90\n• HC-SR04 - 4 pcs\nCustom chassis × 2\nSG90")).toEqual([
      { name: "Arduino Uno", quantity: 2 },
      { name: "SG90", quantity: 3 },
      { name: "HC-SR04", quantity: 4 },
      { name: "Custom chassis", quantity: 2 },
      { name: "SG90", quantity: 1 },
    ])
  })

  it("keeps specifications and model numbers intact", () => {
    const names = ["18650 battery", "220 ohm resistor", "16x2 LCD", "5 V relay", "4 channel relay", "ESP32", "HC-SR04", "6x6x5 switch", "0.96 inch OLED"]
    expect(parseList(names.join("\n"))).toEqual(names.map(name => ({ name, quantity: 1 })))
    expect(parseList("10 x 220 ohm resistor")).toEqual([{ name: "220 ohm resistor", quantity: 10 }])
    expect(parseList("2x 18650 battery")).toEqual([{ name: "18650 battery", quantity: 2 }])
  })

  it("accepts spreadsheets, strips unrelated columns and supports quoted CSV", async () => {
    const file = new File(['\uFEFFQty,Component Name,Price\r\n2,"Cable, male to male",99.99'], "parts.csv")
    expect(await readListFile(file)).toEqual([{ name: "Cable, male to male", quantity: 2 }])
    expect(parseList("Name\tQty\nMotor\t3")).toEqual([{ name: "Motor", quantity: 3 }])
    expect(parseRows([["Serial", "Part", "Quantity"], [1, "Cable", 5]])).toEqual([{ name: "Cable", quantity: 5 }])
    expect(parseList("SKU,Name,Qty (pcs),Rate\nX1,Cable,4,30")).toEqual([{ name: "Cable", quantity: 4 }])
  })

  it("requests clarification instead of turning additional numeric cells into parts", () => {
    for (const input of ["Motor,2,100", "Board,1.5", "Value,Price\nLED,10", "A".repeat(10000)]) {
      expect(() => parseList(input)).toThrow()
    }
  })

  it("rejects invalid files, quantities and oversize lists without dropping rows", async () => {
    await expect(readListFile(new File(["abc"], "bad.exe"))).rejects.toThrow()
    await expect(readListFile(new File(["a".repeat(1024 * 1024 + 1)], "list.txt"))).rejects.toThrow()
    for (const bad of ["", "Name,Qty\nMotor,0", "Quantity,Name\n-5,Board", "Name,Qty\nCable,1.5", "Name,Qty\n,3", "Board x10000", "A\n".repeat(MAX_ITEMS + 1)]) {
      expect(() => parseList(bad)).toThrow()
    }
  })

  it("suggests catalog names without replacing unlisted or different models", () => {
    const lookup = catalogLookup([{ name: "Arduino Uno R3" }, { name: "HC-SR04 sensor" }])
    expect(lookup("hc sr04")).toBe("HC-SR04 sensor")
    expect(lookup("Arduino Uno")).toBe("Arduino Uno R3")
    expect(lookup("Arduino Uno R4")).toBeUndefined()
    const board = catalogLookup([{ name: "Arduino Uno Kit" }, { name: "Arduino Uno SMD R3" }])
    expect(board("Arduino Uno")).toBe("Arduino Uno SMD R3")
    expect(board("Arduino Uno Kit")).toBe("Arduino Uno Kit")
  })
})

const submission = {
  id: crypto.randomUUID(), customerName: "Test Maker", contact: "maker@example.invalid",
  items: [{ name: "Test part", quantity: 2 }],
}

function post(body: unknown, origin = "https://go-robo.vercel.app") {
  return POST(new NextRequest("https://go-robo.vercel.app/api/component-requests", {
    method: "POST", headers: { "content-type": "application/json", origin, "x-real-ip": crypto.randomUUID() },
    body: JSON.stringify(body),
  }))
}

describe("Component request intake", () => {
  beforeEach(() => { vi.mocked(queryNeon).mockReset() })

  it("normalizes WhatsApp numbers", () => {
    expect(contactSchema.parse("90000 00000")).toBe("+919000000000")
    expect(contactSchema.parse("+1 202 555 0101")).toBe("+12025550101")
    expect(contactSchema.safeParse("000000").success).toBe(false)
  })

  it("writes the confirmed list and returns only the reference", async () => {
    vi.mocked(queryNeon).mockResolvedValueOnce([{ id: submission.id }])
    const result = await post(submission)
    expect(result.status).toBe(201)
    expect(await result.json()).toEqual({ id: submission.id })
    expect(queryNeon).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("INSERT INTO public.component_requests"),
      [submission.id, submission.customerName, submission.contact, JSON.stringify(submission.items)])
  })

  it("rejects foreign origins, missing contact details and customer-supplied prices", async () => {
    expect((await post(submission, "https://untrusted.invalid")).status).toBe(403)
    expect((await post({ ...submission, contact: "" })).status).toBe(400)
    expect((await post({ ...submission, items: [{ name: "Motor", quantity: 1, price: 1 }] })).status).toBe(400)
    expect((await post({ ...submission, items: [] })).status).toBe(400)
    expect(queryNeon).not.toHaveBeenCalled()
  })

  it("confirms an exact retry but never overwrites an existing request", async () => {
    vi.mocked(queryNeon).mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: submission.id }])
    expect((await post(submission)).status).toBe(200)
    vi.mocked(queryNeon).mockResolvedValue([])
    expect((await post({ ...submission, customerName: "Changed" })).status).toBe(409)
  })

  it("never reports success or exposes database details on storage failure", async () => {
    vi.mocked(queryNeon).mockRejectedValueOnce(new Error("private db details"))
    const result = await post(submission)
    expect(result.status).toBe(503)
    expect(await result.text()).not.toContain("private db details")
  })
})
