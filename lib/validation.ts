import { z } from "zod"

// Shared primitives
const trimmedString = (min: number, max: number) =>
  z.string().trim().min(min).max(max)

const optionalTrimmedString = (max: number) =>
  z.string().trim().max(max).optional().nullable()

const phoneRegex = /^[+]?[\d\s\-().]{7,20}$/

export const phoneSchema = z
  .string()
  .trim()
  .regex(phoneRegex, "Invalid phone number format")
  .max(20)

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "OTP code must be 6 digits")

export const emailSchema = z
  .string()
  .trim()
  .email("Invalid email address")
  .max(254)

// Order & Checkout schemas (prices sent by client are NEVER trusted; server recalculates)
export const checkoutItemSchema = z
  .object({
    itemId: trimmedString(1, 120).optional(),
    id: trimmedString(1, 120).optional(),
    sku: trimmedString(1, 120).optional(),
    name: trimmedString(1, 200).optional(),
    quantity: z.coerce.number().int().min(1).max(500).optional(),
    qty: z.coerce.number().int().min(1).max(500).optional(),
  })
  .refine((item) => Boolean(item.itemId || item.sku || item.id || item.name), {
    message: "Each order item must specify a product itemId, id, sku, or name",
  })
  .transform((item) => {
    const resolvedQty = item.quantity ?? item.qty ?? 1
    return {
      ...item,
      quantity: resolvedQty,
    }
  })

export const shippingAddressObjectSchema = z.object({
  fullName: optionalTrimmedString(120),
  phone: optionalTrimmedString(20),
  addressLine1: optionalTrimmedString(250),
  addressLine2: optionalTrimmedString(250),
  city: optionalTrimmedString(100),
  state: optionalTrimmedString(100),
  pincode: optionalTrimmedString(12),
  country: optionalTrimmedString(80),
})

export const createOrderSchema = z.object({
  items: z.array(checkoutItemSchema).min(1, "Cart cannot be empty").max(100),
  name: optionalTrimmedString(120),
  customerName: optionalTrimmedString(120),
  customer_name: optionalTrimmedString(120),
  phone: optionalTrimmedString(20),
  customer_phone: optionalTrimmedString(20),
  mobile: optionalTrimmedString(20),
  email: z.union([emailSchema, z.literal(""), z.null()]).optional(),
  userEmail: z.union([emailSchema, z.literal(""), z.null()]).optional(),
  customer_email: z.union([emailSchema, z.literal(""), z.null()]).optional(),
  user_email: z.union([emailSchema, z.literal(""), z.null()]).optional(),
  address: optionalTrimmedString(500),
  doorstepAddress: optionalTrimmedString(500),
  doorstep_address: optionalTrimmedString(500),
  shipping_address: z.union([optionalTrimmedString(500), shippingAddressObjectSchema]).optional(),
  deliveryMode: z.enum(["normal", "buzz", "bolt"]).optional(),
  delivery_mode: z.enum(["normal", "buzz", "bolt"]).optional(),
  mapsUrl: optionalTrimmedString(500),
  maps_url: optionalTrimmedString(500),
  city: optionalTrimmedString(100),
  state: optionalTrimmedString(100),
  pincode: optionalTrimmedString(12),
  pin: optionalTrimmedString(12),
  notes: optionalTrimmedString(500),
  paymentMethod: z.enum(["cod", "upi", "card", "online", "razorpay", "wallet", "whatsapp", "COD", "UPI", "CARD", "ONLINE"]).optional(),
  payment_method: z.enum(["cod", "upi", "card", "online", "razorpay", "wallet", "whatsapp", "COD", "UPI", "CARD", "ONLINE"]).optional(),
  orderSource: z.enum(["website", "checkout", "whatsapp", "voice", "ai_estimator", "admin"]).optional(),
  promoCode: optionalTrimmedString(40),
})

export const orderStatusEnum = z.enum([
  "pending",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "refunded",
])

export const paymentStatusEnum = z.enum([
  "pending",
  "paid",
  "failed",
  "refunded",
])

