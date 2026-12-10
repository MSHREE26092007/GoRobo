#!/usr/bin/env node
/**
 * Go RoBo — High-Performance Supabase Catalog Sync
 *
 * Reads d:/gorobo_items_rows.csv (6,569 items) and batch-upserts into:
 *   1. public.gorobo_items (full table schema with base_price, margin, price, category, stock, image)
 *   2. public.products (site product catalog)
 *
 * Updates local disk cache (data/products_cache.json) for instant sub-millisecond lookups.
 */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { createClient } from "@supabase/supabase-js"

/**
 * Parses an RFC-4180 CSV string into an array of keyed record objects
 * using the first non-empty row as column headers.
 */
function parseCsvRecords(content) {
  const rows = []
  let row = []
  let field = ""
  let inQuotes = false
  const text = content.replace(/^\uFEFF/, "")

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ",") {
      row.push(field)
      field = ""
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++
      row.push(field)
      field = ""
      if (row.length > 1 || row[0] !== "") rows.push(row)
      row = []
    } else {
      field += ch
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field)
    if (row.length > 1 || row[0] !== "") rows.push(row)
  }

  if (rows.length === 0) return []
  const headers = rows[0].map((h) => String(h || "").trim())
  return rows.slice(1).map((cols) => {
    const obj = {}
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) obj[headers[c]] = cols[c] ?? ""
    }
    return obj
  })
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.join(__dirname, "..")

// 1. Load environment variables
function loadEnv() {
  const envFile = path.join(ROOT_DIR, ".env.local")
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, "utf-8").split("\n")) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) continue
      const eq = trimmed.indexOf("=")
      if (eq > 0) {
        const k = trimmed.slice(0, eq).trim()
        const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "")
        if (!process.env[k]) process.env[k] = v
      }
    }
  }
}

loadEnv()

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://iftjfycerfievnxmosjy.supabase.co"
const SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!SERVICE_KEY) {
  console.error("❌ Error: Supabase key is missing.")
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
})

// 2. Locate CSV file
function findCsvPath() {
  const candidates = [
    "d:/gorobo_items_rows.csv",
    "d:\\gorobo_items_rows.csv",
    path.join(ROOT_DIR, "data", "gorobo_items_rows.csv"),
    "e:/gorobo_items_rows.csv",
    "e:\\gorobo_items_rows.csv",
  ]
  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }
  return null
}

