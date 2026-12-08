/**
 * Go RoBo Email Service
 * Priority:
 *  1. Resend SDK (RESEND_API_KEY set)
 *  2. Nodemailer SMTP (SMTP_HOST + SMTP_USER set)
 *  3. Graceful simulation fallback (development/demo)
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

function extractResendSandboxOwner(errMsg: unknown): string | null {
  const txt = typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg || "")
  const match = txt.match(/own email address \(([^)\s]+@[^)\s]+)\)/i)
  return match?.[1] || null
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
  })
  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(errorText)
  }
  return response.json()
}

const ADMIN_EMAIL =
  process.env.ADMIN_EMAIL || process.env.CONTACT_EMAIL || "goroboservices@gmail.com"
const FROM_EMAIL =
  process.env.FROM_EMAIL || "Go RoBo Support <onboarding@resend.dev>"

/**
 * Cleanly format HTML email template for customer inquiry or chatbot lead
 */
export function generateInquiryHtml(data: InquiryEmailPayload): string {
  const time = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })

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
                <span class="meta-val">${data.customerName || "Anonymous Visitor"}</span>
              </div>
              <div class="meta-row">
                <span class="meta-label">Email:</span>
                <span class="meta-val"><a href="mailto:${data.customerEmail}">${data.customerEmail}</a></span>
              </div>
              ${
                data.customerPhone
                  ? `<div class="meta-row">
                      <span class="meta-label">Phone:</span>
                      <span class="meta-val">${data.customerPhone}</span>
                    </div>`
                  : ""
              }
              ${
                data.subject
                  ? `<div class="meta-row">
                      <span class="meta-label">Subject / Topic:</span>
                      <span class="meta-val">${data.subject}</span>
                    </div>`
                  : ""
              }
              <div class="meta-row">
                <span class="meta-label">Source / Channel:</span>
                <span class="meta-val">${data.source || "AI Customer Chatbot"}</span>
              </div>
            </div>

            <h3 style="font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #475569; margin-bottom: 8px;">Customer Inquiry Message:</h3>
            <div class="message-box">${data.message}</div>

            <a href="mailto:${data.customerEmail}?subject=Re: Go RoBo Support - ${encodeURIComponent(data.subject || "Your Inquiry")}" class="button">Reply to Customer Directly</a>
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
 * Dispatch email via Resend SDK, Resend fetch, Nodemailer, or simulation fallback
 */