export const adminUpdateOrderSchema = z.object({
  status: orderStatusEnum.optional(),
  payment_status: paymentStatusEnum.optional(),
  tracking_number: optionalTrimmedString(120),
  tracking_id: optionalTrimmedString(120),
  carrier: optionalTrimmedString(100),
  courier_name: optionalTrimmedString(100),
  carrier_tracking_url: optionalTrimmedString(500),
  courier_url: optionalTrimmedString(500),
  estimated_delivery: optionalTrimmedString(120),
  notes: optionalTrimmedString(500),
  admin_notes: optionalTrimmedString(500),
}).strict()

// Phone OTP & Saved Addresses (matches client AuthContext action names)
export const savedAddressInputSchema = z.object({
  id: optionalTrimmedString(80),
  tag: z.enum(["Lab / College", "Home", "Work", "Workshop", "Lab", "College", "Other"]).default("Home"),
  recipientName: trimmedString(2, 120).optional(),
  fullName: trimmedString(2, 120).optional(),
  phone: phoneSchema,
  addressLine: trimmedString(3, 300).optional(),
  addressLine1: trimmedString(3, 250).optional(),
  addressLine2: optionalTrimmedString(250),
  city: trimmedString(2, 100),
  state: trimmedString(2, 100),
  pincode: z.string().trim().regex(/^\d{6}$/, "Valid 6-digit pincode required"),
  landmark: optionalTrimmedString(150),
  mapsUrl: optionalTrimmedString(500),
  isDefault: z.boolean().optional(),
}).refine((a) => Boolean(a.addressLine || a.addressLine1), {
  message: "Address line is required",
})

export const phoneOtpActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("send-otp"),
    phone: phoneSchema,
  }),
  z.object({
    action: z.literal("verify-otp"),
    phone: phoneSchema,
    otp: otpCodeSchema,
    name: optionalTrimmedString(120),
    email: z.union([emailSchema, z.literal("")]).optional(),
  }),
  z.object({
    action: z.literal("save-address"),
    phone: phoneSchema.optional(),
    address: savedAddressInputSchema,
  }),
  z.object({
    action: z.literal("delete-address"),
    phone: phoneSchema.optional(),
    addressId: trimmedString(1, 80),
  }),
  z.object({
    action: z.literal("set-default-address"),
    phone: phoneSchema.optional(),
    addressId: trimmedString(1, 80),
  }),
  z.object({
    action: z.literal("update-profile"),
    phone: phoneSchema.optional(),
    name: optionalTrimmedString(120),
    email: z.union([emailSchema, z.literal("")]).optional(),
  }),
  z.object({
    action: z.literal("logout"),
  }),
])

// AI Project Estimator & Hardware Detection
export const projectEstimateSchema = z.object({
  prompt: trimmedString(3, 1500),
  budget: z.union([z.coerce.number().min(50).max(5000000), optionalTrimmedString(20)]).optional(),
  experience: z.enum(["beginner", "intermediate", "advanced", "student", "research", "hobbyist"]).optional(),
  category: optionalTrimmedString(80),
  mode: z.enum(["estimate", "bom", "chat", "image"]).optional(),
})

export const hardwareDetectJsonSchema = z.object({
  imageBase64: z.string().min(16).max(5_500_000), // ~4MB image encoded
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]).default("image/jpeg"),
  prompt: optionalTrimmedString(500),
})

// Chatbot
export const chatMessageItemSchema = z
  .object({
    role: z.enum(["user", "assistant", "model"]),
    content: trimmedString(1, 6000),
  })
  .refine((m) => m.role !== "user" || m.content.length <= 1500, {
    message: "User message must be at most 1500 characters",
  })

export const chatRequestSchema = z.object({
  message: optionalTrimmedString(1500),
  query: optionalTrimmedString(1500),
  prompt: optionalTrimmedString(1500),
  messages: z.array(chatMessageItemSchema).max(20).optional(),
  history: z.array(chatMessageItemSchema).max(20).optional(),
  action: z.enum(["chat", "quote", "whatsapp", "estimate", "search"]).optional(),
  mode: optionalTrimmedString(40),
  context: optionalTrimmedString(1000),
  language: optionalTrimmedString(20),
  useAi: z.boolean().optional(),
})

export const quoteRequestSchema = z.object({
  text: optionalTrimmedString(4000),
  bom: optionalTrimmedString(4000),
  query: optionalTrimmedString(1500),
  items: z
    .array(
      z.object({
        name: optionalTrimmedString(200),
        sku: optionalTrimmedString(120),
        qty: z.coerce.number().int().min(1).max(500).optional(),
        quantity: z.coerce.number().int().min(1).max(500).optional(),
      })
    )
    .max(100)
    .optional(),
})

