#!/usr/bin/env node
/**
 * Go RoBo — Seed Products & Live Price List into Supabase
 *
 * Upserts products into public.products table in Supabase.
 *
 * Usage:
 *   node scripts/seed-products-supabase.mjs           # Seeds core products (390 items)
 *   node scripts/seed-products-supabase.mjs --full   # Seeds full scraped catalog (6,600+ items)
 */

import { createClient } from "@supabase/supabase-js"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.join(__dirname, "..")

// Load .env.local manually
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

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://iftjfycerfievnxmosjy.supabase.co"
const SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_lRQfe4P9nsqrB5yNmEdNeQ_Zmmt9FTm"

if (!SERVICE_KEY || SERVICE_KEY.includes("your-supabase")) {
  console.error("❌ Error: SUPABASE_SERVICE_ROLE_KEY or anon key is missing.")
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY)

async function checkTable() {
  const { error } = await supabase.from("products").select("id").limit(1)
  if (error) {
    if (error.code === "PGRST205" || error.message.includes("does not exist") || error.message.includes("schema cache")) {
      return false
    }
    console.error("❌ Error connecting to Supabase:", error.message)
    process.exit(1)
  }
  return true
}

function getCoreProducts() {
  // Read lib/products.ts directly or load extracted json
  const file = path.join(ROOT_DIR, "lib", "products.ts")
  const content = fs.readFileSync(file, "utf-8")

  // Tiered margin rule
  function applyMargin(p) {
    p = Number(p) || 0
    if (p <= 0) return 0
    let margin = 0
    if (p < 5) margin = 1
    else if (p <= 10) margin = 5
    else if (p <= 50) margin = 10
    else if (p <= 100) margin = 25
    else if (p <= 200) margin = 50
    else if (p <= 500) margin = 100
    else if (p <= 750) margin = 150
    else if (p <= 1000) margin = 200
    else margin = 300
    return Math.round((p + margin) * 100) / 100
  }

  // Regex extract objects from raw array
  const rawItems = []
  const itemRegex = /{\s*name:\s*"([^"]+)",\s*category:\s*"([^"]+)",\s*description:\s*"([^"]*)",\s*price:\s*([0-9.]+),\s*image:\s*"([^"]+)"\s*}/g
  let match
  let idx = 1
  while ((match = itemRegex.exec(content)) !== null) {
    const basePrice = Number(match[4])
    rawItems.push({
      id: String(idx++),
      name: match[1],
      category: match[2],
      description: match[3],
      base_price: basePrice,
      price: applyMargin(basePrice),
      image: match[5],
      in_stock: true,
    })
  }

  return rawItems
}

function getFullCatalogProducts() {
  const catalogDir = path.join(ROOT_DIR, "public", "data", "catalog")
  const manifestFile = path.join(catalogDir, "manifest.json")
  if (!fs.existsSync(manifestFile)) return []

  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf-8"))
  const indexFile = path.join(catalogDir, manifest.files.index)
  if (!fs.existsSync(indexFile)) return []

  const items = JSON.parse(fs.readFileSync(indexFile, "utf-8"))
  return items.map((it) => {
    const sellingPrice = Number(it.price) || 0
    const knownBasePrice =
      it.basePrice !== undefined && it.basePrice !== null && Number(it.basePrice) > 0
        ? Number(it.basePrice)
        : it.base_price !== undefined && it.base_price !== null && Number(it.base_price) > 0
          ? Number(it.base_price)
          : 0
    return {
      id: String(it.id),
      name: it.name,
      category: it.category || "General",
      description: it.description || "",
      base_price: knownBasePrice,
      price: sellingPrice,
      image: it.image || "/images/products/_placeholder.svg",
      in_stock: it.inStock !== false,
    }
  })
}

async function main() {
  console.log("🚀 Connecting to Supabase project:", SUPABASE_URL)

  const tableExists = await checkTable()
  if (!tableExists) {
    console.log("\n⚠️  The 'products' table does NOT exist in Supabase yet!")
    console.log("👉 Please run the SQL in your Supabase SQL Editor:")
    console.log("   https://supabase.com/dashboard/project/iftjfycerfievnxmosjy/sql\n")
    console.log("   The SQL schema is saved at: supabase/products_schema.sql\n")
    process.exit(1)
  }

  const isFull = process.argv.includes("--full")
  let items = []

  if (isFull) {
    console.log("📦 Loading full catalog snapshot...")
    items = getFullCatalogProducts()
  }

  if (items.length === 0) {
    console.log("📦 Loading core Go RoBo inventory products...")
    items = getCoreProducts()
  }

  console.log(`✨ Found ${items.length} products to seed into Supabase.`)

  const BATCH_SIZE = 200
  let uploaded = 0

  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE)
    const { error } = await supabase
      .from("products")
      .upsert(batch, { onConflict: "id" })

    if (error) {
      console.error(`❌ Error uploading batch ${i} - ${i + batch.length}:`, error.message)
      process.exit(1)
    }

    uploaded += batch.length
    process.stdout.write(`\r⏳ Seeded ${uploaded} / ${items.length} products...`)
  }

  console.log(`\n✅ Successfully synced ${uploaded} products to Supabase 'public.products'!`)
  console.log("💡 You can now edit prices and stock live in your Supabase Table Editor:")
  console.log("   https://supabase.com/dashboard/project/iftjfycerfievnxmosjy/editor\n")
}

main().catch((err) => {
  console.error("Fatal error:", err)
  process.exit(1)
})
