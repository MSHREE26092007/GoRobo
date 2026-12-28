import { z } from "zod"

export const MAX_ITEMS = 200
export const MAX_QTY = 9999
export const MAX_NAME = 200

// Accept Indian mobile numbers or a full international number for WhatsApp.
const phone = z.string().trim().max(24)
  .transform(value => value.replace(/[ ()-]/g, ""))
  .pipe(z.string().regex(/^(?:[6-9]\d{9}|91[6-9]\d{9}|\+[1-9]\d{7,14})$/))
  .transform(value => value.startsWith("+") ? value : "+" + (value.length === 10 ? "91" : "") + value)

export const contactSchema = z.union([z.string().trim().email().max(254), phone])

const name = z.string().trim().min(1).max(MAX_NAME).regex(/^[^\p{Cc}]+$/u)
export const componentRequestSchema = z.strictObject({
  id: z.string().uuid(),
  customerName: name.max(120),
  contact: contactSchema,
  items: z.array(z.strictObject({
    name,
    quantity: z.number().int().min(1).max(MAX_QTY),
  })).min(1).max(MAX_ITEMS),
})

export type RequestedPart = z.infer<typeof componentRequestSchema>["items"][number]