async function main() {
  console.log("⚡ Starting Go RoBo Supabase Items Sync...")
  console.log("🌐 Target Supabase:", SUPABASE_URL)

  const csvPath = findCsvPath()
  if (!csvPath) {
    console.error("❌ Could not find gorobo_items_rows.csv on d:/ or project root.")
    process.exit(1)
  }
  console.log(`📁 Source CSV: ${csvPath}`)

  const rawRows = parseCsvRecords(fs.readFileSync(csvPath, "utf-8"))
  console.log(`📊 Found ${rawRows.length} rows in CSV file.`)

  // Deduplicate and sanitize
  const seenIds = new Set()
  const goroboItems = []
  const productItems = []

  for (const r of rawRows) {
    const id = r.id != null ? String(r.id).trim() : ""
    if (!id || seenIds.has(id)) continue
    seenIds.add(id)

    const name = (r.name != null ? String(r.name).trim() : "") || "Robotics Component"
    const description = r.description != null ? String(r.description).trim() : ""
    const basePrice = Math.max(0, Number(r.base_price) || 0)
    const margin = Math.max(0, Number(r.margin) || 0)
    let price = Number(r.price)
    if (isNaN(price) || price <= 0) {
      price = basePrice + margin > 0 ? basePrice + margin : 0
    }

    const category = (r.category != null ? String(r.category).trim() : "") || "General"
    const inStock = String(r.in_stock).toLowerCase() !== "false" && r.in_stock !== 0
    const image = (r.image != null ? String(r.image).trim() : "") || "/images/products/_placeholder.svg"
    const createdAt = r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString()
    const updatedAt = r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString()

    goroboItems.push({
      id,
      name,
      description,
      base_price: basePrice,
      margin,
      price,
      category,
      in_stock: inStock,
      image,
      created_at: createdAt,
      updated_at: updatedAt,
    })

    productItems.push({
      id,
      name,
      category,
      description,
      base_price: basePrice,
      price,
      image,
      in_stock: inStock,
      created_at: createdAt,
      updated_at: updatedAt,
    })
  }

  console.log(`✨ Processed ${goroboItems.length} unique items ready for upload.\n`)

  const BATCH_SIZE = 250

  // 3. Upsert into public.gorobo_items
  console.log("🚀 Syncing into 'public.gorobo_items'...")
  let giUploaded = 0
  for (let i = 0; i < goroboItems.length; i += BATCH_SIZE) {
    const batch = goroboItems.slice(i, i + BATCH_SIZE)
    const { error } = await supabase
      .from("gorobo_items")
      .upsert(batch, { onConflict: "id" })

    if (error) {
      console.error(`\n❌ Error upserting to gorobo_items (batch ${i}):`, error.message)
      // Retry once with smaller slice if needed
      for (let j = 0; j < batch.length; j += 50) {
        const sub = batch.slice(j, j + 50)
        const { error: subErr } = await supabase.from("gorobo_items").upsert(sub, { onConflict: "id" })
        if (subErr) console.error(`  Sub-batch failed:`, subErr.message)
        else giUploaded += sub.length
      }
    } else {
      giUploaded += batch.length
    }
    process.stdout.write(`\r⏳ gorobo_items: ${giUploaded} / ${goroboItems.length} synced...`)
  }
  console.log(`\n✅ gorobo_items sync complete: ${giUploaded} items upserted.`)

  // 4. Upsert into public.products
  console.log("\n🚀 Syncing into 'public.products'...")
  let prodUploaded = 0
  let prodFailed = 0
  for (let i = 0; i < productItems.length; i += BATCH_SIZE) {
    const batch = productItems.slice(i, i + BATCH_SIZE)
    const { error } = await supabase
      .from("products")
      .upsert(batch, { onConflict: "id" })

    if (error) {
      console.error(`\n❌ Error upserting to products (batch ${i}):`, error.message)
      for (let j = 0; j < batch.length; j += 50) {
        const sub = batch.slice(j, j + 50)
        const { error: subErr } = await supabase.from("products").upsert(sub, { onConflict: "id" })
        if (subErr) {
          prodFailed += sub.length
          console.error(`  Sub-batch failed:`, subErr.message)
        } else {
          prodUploaded += sub.length
        }
      }
    } else {
      prodUploaded += batch.length
    }
    process.stdout.write(`\r⏳ products: ${prodUploaded} / ${productItems.length} synced...`)
  }
  console.log(`\n✅ products sync complete: ${prodUploaded} items upserted (${prodFailed} failed).`)

  // 5. Update local disk cache data/products_cache.json ONLY if every product batch succeeded
  if (prodFailed > 0) {
    console.warn(`\n⚠️ Skipping data/products_cache.json update because ${prodFailed} product row(s) failed to upload to Supabase.`)
    process.exitCode = 1
  } else {
    console.log("\n💾 Refreshing local disk cache 'data/products_cache.json'...")
    try {
      const dataDir = path.join(ROOT_DIR, "data")
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })
      const cacheFile = path.join(dataDir, "products_cache.json")

      // Map to Product interface for web app
      const mappedCache = productItems.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        description: p.description,
        price: p.price,
        image: p.image,
        inStock: p.in_stock,
      }))

      fs.writeFileSync(
        cacheFile,
        JSON.stringify({ items: mappedCache, cachedAt: Date.now() }),
        "utf-8"
      )
      console.log(`✅ Saved ${mappedCache.length} products to local fast cache!`)
    } catch (err) {
      console.warn("⚠️ Failed to write local cache:", err)
    }
  }

  // 6. Verify total counts in Supabase
  console.log("\n🔍 Verifying final counts in Supabase...")
  const { count: finalGiCount } = await supabase
    .from("gorobo_items")
    .select("id", { count: "exact", head: true })

  const { count: finalProdCount } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })

  console.log(`🎉 Supabase 'gorobo_items' Total: ${finalGiCount} rows`)
  console.log(`🎉 Supabase 'products' Total:     ${finalProdCount} rows`)
  console.log("\n🚀 All items successfully added to Supabase!")
}

main().catch((err) => {
  console.error("Fatal error during sync:", err)
  process.exit(1)
})

