import { escapeHtml } from "./validation"

/**
 * Go RoBo Email Service
 * Priority:
 *  1. Resend SDK (RESEND_API_KEY set)
 *  2. Resend REST fetch fallback
 *  3. Graceful simulation fallback ONLY when no live provider is configured (development/demo)
 */

export interface InquiryEmailPayload {
  customerName: string
  customerEmail: string
  customerPhone?: string
  subject?: string
  message: string
  source?: string
  metadata?: Record<string, any>
  htmlContent?: string
  toEmail?: string
}

export interface OrderEmailPayload {
  orderId: string
  customerName: string
  customerEmail?: string
  customerPhone?: string
  items: Array<{ name: string; quantity: number; price: number }>
  subtotal: number
  total: number
  deliveryMode: string
  downloadUrl?: string
}

export interface SendEmailResult {
  success: boolean
  id?: string
  provider: "resend" | "smtp" | "simulated"
  message: string
}

const SANDBOX_FALLBACK_EMAIL = (process.env.RESEND_SANDBOX_FALLBACK_EMAIL || "").trim()

const ADMIN_EMAIL =
  process.env.ADMIN_EMAIL || process.env.CONTACT_EMAIL || "goroboservices@gmail.com"
const FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL ||
  process.env.FROM_EMAIL ||
  "Go RoBo Support <onboarding@resend.dev>"

function sanitizeMailtoAddress(email?: string): string {
  const clean = String(email || "").replace(/[\r\n<>"]/g, "").trim()
  return encodeURIComponent(clean)
}

async function sendResendViaFetch(
  apiKey: string,
  toEmail: string,
  replyTo: string,
  subject: string,
  html: string
) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: [toEmail],
      reply_to: replyTo,
      subject,
      html,
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(errorText)
  }
  return response.json()
}

/**
 * Cleanly format HTML email template for customer inquiry or chatbot lead
 */
