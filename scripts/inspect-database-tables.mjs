import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const client = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false }
});

async function run() {
  console.log("Checking Supabase Tables at:", supabaseUrl);

  const tables = ["gorobo_orders", "orders", "gorobo_wallet_entries", "products"];
  for (const t of tables) {
    const { count, error } = await client.from(t).select("*", { count: "exact", head: true });
    if (error) {
      console.log(`❌ ${t}: ${error.code} - ${error.message}`);
    } else {
      console.log(`✅ ${t}: exists! Count = ${count}`);
    }
  }
}

run().catch(console.error);