export const semanticSearchQuerySchema = z.object({
  q: z.string().trim().max(200).default(""),
  category: z.string().trim().max(80).default(""),
  ai: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
})

// Email & Call & Marketing
export const emailSendSchema = z.object({
  type: z.enum(["order_confirmation", "status_update", "contact", "quote"]).optional(),
  to: emailSchema,
  subject: trimmedString(1, 200),
  customerName: optionalTrimmedString(120),
  orderId: optionalTrimmedString(100),
  status: optionalTrimmedString(60),
  message: optionalTrimmedString(4000),
  html: optionalTrimmedString(20000),
})

export const callRequestSchema = z.object({
  action: z.enum(["initiate", "status", "hangup", "callback"]).default("initiate"),
  to: phoneSchema.optional(),
  customerName: optionalTrimmedString(120),
  orderId: optionalTrimmedString(100),
  message: optionalTrimmedString(500),
})

export const marketingSubscribeSchema = z.object({
  email: emailSchema,
  source: optionalTrimmedString(60),
  name: optionalTrimmedString(120),
})

// Admin Auth & Components
export const adminLoginSchema = z.object({
  password: trimmedString(4, 256).optional(),
  key: trimmedString(4, 256).optional(),
  adminKey: trimmedString(4, 256).optional(),
  action: z.enum(["login", "logout", "check"]).optional(),
})

export const adminComponentPatchSchema = z.object({
  id: trimmedString(1, 120).optional(),
  sku: trimmedString(1, 120).optional(),
  name: optionalTrimmedString(200),
  price: z.coerce.number().min(1).max(1_000_000).optional(),
  base_price: z.coerce.number().min(0).max(1_000_000).optional(),
  margin: z.coerce.number().min(0).max(1_000_000).optional(),
  originalPrice: z.coerce.number().min(1).max(1_000_000).optional(),
  stock: z.coerce.number().int().min(0).max(1_000_000).optional(),
  inStock: z.boolean().optional(),
  in_stock: z.boolean().optional(),
  category: optionalTrimmedString(100),
  description: optionalTrimmedString(2000),
  imageUrl: optionalTrimmedString(500),
  datasheetUrl: optionalTrimmedString(500),
}).refine((v) => Boolean(v.id || v.sku), {
  message: "Component id or sku is required",
})

// Tracking & Geolocation
export const trackScrapePostSchema = z.object({
  url: z.string().trim().url().max(600),
  orderId: optionalTrimmedString(100),
  courier: optionalTrimmedString(80),
})

export const reverseGeocodeSchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lng: z.coerce.number().finite().min(-180).max(180),
})

const dialablePhoneString = (label = "Phone number") =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(20, `${label} is too long`)
    .refine((val) => {
      if (!/^[+]?[\d\s\-().]{6,20}$/.test(val)) return false
      const digits = val.replace(/\D/g, "")
      return digits.length >= 6 && digits.length <= 15
    }, `${label} must include at least 6 digits`)

// Admin Customer List schemas
export const adminCustomerCreateSchema = z.object({
  name: trimmedString(1, 120),
  custom_name: optionalTrimmedString(120),
  phone: dialablePhoneString("Mobile number"),
  email: z.union([emailSchema, z.literal(""), z.null()]).optional(),
  maps_url: optionalTrimmedString(500),
  doorstep_address: optionalTrimmedString(500),
  notes: optionalTrimmedString(1500),
})

export const adminCustomerPatchSchema = z.object({
  id: trimmedString(1, 120),
  name: trimmedString(1, 120).optional(),
  custom_name: optionalTrimmedString(120),
  phone: dialablePhoneString("Mobile number").optional(),
  email: z.union([emailSchema, z.literal(""), z.null()]).optional(),
  maps_url: optionalTrimmedString(500),
  doorstep_address: optionalTrimmedString(500),
  notes: optionalTrimmedString(1500),
})