export function generateInquiryHtml(data: InquiryEmailPayload): string {
  const time = escapeHtml(
    new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
  )
  const safeName = escapeHtml(data.customerName || "Anonymous Visitor")
  const safeEmail = escapeHtml(data.customerEmail || "")
  const safePhone = data.customerPhone ? escapeHtml(data.customerPhone) : ""
  const safeSubject = data.subject ? escapeHtml(data.subject) : ""
  const safeSource = escapeHtml(data.source || "AI Customer Chatbot")
  const safeMessage = escapeHtml(data.message || "")
  const mailtoAddr = sanitizeMailtoAddress(data.customerEmail)
  const mailtoSubject = encodeURIComponent(
    `Re: Go RoBo Support - ${String(data.subject || "Your Inquiry").slice(0, 120)}`
  )

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #1e293b; background-color: #f8fafc; margin: 0; padding: 24px; }
          .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
          .header { background: linear-gradient(135deg, #0ea5e9, #2563eb); padding: 24px 32px; color: #ffffff; }
          .header h1 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.025em; }
          .header p { margin: 4px 0 0; opacity: 0.9; font-size: 13px; }
          .content { padding: 32px; }
          .badge { display: inline-block; padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: 600; text-transform: uppercase; background: #e0f2fe; color: #0284c7; }
          .meta-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0; }
          .meta-row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 14px; }
          .meta-label { color: #64748b; font-weight: 500; }
          .meta-val { color: #0f172a; font-weight: 600; }
          .message-box { background: #f1f5f9; border-left: 4px solid #2563eb; padding: 16px; border-radius: 4px; font-size: 14px; color: #1e293b; margin: 20px 0; white-space: pre-wrap; }
          .footer { padding: 16px 32px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; text-align: center; }
          .button { display: inline-block; background: #2563eb; color: #ffffff !important; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 13px; margin-top: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="badge">Go RoBo AI Notification</div>
            <h1>New Customer Inquiry &amp; Lead</h1>
            <p>Received via Go RoBo AI Assistant at ${time}</p>
          </div>
          <div class="content">
            <p style="margin-top: 0; font-size: 15px;">A new customer message was captured via the embedded AI Chatbot widget.</p>
            
            <div class="meta-box">
              <div class="meta-row">
                <span class="meta-label">Customer Name:</span>
                <span class="meta-val">${safeName}</span>
              </div>
              <div class="meta-row">
                <span class="meta-label">Email:</span>
                <span class="meta-val"><a href="mailto:${mailtoAddr}">${safeEmail}</a></span>
              </div>
              ${
                safePhone
                  ? `<div class="meta-row">
                      <span class="meta-label">Phone:</span>
                      <span class="meta-val">${safePhone}</span>
                    </div>`
                  : ""
              }
              ${
                safeSubject
                  ? `<div class="meta-row">
                      <span class="meta-label">Subject / Topic:</span>
                      <span class="meta-val">${safeSubject}</span>
                    </div>`
                  : ""
              }
              <div class="meta-row">
                <span class="meta-label">Source / Channel:</span>
                <span class="meta-val">${safeSource}</span>
              </div>
            </div>

            <h3 style="font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #475569; margin-bottom: 8px;">Customer Inquiry Message:</h3>
            <div class="message-box">${safeMessage}</div>

            <a href="mailto:${mailtoAddr}?subject=${mailtoSubject}" class="button">Reply to Customer Directly</a>
          </div>
          <div class="footer">
            Go RoBo Automated Dispatcher &bull; This message was triggered automatically by customer inquiry workflow.
          </div>
        </div>
      </body>
    </html>
  `
}

/**
 * Dispatch email via Resend SDK / Resend fetch, or simulation fallback only when unconfigured.
 */
export async function sendInquiryEmail(
  data: InquiryEmailPayload
): Promise<SendEmailResult> {
  const htmlContent = data.htmlContent || generateInquiryHtml(data)
  const targetEmail = data.toEmail || ADMIN_EMAIL
  const cleanSubjectHeader = String(data.subject || "")
    .replace(/[\r\n]/g, " ")
    .trim()
  const subject = cleanSubjectHeader
    ? `[Go RoBo] ${cleanSubjectHeader.replace(/^\[Go RoBo.*?\]\s*/i, "")}`
    : `[Go RoBo Lead] Inquiry from ${String(data.customerName || data.customerEmail).replace(/[\r\n]/g, " ")}`

  const resendApiKey = (process.env.RESEND_API_KEY || "").trim()
  const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER)
  let providerFailureMessage = ""

  if (resendApiKey) {
    try {
      let resendResult: any = null
      try {
        const { Resend } = await import("resend")
        const resend = new Resend(resendApiKey)
        const { data: result, error } = await resend.emails.send({
          from: FROM_EMAIL,
          to: [targetEmail],
          replyTo: data.customerEmail,
          subject,
          html: htmlContent,
        })

        if (error) throw error
        resendResult = result
        console.log(
          "[lib/email] Email sent via Resend SDK to",
          targetEmail,
          resendResult?.id
        )
      } catch (sdkErr: any) {
        console.warn(
          "[lib/email] Resend SDK unavailable, using fetch:",
          sdkErr?.message?.slice(0, 60)
        )
        resendResult = await sendResendViaFetch(
          resendApiKey,
          targetEmail,
          data.customerEmail,
          subject,
          htmlContent
        )
        console.log(
          "[lib/email] Email sent via Resend fetch:",
          resendResult?.id
        )
      }

      return {
        success: true,
        id: resendResult?.id,
        provider: "resend",
        message: "Email successfully delivered to admin via Resend.",
      }
    } catch (err: any) {
      providerFailureMessage = err?.message || "Resend delivery failed"
      console.warn("[lib/email] Resend failed:", providerFailureMessage)
    }
  }

  // Optional operator-explicit sandbox fallback ONLY after primary Resend fails
  if (
    resendApiKey &&
    SANDBOX_FALLBACK_EMAIL &&
    SANDBOX_FALLBACK_EMAIL.toLowerCase() !== targetEmail.toLowerCase()
  ) {
    try {
      const sandboxRes = await sendResendViaFetch(
        resendApiKey,
        SANDBOX_FALLBACK_EMAIL,
        data.customerEmail,
        subject,
        htmlContent
      )
      return {
        success: true,
        id: sandboxRes?.id,
        provider: "resend",
        message: "Email delivered via operator-configured sandbox fallback address.",
      }
    } catch (err: any) {
      providerFailureMessage = err?.message || providerFailureMessage || "Sandbox fallback failed"
      console.warn("[lib/email] Explicit sandbox fallback failed:", providerFailureMessage)
    }
  }

  if (resendApiKey || smtpConfigured) {
    return {
      success: false,
      provider: resendApiKey ? "resend" : "smtp",
      message: smtpConfigured && !resendApiKey
        ? "SMTP transport is not configured cleanly in this runtime; please set RESEND_API_KEY."
        : `Configured email delivery failed: ${providerFailureMessage || "provider rejected request"}`,
    }
  }

  // Graceful Simulation Fallback ONLY when no live provider is configured (development/demo)
  const simulatedId = `sim_msg_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .substring(2, 6)}`
  console.log(`[lib/email:SIMULATED] No live email provider configured:`, {
    id: simulatedId,
    to: targetEmail,
  })

  return {
    success: true,
    id: simulatedId,
    provider: "simulated",
    message: "Inquiry simulated (no live email provider configured).",
  }
}

/**
 * Dispatch an official order notification email to the admin and customer
 */
export async function sendOrderNotificationEmail(
  payload: OrderEmailPayload
): Promise<SendEmailResult> {
  const time = escapeHtml(
    new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
  )
  const deliveryLabel =
    payload.deliveryMode === "buzz"
      ? "⚡ Buzz Delivery (Same-Day 2–4h)"
      : payload.deliveryMode === "bolt"
      ? "🚀 Bolt Delivery (Ultra-Fast 1–2h)"
      : "Normal Standard Delivery (1–3 Days)"

  const safeOrderId = escapeHtml(payload.orderId)
  const safeCustomerName = escapeHtml(payload.customerName)
  const safePhone = escapeHtml(payload.customerPhone || "N/A")
  const safeCustomerEmail = payload.customerEmail ? escapeHtml(payload.customerEmail) : ""

  const itemsHtml = payload.items
    .map(
      (it) => `
    <tr style="border-bottom: 1px solid #e2e8f0;">
      <td style="padding: 10px 12px; font-size: 13px; color: #1e293b;">${escapeHtml(it.name)}</td>
      <td style="padding: 10px 12px; font-size: 13px; text-align: center; color: #475569;">${Number(it.quantity) || 1}</td>
      <td style="padding: 10px 12px; font-size: 13px; text-align: right; color: #1e293b; font-weight: 600;">₹${((Number(it.price) || 0) * (Number(it.quantity) || 1)).toLocaleString("en-IN")}</td>
    </tr>
  `
    )
    .join("")

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #1e293b; background-color: #f8fafc; margin: 0; padding: 24px; }
          .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; }
          .header { background: linear-gradient(135deg, #059669, #0284c7); padding: 24px 32px; color: #ffffff; }
          .content { padding: 32px; }
          .meta-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0; font-size: 14px; }
          table { width: 100%; border-collapse: collapse; margin: 20px 0; }
          th { background: #f1f5f9; padding: 10px 12px; font-size: 12px; text-transform: uppercase; color: #475569; text-align: left; }
          .footer { padding: 16px 32px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; text-align: center; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="margin: 0; font-size: 20px;">📦 Go RoBo Order Placed: ${safeOrderId}</h1>
            <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">Placed on ${time} IST</p>
          </div>
          <div class="content">
            <p>New order received for <strong>${safeCustomerName}</strong>.</p>
            <div class="meta-box">
              <div><strong>Order ID:</strong> ${safeOrderId}</div>
              <div><strong>Customer:</strong> ${safeCustomerName}</div>
              <div><strong>Phone:</strong> ${safePhone}</div>
              ${safeCustomerEmail ? `<div><strong>Email:</strong> ${safeCustomerEmail}</div>` : ""}
              <div><strong>Delivery Mode:</strong> ${escapeHtml(deliveryLabel)}</div>
              <div><strong>Grand Total:</strong> ₹${Number(payload.total || 0).toLocaleString("en-IN")}</div>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Component</th>
                  <th style="text-align: center;">Qty</th>
                  <th style="text-align: right;">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${itemsHtml}
              </tbody>
            </table>
          </div>
          <div class="footer">
            Go RoBo Automated Dispatcher &bull; Order Tracking: https://gorobo.in/track
          </div>
        </div>
      </body>
    </html>
  `

  return sendInquiryEmail({
    customerName: payload.customerName,
    customerEmail: payload.customerEmail || ADMIN_EMAIL,
    customerPhone: payload.customerPhone,
    subject: `[Go RoBo Order] ${payload.orderId} - ₹${payload.total} (${payload.customerName})`,
    message: `Order ${payload.orderId} placed for ${payload.customerName} (₹${payload.total}) via ${deliveryLabel}.`,
    source: "Cart Checkout",
    htmlContent: html,
    toEmail: ADMIN_EMAIL,
  })
}
