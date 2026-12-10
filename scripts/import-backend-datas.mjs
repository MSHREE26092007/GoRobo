import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error("Missing Supabase credentials in .env.local");
  process.exit(1);
}

const client = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false },
});

const ordersFile = "C:/Users/mshre/.gemini/antigravity/brain/e7e408c8-7cc4-4375-b7fe-541d46af62c1/.user_uploaded/media_1794112314667_b81cb5ec.sql";
const walletFile = "C:/Users/mshre/.gemini/antigravity/brain/e7e408c8-7cc4-4375-b7fe-541d46af62c1/.user_uploaded/media_1794112314667_e41e047e.sql";

// SQL Lexer
function parseSqlTuples(sqlContent) {
  const match = sqlContent.match(/VALUES\s*(.*);?$/is);
  if (!match) return [];
  const valuesStr = match[1].trim().replace(/;$/, "");

  const tuples = [];
  let inTuple = false;
  let inString = false;
  let currentTuple = [];
  let currentVal = "";

  for (let i = 0; i < valuesStr.length; i++) {
    const ch = valuesStr[i];
    const nextCh = valuesStr[i + 1];

    if (!inTuple) {
      if (ch === "(") {
        inTuple = true;
        currentTuple = [];
        currentVal = "";
      }
      continue;
    }

    if (inString) {
      if (ch === "'" && nextCh === "'") {
        currentVal += "'";
        i++; // skip escaped quote
      } else if (ch === "'") {
        inString = false;
      } else {
        currentVal += ch;
      }
      continue;
    }

    if (ch === "'") {
      inString = true;
      continue;
    }

    if (ch === ",") {
      currentTuple.push(cleanVal(currentVal));
      currentVal = "";
      continue;
    }

    if (ch === ")") {
      currentTuple.push(cleanVal(currentVal));
      tuples.push(currentTuple);
      inTuple = false;
      currentVal = "";
      continue;
    }

    currentVal += ch;
  }

  return tuples;
}

function cleanVal(v) {
  const t = v.trim();
  if (t === "null" || t === "NULL") return null;
  return t;
}