// Admin WhatsApp & Order Notification Agent settings
export const adminNotificationSettingsSchema = z.object({
  action: z.enum(["save", "test"]),
  admin_whatsapp_phone: optionalTrimmedString(30),
  callmebot_api_key: optionalTrimmedString(200),
  twilio_whatsapp_from: optionalTrimmedString(40),
  twilio_content_sid: optionalTrimmedString(80),
  meta_phone_number_id: optionalTrimmedString(80),
  meta_access_token: optionalTrimmedString(400),
  meta_template_name: optionalTrimmedString(120),
  meta_template_language: optionalTrimmedString(20),
  webhook_url: optionalTrimmedString(500),
  twilio_sms_enabled: z.boolean().optional(),
  email_enabled: z.boolean().optional(),
  clear_callmebot_key: z.boolean().optional(),
  clear_meta_token: z.boolean().optional(),
  clear_webhook_url: z.boolean().optional(),
})

// Admin Google OAuth 2.0 Settings
export const adminGoogleAuthSettingsSchema = z.object({
  action: z.enum(["save", "clear"]),
  google_client_id: optionalTrimmedString(240),
  google_client_secret: optionalTrimmedString(240),
  clear_client_secret: z.boolean().optional(),
})

function hasValidImageMagicBytes(dataUrl: string): boolean {
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl)
  if (!match) return false

  const subtype = match[1].toLowerCase()
  const b64 = match[2]
  if (b64.length < 16 || b64.length % 4 === 1) return false

  let bytes: Buffer
  try {
    bytes = Buffer.from(b64, "base64")
  } catch {
    return false
  }
  if (bytes.length < 12) return false

  // Re-verify base64 canonical length / padding didn't silently ignore garbage
  if ((subtype === "jpeg" || subtype === "jpg") && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return true
  }
  if (
    subtype === "png" &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return true
  }
  if (
    subtype === "webp" &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true
  }
  return false
}

// Customer Received Components Photo Upload schemas
export const receivedPhotoItemSchema = z.object({
  id: z.string().uuid().optional(),
  itemId: trimmedString(1, 120),
  itemName: trimmedString(1, 240),
  imageDataUrl: z
    .string()
    .max(1_800_000, "Each photo must be under ~1.3 MB")
    .regex(
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i,
      "Only JPEG, PNG, or WebP images are allowed"
    )
    .refine(hasValidImageMagicBytes, "Image data could not be decoded as a valid JPEG, PNG, or WebP image"),
  caption: optionalTrimmedString(240),
})

export const receivedPhotoSubmissionSchema = z.object({
  codeOrOrderId: trimmedString(1, 120),
  phoneLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Last 4 digits must be 4 numbers")
    .optional(),
  customerNote: optionalTrimmedString(600),
  photos: z
    .array(receivedPhotoItemSchema)
    .min(1, "Please attach at least one photo of your received components")
    .max(12, "Maximum 12 photos per upload"),
})

/**
 * Formats Zod validation issues into a concise client-safe error string.
 */
export function formatZodError(err: z.ZodError): string {
  return err.issues
    .slice(0, 5)
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : ""
      return `${path}${issue.message}`
    })
    .join("; ")
}

/**
 * Escapes user-provided strings before embedding into HTML (emails/TwiML/invoices).
 */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function redactPromptTags(text: string): string {
  const tagStartRe = /<\/?(?:system|instruction|prompt|tool_call|function_call|assistant)(?=[\s>/])/gi
  let result = ""
  let cursor = 0

  while (cursor < text.length) {
    tagStartRe.lastIndex = cursor
    const match = tagStartRe.exec(text)
    if (!match) {
      result += text.slice(cursor)
      break
    }

    const matchStart = match.index
    const afterTagName = matchStart + match[0].length
    const closeIdx = text.indexOf(">", afterTagName)
    const nestedLtIdx = text.indexOf("<", afterTagName)

    if (closeIdx !== -1 && (nestedLtIdx === -1 || closeIdx < nestedLtIdx)) {
      result += text.slice(cursor, matchStart) + "[redacted-tag]"
      cursor = closeIdx + 1
    } else {
      result += text.slice(cursor, afterTagName)
      cursor = afterTagName
    }
  }

  return result
}

/**
 * Wraps untrusted user input cleanly for prompt-injection defense in LLM calls.
 */
export function sanitizePromptInput(input: string, maxLength = 1500): string {
  const safeBound = input
    .slice(0, Math.max(maxLength * 2, 100))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
  return redactPromptTags(safeBound)
    .trim()
    .slice(0, maxLength)
}
