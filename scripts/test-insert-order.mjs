import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const client = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false }
});

async function run() {
  const row = {
    id: '01b6ac57-4225-43d5-8bbc-32ca5d10b71b',
    user_name: 'Anurag Pradhan',
    phone_number: '7878056236',
    items: JSON.parse('[{"itemId": "8", "margin": 15, "quantity": 1, "basePrice": 74, "unitPrice": 89}]'),
    total: 89.00,
    created_at: '2026-09-21 11:12:00.632615+00',
    status: 'pending',
    subtotal: 0.00,
    discount_pct: 0.00,
    discount_amount: 0.00,
    gst_pct: 18.00,
    gst_amount: 0.00,
    shipment_cost: 0.00,
    notes: '',
    delivery_mode: 'buzz',
    maps_url: ''
  };

  const { data, error } = await client.from("gorobo_orders").upsert([row]).select();
  if (error) {
    console.error("Insert error in gorobo_orders:", error);
  } else {
    console.log("Successfully inserted sample row into gorobo_orders:", data);
  }
}

run().catch(console.error);