async function runImport() {
  console.log("=================================================");
  console.log("📥 GOROBO BACKEND DATA IMPORT");
  console.log("🌐 Target Database:", supabaseUrl);
  console.log("=================================================\n");

  // 1. Parse Orders
  console.log("🔹 1. Parsing Orders from:", ordersFile);
  const ordersRaw = fs.readFileSync(ordersFile, "utf8");
  const orderTuples = parseSqlTuples(ordersRaw);
  console.log(`   Found ${orderTuples.length} order rows.`);

  let skippedInvalidOrders = 0
  const goroboOrderRows = orderTuples.flatMap((t) => {
    let items
    try {
      items = JSON.parse(t[3])
    } catch {
      try {
        items = JSON.parse(t[3].replace(/\\"/g, '"').replace(/\\\\/g, '\\'))
      } catch (err) {
        skippedInvalidOrders += 1
        console.warn(`⚠️ Skipping order ${t[0]} with unparsable items JSON:`, err?.message || "invalid JSON")
        return []
      }
    }
    if (!Array.isArray(items)) {
      skippedInvalidOrders += 1
      console.warn(`⚠️ Skipping order ${t[0]} because parsed items is not an array`)
      return []
    }

    return [{
      id: t[0],
      user_name: t[1] || "",
      phone_number: t[2] || "",
      items: items,
      total: Number(t[4]) || 0,
      created_at: t[5],
      status: t[6] || "pending",
      subtotal: Number(t[7]) || 0,
      discount_pct: Number(t[8]) || 0,
      discount_amount: Number(t[9]) || 0,
      gst_pct: Number(t[10]) || 0,
      gst_amount: Number(t[11]) || 0,
      shipment_cost: Number(t[12]) || 0,
      notes: t[13] || "",
      delivery_mode: t[14] || "normal",
      maps_url: t[15] || "",
    }]
  })
  if (skippedInvalidOrders > 0) {
    console.warn(`⚠️ Skipped ${skippedInvalidOrders} order(s) with unparsable item payloads instead of overwriting items with [].`)
  }

  // 2. Insert into public.gorobo_orders
  console.log(`\n🔹 2. Upserting ${goroboOrderRows.length} rows into public.gorobo_orders...`);
  const { data: oInserted, error: oErr } = await client
    .from("gorobo_orders")
    .upsert(goroboOrderRows, { onConflict: "id" })
    .select("id");

  if (oErr) {
    console.error("❌ Error inserting into gorobo_orders:", oErr);
  } else {
    console.log(`✅ Successfully saved ${oInserted?.length} orders into public.gorobo_orders!`);
  }

  // 3. Mirror into public.orders table for unified Admin & Tracking
  console.log(`\n🔹 3. Mirroring orders into public.orders table...`);
  const mirroredOrders = goroboOrderRows.map((r) => {
    const trackingCode = `GRB-${r.id.substring(0, 5).toUpperCase()}`;
    return {
      id: r.id,
      customer_name: r.user_name,
      phone: r.phone_number,
      delivery_mode: r.delivery_mode,
      items: r.items,
      subtotal: r.total || r.subtotal || 0,
      maps_url: r.maps_url,
      status: r.status,
      tracking_number: trackingCode,
      carrier: r.delivery_mode === "buzz" ? "GoRoBo Express (Electric Scooter)" : "Standard Surface Dispatch",
      notes: r.notes,
      created_at: r.created_at,
    };
  });

  const { data: mInserted, error: mErr } = await client
    .from("orders")
    .upsert(mirroredOrders, { onConflict: "id" })
    .select("id");

  if (mErr) {
    console.warn("⚠️ Warning mirroring into orders table:", mErr.message);
  } else {
    console.log(`✅ Successfully mirrored ${mInserted?.length} orders into public.orders!`);
  }

  // 4. Parse Wallet Entries
  console.log(`\n🔹 4. Parsing Wallet Entries from:`, walletFile);
  const walletRaw = fs.readFileSync(walletFile, "utf8");
  const walletTuples = parseSqlTuples(walletRaw);
  console.log(`   Found ${walletTuples.length} wallet entry rows.`);

  const walletRows = walletTuples.map((t) => ({
    id: t[0],
    order_id: t[1],
    party: t[2],
    kind: t[3],
    amount: Number(t[4]) || 0,
    status: t[5] || "pending",
    settled_at: t[6] || null,
    created_at: t[7],
  }));

  // 5. Insert into public.gorobo_wallet_entries
  console.log(`\n🔹 5. Upserting ${walletRows.length} rows into public.gorobo_wallet_entries...`);
  const { data: wInserted, error: wErr } = await client
    .from("gorobo_wallet_entries")
    .upsert(walletRows, { onConflict: "id" })
    .select("id");

  if (wErr) {
    console.error("❌ Error inserting into gorobo_wallet_entries:", wErr);
  } else {
    console.log(`✅ Successfully saved ${wInserted?.length} entries into public.gorobo_wallet_entries!`);
  }

  // 6. Update local data/orders.json backup
  console.log(`\n🔹 6. Updating local data/orders.json backup...`);
  const localDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });

  const ordersJsonPath = path.join(localDir, "orders.json");
  let existingLocal = [];
  try {
    if (fs.existsSync(ordersJsonPath)) {
      existingLocal = JSON.parse(fs.readFileSync(ordersJsonPath, "utf8"));
    }
  } catch { }

  const mergedMap = new Map();
  // Existing local orders
  existingLocal.forEach((o) => mergedMap.set(o.id, o));
  // Mirrored orders
  mirroredOrders.forEach((o) => mergedMap.set(o.id, o));

  const allOrdersList = Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  fs.writeFileSync(ordersJsonPath, JSON.stringify(allOrdersList, null, 2), "utf8");
  console.log(`✅ Local data/orders.json updated (${allOrdersList.length} total orders preserved).`);

  // Save wallet entries JSON as well
  const walletJsonPath = path.join(localDir, "wallet_entries.json");
  fs.writeFileSync(walletJsonPath, JSON.stringify(walletRows, null, 2), "utf8");
  console.log(`✅ Local data/wallet_entries.json updated (${walletRows.length} entries preserved).`);

  console.log("\n=================================================");
  console.log("🎉 ALL BACKEND DATAS IMPORTED SUCCESSFULLY!");
  console.log("=================================================\n");
}

runImport().catch((e) => {
  console.error("FATAL ERROR during import:", e);
  process.exit(1);
});

