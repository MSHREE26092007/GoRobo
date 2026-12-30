import { queryNeon } from "./postgres-db"
import { GOROBO_SUPABASE_URL, isSupabaseCloudConfigured } from "./supabase-config"

const destination = GOROBO_SUPABASE_URL + "/functions/v1/gorobo-order-sync"

// Every order change is queued in the same transaction as the Neon write.
// Concurrent checkout and admin refreshes can safely deliver the same revision.
export async function syncPendingOrders() {
  const token = process.env.GOROBO_ORDER_MIRROR_TOKEN
  if (!token || !isSupabaseCloudConfigured()) return false

  try {
    const rows = await queryNeon<{ id: string; sync_revision: string }>(
      `SELECT o.id, o.user_id, o.customer_name, o.customer_email, o.phone, o.delivery_mode,
              o.items, o.subtotal, o.delivery_fee, o.discount_amount, o.total, o.status,
              o.payment_status, o.tracking_number, o.carrier, o.courier_tracking_url,
              o.maps_url, o.doorstep_address, o.notes, o.invoice_number, o.invoice_generated_at,
              o.delivered_at, o.invoice_url, o.is_historical, o.created_at, o.updated_at,
              q.revision::text AS sync_revision
       FROM public.order_sync_queue q JOIN public.orders o ON o.id = q.order_id
       ORDER BY q.queued_at LIMIT 25`
    )
    if (!rows.length) return true
    const response = await fetch(destination, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(rows),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    })
    if (!response.ok || (await response.json()).accepted !== rows.length) {
      console.warn("Supabase order sync pending", response.status)
      return false
    }

    // Never acknowledge a newer edit made while the HTTP request was running.
    await queryNeon(
      `DELETE FROM public.order_sync_queue q USING
        jsonb_to_recordset($1::jsonb) AS sent(id uuid, revision bigint)
       WHERE q.order_id = sent.id AND q.revision = sent.revision`,
      [JSON.stringify(rows.map(row => ({ id: row.id, revision: row.sync_revision })))]
    )
    return true
  } catch {
    console.warn("Supabase order sync will retry on the next checkout or admin refresh.")
    return false
  }
}
