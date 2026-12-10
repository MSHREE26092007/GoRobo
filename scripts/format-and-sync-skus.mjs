#!/usr/bin/env node
/**
 * Go RoBo — Standardize Product IDs (SKUs) & Synchronize with Supabase
 *
 * 1. Reads the full 6,643 product catalog.
 * 2. Sorts items deterministically by category and name.
 * 3. Assigns standardized Go RoBo SKUs: GRB-0001 through GRB-6643.
 * 4. Updates public/data/catalog/ (static JSON for website CDN).
 * 5. Replaces all products in Supabase public.products with matching GRB-XXXX IDs.
 */

import { createClient } from "@supabase/supabase-js"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.join(__dirname, "..")

// Load .env.local
function loadEnv() {
  const envFile = path.join(ROOT_DIR, ".env.local")
  if (fs.existsSync(envFile)) {
    const lines = fs.readFileSync(envFile, "utf-8").split("\n")
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) continue
      const eqIdx = trimmed.indexOf("=")
      if (eqIdx > 0) {
        const k = trimmed.slice(0, eqIdx).trim()
        const v = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "")
        if (!process.env[k]) process.env[k] = v
      }
    }
  }
}

loadEnv()

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
const SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  ""

if (!SUPABASE_URL || !SERVICE_KEY || SERVICE_KEY.includes("your-supabase")) {
  console.error("❌ Error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or anon key) must be set.")
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY)

async function main() {
  console.log("🚀 Starting SKU Standardization to GRB-0001 ... GRB-6643")

  const catalogDir = path.join(ROOT_DIR, "public", "data", "catalog")
  const manifestFile = path.join(catalogDir, "manifest.json")
  if (!fs.existsSync(manifestFile)) {
    console.error("❌ Manifest file not found in", catalogDir)
    process.exit(1)
  }

  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf-8"))
  const indexFile = path.join(catalogDir, manifest.files.index)
  const rawItems = JSON.parse(fs.readFileSync(indexFile, "utf-8"))

  console.log(`📦 Loaded ${rawItems.length} items from catalog snapshot.`)

  // Sort deterministically: Category A-Z, then Name A-Z
  rawItems.sort((a, b) => {
    const catComp = (a.category || "").localeCompare(b.category || "")
    if (catComp !== 0) return catComp
    return (a.name || "").localeCompare(b.name || "")
  })

  // Assign standardized GRB-XXXX IDs (e.g. GRB-0001 to GRB-6643)
  const standardizedCatalog = []
  const dbProducts = []

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i]
    const sku = `GRB-${String(i + 1).padStart(4, "0")}`

    const catalogItem = {
      id: sku,
      name: item.name,
      category: item.category || "General",
      description: item.description || "",
      price: Number(item.price) || 0,
      image: item.image || "/images/products/_placeholder.svg",
      inStock: item.inStock !== false,
    }
    standardizedCatalog.push(catalogItem)

    dbProducts.push({
      id: sku,
      name: item.name,
      category: item.category || "General",
      description: item.description || "",
      base_price: Number(item.base_price || item.price) || 0,
      price: Number(item.price) || 0,
      image: item.image || "/images/products/_placeholder.svg",
      in_stock: item.inStock !== false,
    })
  }

  // 1. Write updated static JSON to disk (for website frontend & CDN)
  fs.writeFileSync(indexFile, JSON.stringify(standardizedCatalog, null, 2), "utf-8")
  console.log(`💾 Saved updated static catalog file: ${manifest.files.index}`)

  // Also sync to target folders
  const syncPaths = [
    path.join("E:", "gorobo services", "public", "data", "catalog", manifest.files.index),
    path.join("D:", "GO-robo-services", "GoRobo", "public", "data", "catalog", manifest.files.index),
  ]

  for (const sp of syncPaths) {
    try {
      if (fs.existsSync(path.dirname(sp))) {
        fs.writeFileSync(sp, JSON.stringify(standardizedCatalog, null, 2), "utf-8")
        console.log(`💾 Synced static catalog to: ${sp}`)
      }
    } catch {}
  }

  // 2. Clear old products in Supabase
  console.log("🧹 Clearing old product IDs in Supabase...")
  const { error: delError } = await supabase.from("products").delete().neq("id", "none")
  if (delError) {
    console.error("❌ Failed to clear existing Supabase products:", delError.message)
    process.exit(1)
  }
  console.log("✅ Cleared old rows in Supabase.")

  // 3. Batch-upload standardized products to Supabase
  console.log(`🚀 Uploading ${dbProducts.length} standardized products to Supabase...`)
  const BATCH_SIZE = 250
  let uploaded = 0

  for (let i = 0; i < dbProducts.length; i += BATCH_SIZE) {
    const batch = dbProducts.slice(i, i + BATCH_SIZE)
    const { error: insError } = await supabase.from("products").insert(batch)
    if (insError) {
      console.error(`❌ Batch insert error at ${i}:`, insError.message)
      process.exit(1)
    }
    uploaded += batch.length
    process.stdout.write(`\r⏳ Uploaded ${uploaded} / ${dbProducts.length} products to Supabase...`)
  }

  console.log(`\n🎉 SUCCESS! All ${uploaded} components now have matching GRB-XXXX SKUs in Supabase and on the Website!`)
}

main().catch((err) => {
  console.error("Fatal error:", err)
  process.exit(1)
})
