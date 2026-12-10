import fetch from "node-fetch";

const BASE_URL = "http://localhost:3000";

const PAGES = [
  { path: "/", name: "Storefront Home" },
  { path: "/projects", name: "Projects Studio" },
  { path: "/cart", name: "Shopping Cart & Checkout" },
  { path: "/track", name: "Order Tracking Radar" },
  { path: "/about", name: "About Us" },
  { path: "/changelog", name: "Engineering Changelog" },
  { path: "/hall-of-fame", name: "Hall of Fame" },
  { path: "/estimate", name: "Cost Estimator" },
  { path: "/dashboard", name: "Customer Dashboard" },
  { path: "/dashboard/orders", name: "Customer Orders & Invoices" },
  { path: "/dashboard/billing", name: "Customer Billing" },
  { path: "/admin/login", name: "Admin Operator Login" },
];

async function runPageAudit() {
  console.log("\n==================================================");
  console.log("🌐 1. AUDITING ALL SITE PAGES (HTTP & HTML RENDER)");
  console.log("==================================================");

  let passed = 0;
  let failed = 0;

  for (const page of PAGES) {
    try {
      const res = await fetch(`${BASE_URL}${page.path}`);
      const text = await res.text();

      // Check for runtime error indicators
      const hasRuntimeError =
        text.includes("Application error: a client-side exception has occurred") ||
        text.includes("Unhandled Runtime Error") ||
        text.includes("Internal Server Error") ||
        res.status >= 500;

      if ((res.status === 200 || res.status === 307) && !hasRuntimeError) {
        console.log(`✅ [PAGE-OK] ${page.name} (${page.path}) -> HTTP ${res.status}`);
        passed++;
      } else {
        console.error(`❌ [PAGE-FAIL] ${page.name} (${page.path}) -> HTTP ${res.status}`);
        if (hasRuntimeError) {
          console.error(`   Error details detected in HTML response`);
        }
        failed++;
      }
    } catch (err) {
      console.error(`❌ [PAGE-ERR] ${page.name} (${page.path}) -> ${err.message}`);
      failed++;
    }
  }

  return { passed, failed };
}

async function runApiAudit() {
  console.log("\n==================================================");
  console.log("⚡ 2. AUDITING ALL BACKEND API ENDPOINTS");
  console.log("==================================================");

  const tests = [
    {
      name: "GET /api/gorobo/items (Catalog Cache)",
      run: async () => {
        const res = await fetch(`${BASE_URL}/api/gorobo/items`);
        const data = await res.json();
        return res.status === 200 && Array.isArray(data.items);
      },
    },
    {
      name: "POST /api/chat (Assistant AI Bot with single message)",
      run: async () => {
        const res = await fetch(`${BASE_URL}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: "Hello GoRoBo, what microcontrollers do you have?" }),
        });
        const data = await res.json();
        return res.status === 200 && (data.reply || data.response || data.content || data.text);
      },
    },
    {
      name: "POST /api/search/semantic (Semantic Vector Search POST)",
      run: async () => {
        const res = await fetch(`${BASE_URL}/api/search/semantic`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: "esp32 wifi microcontroller" }),
        });
        const data = await res.json();
        return res.status === 200 && (Array.isArray(data.results) || Array.isArray(data.items));
      },
    },
    {
      name: "GET /api/search/semantic (Semantic Vector Search GET)",
      run: async () => {
        const res = await fetch(`${BASE_URL}/api/search/semantic?q=esp32`);
        const data = await res.json();
        return res.status === 200 && (Array.isArray(data.results) || Array.isArray(data.items));
      },
    },
    {
      name: "GET /api/track?q=GRB-TEST-999 (Order Tracking Lookup)",
      run: async () => {
        const res = await fetch(`${BASE_URL}/api/track?q=GRB-TEST-999`);
        return res.status === 200 || res.status === 404;
      },
    },
    {
      name: "POST /api/gorobo/orders (Full Buy / Checkout Flow)",
      run: async () => {
        const testPayload = {
          name: "Audit Test Buyer",
          phone: "9876543210",
          items: [
            {
              itemId: "101",
              name: "ESP32 NodeMCU Dev Board",
              price: 349,
              quantity: 2,
            },
          ],
          deliveryMode: "normal",
          doorstepAddress: "Anna Nagar, Chennai - 600040",
        };
        const res = await fetch(`${BASE_URL}/api/gorobo/orders`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(testPayload),
        });
        const data = await res.json();
        return (res.status === 200 || res.status === 201) && data.order && data.order.id;
      },
    },
    {
      name: "POST /api/quote (Quotation with structured items list)",
      run: async () => {
        const res = await fetch(`${BASE_URL}/api/quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Audit Buyer",
            email: "audit@gorobo.test",
            phone: "9876543210",
            notes: "Test quote request",
            items: [{ id: "101", name: "ESP32", price: 349, qty: 1 }],
          }),
        });
        const data = await res.json();
        return (res.status === 200 || res.status === 201) && data.success === true;
      },
    },
    {
      name: "POST /api/ai/project-estimate (AI BOM Calculator)",
      run: async () => {
        const res = await fetch(`${BASE_URL}/api/ai/project-estimate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Smart Garden Waterer",
            description: "Soil moisture sensing with ESP32 and mini 5V submersible pump",
          }),
        });
        return res.status === 200;
      },
    },
    {
      name: "POST /api/ai/hardware-detect (AI Hardware Identifier)",
      run: async () => {
        const res = await fetch(`${BASE_URL}/api/ai/hardware-detect`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: "Small blue board with 30 pins, micro USB, ESP-WROOM-32 chip",
          }),
        });
        return res.status === 200;
      },
    },
    {
      name: "POST /api/pdf (Invoice & Quotation PDF Service)",
      run: async () => {
        const res = await fetch(`${BASE_URL}/api/pdf`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: "GRB-TEST-PDF",
            customerName: "Test Maker",
            items: [{ name: "ESP32 Dev Board", qty: 1, price: 349 }],
            total: 349,
          }),
        });
        // Returns 200 or 501/400 without crashing
        return res.status < 500;
      },
    },
  ];

  let passed = 0;
  let failed = 0;

  for (const t of tests) {
    try {
      const ok = await t.run();
      if (ok) {
        console.log(`✅ [API-OK] ${t.name}`);
        passed++;
      } else {
        console.error(`❌ [API-FAIL] ${t.name}`);
        failed++;
      }
    } catch (err) {
      console.error(`❌ [API-ERR] ${t.name} -> ${err.message}`);
      failed++;
    }
  }

  return { passed, failed };
}

async function main() {
  const pageResults = await runPageAudit();
  const apiResults = await runApiAudit();

  console.log("\n==================================================");
  console.log("📊 AUDIT RESULTS SUMMARY");
  console.log(`Pages: ${pageResults.passed} passed, ${pageResults.failed} failed`);
  console.log(`APIs:  ${apiResults.passed} passed, ${apiResults.failed} failed`);
  console.log("==================================================");

  if (pageResults.failed > 0 || apiResults.failed > 0) {
    process.exit(1);
  }
}

main();
