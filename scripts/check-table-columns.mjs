import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const client = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false }
});

async function run() {
  const { data: oData, error: oErr } = await client.from("gorobo_orders").select("*").limit(1);
  console.log("gorobo_orders test query:", { oData, oErr });

  const { data: wData, error: wErr } = await client.from("gorobo_wallet_entries").select("*").limit(1);
  console.log("gorobo_wallet_entries test query:", { wData, wErr });
}

run().catch(console.error);

