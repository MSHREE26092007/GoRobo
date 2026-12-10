#!/usr/bin/env node
/**
 * Robu.in Scraper and Catalog Builder for Go RoBo
 *
 * Scrapes components and prices from https://robu.in/ via GraphQL,
 * applies the custom tiered pricing formula:
 *   - price < 5:     + ₹1
 *   - price <= 10:    + ₹5
 *   - price <= 50:    + ₹10
 *   - price <= 100:   + ₹25
 *   - price <= 200:   + ₹50
 *   - price <= 500:   + ₹100
 *   - price <= 750:   + ₹150
 *   - price <= 1000:  + ₹200
 *   - price > 1000:   + ₹300
 *
 * Outputs:
 *   - public/data/catalog/index.<hash>.json
 *   - public/data/catalog/manifest.json
 *   - lib/robu-products.ts
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, "..");
const OUT_DIR = path.join(ROOT_DIR, "public", "data", "catalog");
const ROBU_PRODUCTS_FILE = path.join(ROOT_DIR, "lib", "robu-products.ts");

const GRAPHQL_URL = "https://robu.in/api/proxy/graphql";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export function applyTieredMarkup(basePrice) {
  const p = Number(basePrice) || 0;
  if (p <= 0) return 0;
  let markup = 0;
  if (p < 5) {
    markup = 1;
  } else if (p <= 10) {
    markup = 5;
  } else if (p <= 50) {
    markup = 10;
  } else if (p <= 100) {
    markup = 25;
  } else if (p <= 200) {
    markup = 50;
  } else if (p <= 500) {
    markup = 100;
  } else if (p <= 750) {
    markup = 150;
  } else if (p <= 1000) {
    markup = 200;
  } else {
    markup = 300;
  }
  return Math.round((p + markup) * 100) / 100;
}

const CATEGORIES_TO_SCRAPE = [
  { name: "Development Boards", slug: "microcontroller-development-board", maxPages: 4 },
  { name: "Drone Parts", slug: "drone-parts", maxPages: 4 },
  { name: "Electronic Components", slug: "electronic-components", maxPages: 4 },
  { name: "Motors & Actuators", slug: "dc-motors", maxPages: 4 },
  { name: "Electronic Modules & Displays", slug: "electronic-modules", maxPages: 2 },
  { name: "IoT & Wireless", slug: "iot-and-wireless", maxPages: 4 },
  { name: "Tools & Mechanical Parts", slug: "mechanical-parts-and-tools", maxPages: 3 },
  { name: "Robotics & DIY Kits", slug: "learning-and-robotic-kits", maxPages: 3 },
  { name: "Batteries & Power", slug: "batteries", maxPages: 2 },
  { name: "3D Printers & Parts", slug: "3d-printer-parts", maxPages: 2 },
];

const CATEGORY_PRODUCTS_QUERY = `
  query CategoryProducts($slug: String!, $limit: Int, $page: Int) {
    visibleMenuCategories(
      parent: true
      limit: $limit
      slug: $slug
      page: $page
      sort: "latest"
      search: ""
    ) {
      status
      data {
        products {
          id
          sku
          name
          slug
          price
          sale_price
          images
          in_stock
          categories
        }
        pagination {
          total
          current_page
          last_page
        }
      }
    }
  }
`;

async function fetchGraphQL(query, variables = {}, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Robu GraphQL error: HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function scrapeRobuCategories() {
  console.log("[robu-scraper] Starting live component scraping from https://robu.in/ ...");
  const scrapedProducts = new Map();

  for (const cat of CATEGORIES_TO_SCRAPE) {
    console.log(`[robu-scraper] Scraping category: ${cat.name} (${cat.slug}) ...`);
    for (let page = 1; page <= cat.maxPages; page++) {
      try {
        const json = await fetchGraphQL(
          CATEGORY_PRODUCTS_QUERY,
          {
            slug: cat.slug,
            limit: 30,
            page,
          },
          8000
        );

        const catData = json.data?.visibleMenuCategories?.data?.[0];
        const products = catData?.products || [];

        if (products.length === 0) break;

        for (const p of products) {
          const rawPrice = Number(p.sale_price ?? p.price) || 0;
          if (rawPrice <= 0) continue;

          const updatedPrice = applyTieredMarkup(rawPrice);
          const image =
            Array.isArray(p.images) && p.images[0]
              ? p.images[0]
              : "/images/products/_placeholder.svg";

          const item = {
            id: `robu-${p.id}`,
            name: String(p.name).trim(),
            category: cat.name,
            price: updatedPrice,
            basePrice: rawPrice,
            image,
            inStock: p.in_stock !== false,
            description: `${p.name} (SKU: ${p.sku || p.id}) | Category: ${cat.name}`,
          };

          scrapedProducts.set(item.id, item);
        }

        console.log(
          `  -> Page ${page}: fetched ${products.length} products (total scraped: ${scrapedProducts.size})`
        );

        if (catData?.pagination && page >= catData.pagination.last_page) {
          break;
        }

        await sleep(300);
      } catch (err) {
        console.warn(`  [!] Skipped page ${page} of ${cat.slug}: ${err.message}`);
        break; // Move to next category on timeout
      }
    }
  }

  console.log(`[robu-scraper] Live scraping finished. Total unique items: ${scrapedProducts.size}`);
  return Array.from(scrapedProducts.values());
}

async function main() {
  // 1. Scrape live products from Robu.in
  const liveScraped = await scrapeRobuCategories();

  // 2. Read existing catalog snapshot if present, and update existing items with tiered price markup
  let existingItems = [];
  try {
    const manifestPath = path.join(OUT_DIR, "manifest.json");
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      if (manifest?.files?.index) {
        const indexPath = path.join(OUT_DIR, path.basename(manifest.files.index));
        if (fs.existsSync(indexPath)) {
          existingItems = JSON.parse(fs.readFileSync(indexPath, "utf8"));
          console.log(`[robu-scraper] Loaded ${existingItems.length} existing catalog items.`);
        }
      }
    }
  } catch (err) {
    console.warn(`[robu-scraper] Could not load existing snapshot: ${err.message}`);
  }

  // Merge live scraped into existing items, applying tiered markup to all
  const mergedMap = new Map();

  for (const it of existingItems) {
    const rawPrice = it.basePrice ?? it.price;
    const newPrice = applyTieredMarkup(rawPrice);
    mergedMap.set(String(it.id), {
      ...it,
      price: newPrice,
      basePrice: rawPrice,
    });
  }

  for (const it of liveScraped) {
    mergedMap.set(String(it.id), it);
  }

  const allItems = Array.from(mergedMap.values());
  console.log(`[robu-scraper] Merged catalog contains ${allItems.length} components.`);

  // Verify sample markups
  const sampleUnder5 = allItems.filter((p) => (p.basePrice ?? p.price) < 5).slice(0, 2);
  const sample10to50 = allItems
    .filter((p) => (p.basePrice ?? p.price) >= 10 && (p.basePrice ?? p.price) <= 50)
    .slice(0, 2);
  const sampleAbove1000 = allItems
    .filter((p) => (p.basePrice ?? p.price) > 1000)
    .slice(0, 2);

  console.log("[robu-scraper] Tiered pricing verification:");
  if (sampleUnder5.length > 0) {
    console.log(
      `  - < 5 tier: '${sampleUnder5[0].name.slice(0, 30)}...' base: ₹${sampleUnder5[0].basePrice} -> final: ₹${sampleUnder5[0].price} (+₹1)`
    );
  }
  if (sample10to50.length > 0) {
    console.log(
      `  - 10-50 tier: '${sample10to50[0].name.slice(0, 30)}...' base: ₹${sample10to50[0].basePrice} -> final: ₹${sample10to50[0].price} (+₹10)`
    );
  }
  if (sampleAbove1000.length > 0) {
    console.log(
      `  - > 1000 tier: '${sampleAbove1000[0].name.slice(0, 30)}...' base: ₹${sampleAbove1000[0].basePrice} -> final: ₹${sampleAbove1000[0].price} (+₹300)`
    );
  }

  // 3. Write new hashed catalog snapshot
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Clean old snapshots
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (/^index\.[0-9a-f]{10}\.json$/.test(f)) {
      fs.rmSync(path.join(OUT_DIR, f));
    }
  }

  const indexBody = Buffer.from(JSON.stringify(allItems), "utf8");
  const hash = crypto.createHash("sha256").update(indexBody).digest("hex").slice(0, 10);
  const indexFile = `index.${hash}.json`;
  fs.writeFileSync(path.join(OUT_DIR, indexFile), indexBody);

  const manifest = {
    rev: hash,
    generatedAt: new Date().toISOString(),
    apiLastUpdate: new Date().toISOString(),
    count: allItems.length,
    source: "robu.in-scraper-tiered",
    pricingRule: {
      under5: "+1",
      upTo10: "+5",
      under50: "+10",
      under100: "+25",
      under200: "+50",
      under500: "+100",
      under750: "+150",
      under1000: "+200",
      above1000: "+300",
    },
    files: { index: `./${indexFile}` },
  };

  fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2));

  // 4. Update lib/robu-products.ts with a featured selection
  const featuredSelection = allItems
    .filter((p) => p.inStock && p.image && !p.image.includes("_placeholder"))
    .slice(0, 120);

  const tsContent = `import type { Product } from "@/lib/products"

/**
 * Top Robu.in Components with Tiered Pricing applied:
 * Generated on ${new Date().toISOString()}
 * Total Catalog Size: ${allItems.length} components
 */
export const robuProducts: Product[] = ${JSON.stringify(
    featuredSelection.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      description: p.description,
      price: p.price,
      image: p.image,
      inStock: p.inStock,
    })),
    null,
    2
  )}
`;

  fs.writeFileSync(ROBU_PRODUCTS_FILE, tsContent, "utf8");

  console.log(`[robu-scraper] SUCCESS:`);
  console.log(`  - Updated snapshot: public/data/catalog/${indexFile} (${allItems.length} components)`);
  console.log(`  - Updated manifest: public/data/catalog/manifest.json (rev: ${hash})`);
  console.log(`  - Updated TypeScript export: lib/robu-products.ts (${featuredSelection.length} featured items)`);
}

main().catch((err) => {
  console.error("[robu-scraper] Fatal error:", err);
  process.exit(1);
});