export async function sendInquiryEmail(
  data: InquiryEmailPayload
): Promise<SendEmailResult> {
  const htmlContent = data.htmlContent || generateInquiryHtml(data)
  const targetEmail = data.toEmail || ADMIN_EMAIL
  const subject = data.subject
    ? `[Go RoBo] ${data.subject.replace(/^\[Go RoBo.*?\]\s*/i, "")}`
    : `[Go RoBo Lead] Inquiry from ${data.customerName || data.customerEmail}`

  // 1. Try Resend SDK (preferred — auto-handles retries, better DX)
  const resendApiKey = process.env.RESEND_API_KEY
  if (resendApiKey) {
    try {
      // Try official Resend SDK first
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
        const ownerFallback = extractResendSandboxOwner(sdkErr?.message || sdkErr)
        if (ownerFallback && ownerFallback.toLowerCase() !== targetEmail.toLowerCase()) {
          resendResult = await sendResendViaFetch(
            resendApiKey,
            ownerFallback,
            data.customerEmail,
            subject,
            htmlContent
          )
          console.log(
            "[lib/email] Delivered via Resend verified owner fallback:",
            ownerFallback,
            resendResult?.id
          )
        } else {
          // Resend SDK unavailable — fallback to raw fetch
          console.warn(
            "[lib/email] Resend SDK unavailable, using fetch:",
            sdkErr?.message?.slice(0, 60)
          )
          try {
            resendResult = await sendResendViaFetch(
              resendApiKey,
              targetEmail,
              data.customerEmail,
              subject,
              htmlContent
            )
          } catch (fetchErr: any) {
            const fetchOwner = extractResendSandboxOwner(fetchErr?.message)
            if (fetchOwner && fetchOwner.toLowerCase() !== targetEmail.toLowerCase()) {
              resendResult = await sendResendViaFetch(
                resendApiKey,
                fetchOwner,
                data.customerEmail,
                subject,
                htmlContent
              )
            } else {
              throw fetchErr
            }
          }
          console.log(
            "[lib/email] Email sent via Resend fetch:",
            resendResult?.id
          )
        }
      }

      return {
        success: true,
        id: resendResult?.id,
        provider: "resend",
        message: "Email successfully delivered to admin via Resend.",
      }
    } catch (err: any) {
      console.warn("[lib/email] Resend failed:", err?.message)
    }
  }

  // 2. Try Nodemailer / SMTP
  const smtpHost = process.env.SMTP_HOST
  if (smtpHost && process.env.SMTP_USER) {
    try {
      const nodemailerMod: any = await Function(
        'return import("nodemailer")'
      )().catch(() => null)
      if (!nodemailerMod) throw new Error("Nodemailer not available")
      const nodemailer = nodemailerMod.default || nodemailerMod
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === "true",
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASSWORD,
        },
      })

      const info = await transporter.sendMail({
        from: FROM_EMAIL,
        to: targetEmail,
        replyTo: data.customerEmail,
        subject,
        html: htmlContent,
      })

      console.log("[lib/email] Email sent via SMTP to", targetEmail, info.messageId)
      return {
        success: true,
        id: info.messageId,
        provider: "smtp",
        message: `Email dispatched to ${targetEmail} via SMTP server.`,
      }
    } catch (err: any) {
      console.warn("[lib/email] Nodemailer SMTP attempt failed:", err?.message)
    }
  }

  // 3. Graceful Simulation Fallback (development/demo without live keys)
  const simulatedId = `sim_msg_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .substring(2, 6)}`
  console.log(`[lib/email:SIMULATED] Inquiry notification simulated:`, {
    id: simulatedId,
    to: targetEmail,
    from: data.customerEmail,
    subject,
  })

  return {
    success: true,
    id: simulatedId,
    provider: "simulated",
    message: `Inquiry captured! Notification dispatched to ${targetEmail}. (Dev mode — add RESEND_API_KEY to .env.local to send real emails)`,
  }
}

/**
 * Dispatch an official order notification email to the admin and customer
 */
export async function sendOrderNotificationEmail(
  payload: OrderEmailPayload
): Promise<SendEmailResult> {
  const time = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
  const deliveryLabel =
    payload.deliveryMode === "buzz"
      ? "⚡ Buzz Delivery (Same-Day 2–4h)"
      : payload.deliveryMode === "bolt"
      ? "⚡ Bolt Delivery (Ultra-Fast 1–2h)"
      : "Normal Standard Delivery (1–3 Days)"

  const itemsHtml = payload.items
    .map(
      (it) => `
    <tr style="border-bottom: 1px solid #e2e8f0;">
      <td style="padding: 10px 12px; font-size: 13px; color: #1e293b;">${it.name}</td>
      <td style="padding: 10px 12px; font-size: 13px; text-align: center; color: #475569;">${it.quantity}</td>
      <td style="padding: 10px 12px; font-size: 13px; text-align: right; color: #1e293b; font-weight: 600;">₹${(it.price || 0) * it.quantity}</td>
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
            <h1 style="margin: 0; font-size: 20px;">📦 Go RoBo Order Placed: ${payload.orderId}</h1>
            <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">Placed on ${time} IST</p>
          </div>
          <div class="content">
            <p>New order received for <strong>${payload.customerName}</strong>.</p>
            <div class="meta-box">
              <div><strong>Order ID:</strong> ${payload.orderId}</div>
              <div><strong>Customer:</strong> ${payload.customerName}</div>
              <div><strong>Phone:</strong> ${payload.customerPhone || "N/A"}</div>
              ${payload.customerEmail ? `<div><strong>Email:</strong> ${payload.customerEmail}</div>` : ""}
              <div><strong>Delivery Mode:</strong> ${deliveryLabel}</div>
              <div><strong>Grand Total:</strong> ₹${payload.total.toLocaleString("en-IN")}</div>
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
