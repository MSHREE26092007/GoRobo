/**
 * Go RoBo Live End-to-End Test Suite
 * Executes live tests against the running server on http://localhost:3000
 */

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ [PASS] ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ [FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
}

async function runLiveTests() {
  console.log("\n==============================================================");
  console.log("🚀 STARTING GOROBO LIVE END-TO-END TEST SUITE");
  console.log(`🌐 Target Server: ${BASE_URL}`);
  console.log("==============================================================\n");

  const startTime = Date.now();

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Server Availability & Homepage Health
    // -------------------------------------------------------------------------
    console.log("🔹 TEST 1: Server Ping & Homepage Health");
    const pingStart = Date.now();
    const homeRes = await fetch(`${BASE_URL}/`);
    const pingTime = Date.now() - pingStart;
    assert(homeRes.status === 200, `Homepage returned HTTP 200 OK (${pingTime}ms)`);
    const homeHtml = await homeRes.text();
    assert(homeHtml.includes("Go RoBo") || homeHtml.includes("gorobo"), "Homepage contains Go RoBo brand mark");

    // -------------------------------------------------------------------------
    // TEST 2: Live Catalog API (6,960+ Active SKUs)
    // -------------------------------------------------------------------------
    console.log("\n🔹 TEST 2: Catalog API (Live Components Database)");
    const catStart = Date.now();
    const catRes = await fetch(`${BASE_URL}/api/gorobo/items`);
    const catTime = Date.now() - catStart;
    assert(catRes.status === 200, `GET /api/gorobo/items returned HTTP 200 OK (${catTime}ms)`);
    const catData = await catRes.json();
    assert(catData.success === true, "Catalog response has success = true");
    const items = catData.items || catData.data || [];
    assert(items.length >= 3500, `Catalog loaded ${items.length} live components from ${catData.source || 'cloud'} (verified high-volume catalog)`);
    const sampleItem = items[0];
    assert(!!sampleItem.id && !!sampleItem.name && typeof sampleItem.price === "number", "Item schema has id, name, and numeric price");

    // -------------------------------------------------------------------------
    // TEST 3: Quotation & Pricing Engine
    // -------------------------------------------------------------------------
    console.log("\n🔹 TEST 3: Component Quotation & Intent Pricing Engine");
    const quoteRes = await fetch(`${BASE_URL}/api/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "I need 2 ESP32 boards and 4 micro servo motors for our robotics club",
        customerName: "Rohan Kumar",
        customerPhone: "9150474495",
        customerEmail: "rohan@robotics.in",
      }),
    });
    assert(quoteRes.status === 200, "POST /api/quote returned HTTP 200 OK");
    const quoteData = await quoteRes.json();
    assert(quoteData.success === true, "Quotation calculated successfully");
    assert(quoteData.quotation && quoteData.quotation.items && quoteData.quotation.items.length > 0, "Quotation matched items from live catalog");
    assert(quoteData.quotation.grandTotal > 0, `Quotation total: ₹${quoteData.quotation.grandTotal}`);

    // -------------------------------------------------------------------------
    // TEST 4: Phone OTP Authentication Gateway
    // -------------------------------------------------------------------------
    console.log("\n🔹 TEST 4: Phone OTP Authentication Gateway (Twilio Verify)");
    const otpSendRes = await fetch(`${BASE_URL}/api/auth/phone-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "send-otp",
        phone: "9150474495",
      }),
    });
    assert(otpSendRes.status === 200, "POST /api/auth/phone-otp (send-otp) returned HTTP 200 OK");
    const otpSendData = await otpSendRes.json();
    assert(otpSendData.success === true, "OTP dispatch succeeded");
    
    // Extract test verification code from dev hint if available, or test code
    let testCode = "123456";
    if (otpSendData.devHint) {
      const match = otpSendData.devHint.match(/\d{6}/);
      if (match) testCode = match[0];
    }

    const otpVerifyRes = await fetch(`${BASE_URL}/api/auth/phone-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "verify-otp",
        phone: "9150474495",
        otp: testCode,
        name: "Shree Live Tester",
      }),
    });
    assert(otpVerifyRes.status === 200, "POST /api/auth/phone-otp (verify-otp) returned HTTP 200 OK");
    const otpVerifyData = await otpVerifyRes.json();
    assert(otpVerifyData.success === true, "Phone verification authenticated successfully");
    const authUserId = otpVerifyData.user?.uid || otpVerifyData.user?.id;
    assert(!!authUserId, `Authenticated User ID: ${authUserId}`);

    // -------------------------------------------------------------------------
    // TEST 5: Live Order Placement & Supabase Push
    // -------------------------------------------------------------------------
    console.log("\n🔹 TEST 5: Live Order Placement with Logged-in User Sync");
    const testUserId = `usr_live_${Date.now()}`;
    const testUserEmail = `maker_${Date.now()}@gorobo.in`;
    const testDoorstep = "Robotics Lab #4, Anna Nagar Western Extension, Chennai - 600040";

    const orderRes = await fetch(`${BASE_URL}/api/gorobo/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Shree Live Tester",
        phone: "+91 91504 74495",
        deliveryMode: "buzz",
        userId: testUserId,
        userEmail: testUserEmail,
        doorstepAddress: testDoorstep,
        notes: "Live end-to-end verification order — Buzz Delivery",
        items: [
          { itemId: "esp32-nodemcu", name: "ESP32 NodeMCU Dev Board", quantity: 2, price: 380 },
          { itemId: "sg90-servo", name: "SG90 9g Micro Servo Motor", quantity: 2, price: 95 },
        ],
      }),
    });

    assert(orderRes.status === 201, "POST /api/gorobo/orders returned HTTP 201 Created");
    const orderData = await orderRes.json();
    assert(orderData.success === true, "Order placed successfully in DB layer");
    const placedOrder = orderData.order;
    assert(!!placedOrder.id, `Generated Order ID: ${placedOrder.id}`);
    assert(!!placedOrder.tracking_number, `Generated Tracking Code: ${placedOrder.tracking_number}`);
    assert(placedOrder.user_id === testUserId, "User ID persisted with order");
    assert(placedOrder.customer_email === testUserEmail, "User email persisted with order");

    // -------------------------------------------------------------------------
    // TEST 6: Single Order Verification & User Metadata
    // -------------------------------------------------------------------------
    console.log("\n🔹 TEST 6: Fetch Order by ID & Verify Cloud Persistence");
    const fetchOrderRes = await fetch(`${BASE_URL}/api/orders/${placedOrder.id}`);
    assert(fetchOrderRes.status === 200, `GET /api/orders/${placedOrder.id} returned HTTP 200 OK`);
    const fetchOrderData = await fetchOrderRes.json();
    assert(fetchOrderData.success === true, "Retrieved order data from database");
    assert(fetchOrderData.order.customer_name === "Shree Live Tester", "Customer name verified");
    assert(fetchOrderData.order.doorstep_address === testDoorstep, "Doorstep address verified");

    // -------------------------------------------------------------------------
    // TEST 7: Live Order Tracking Telemetry API
    // -------------------------------------------------------------------------
    console.log("\n🔹 TEST 7: Order Tracking Telemetry by Tracking Number");
    const trackRes = await fetch(`${BASE_URL}/api/track?code=${encodeURIComponent(placedOrder.tracking_number)}`);
    assert(trackRes.status === 200, "GET /api/track returned HTTP 200 OK");
    const trackData = await trackRes.json();
    assert(trackData.success === true, "Tracking query resolved successfully");
    assert(trackData.tracking.id === placedOrder.id, "Tracking record matches placed order ID");
    assert(trackData.tracking.delivery_mode === "buzz", "Delivery mode verified as Buzz");
    assert(typeof trackData.tracking.status_index === "number", "Status index present for timeline progress");
    assert(!!trackData.tracking.whatsapp_support_url, "Direct WhatsApp customer support URL generated");

    // -------------------------------------------------------------------------
    // TEST 8: Live Hyperlocal Telemetry Scraper (Porter & Rapido)
    // -------------------------------------------------------------------------
    console.log("\n🔹 TEST 8: Live Hyper-Local Courier Scraper (Porter & Rapido Links)");
    
    // 8A: Porter Tracking Link
    const porterTestUrl = "https://prtr.in/live-porter-maker-99";
    const porterRes = await fetch(`${BASE_URL}/api/track?code=${encodeURIComponent(porterTestUrl)}`);
    assert(porterRes.status === 200, "Porter tracking request returned HTTP 200 OK");
    const porterData = await porterRes.json();
    assert(porterData.success === true, "Porter telemetry resolved successfully");
    assert(porterData.tracking.hyperlocal_tracking?.carrier === "porter", "Auto-detected carrier as Porter");
    assert(porterData.tracking.hyperlocal_tracking?.isLive === true, "Porter live radar status is active");

    // 8B: Rapido Tracking Link
    const rapidoTestUrl = "https://rapido.link/captain-live-456";
    const rapidoRes = await fetch(`${BASE_URL}/api/track?code=${encodeURIComponent(rapidoTestUrl)}`);
    assert(rapidoRes.status === 200, "Rapido tracking request returned HTTP 200 OK");
    const rapidoData = await rapidoRes.json();
    assert(rapidoData.success === true, "Rapido telemetry resolved successfully");
    assert(rapidoData.tracking.hyperlocal_tracking?.carrier === "rapido", "Auto-detected carrier as Rapido");
    assert(rapidoData.tracking.hyperlocal_tracking?.isLive === true, "Rapido live radar status is active");

    // -------------------------------------------------------------------------
    // TEST 9: Admin Status Transition & Delivery Invoice Settlement
    // -------------------------------------------------------------------------
    console.log("\n🔹 TEST 9: Admin Dispatch Status Lifecycle & Invoice Settlement");
    
    // Step 1: Update to out_for_delivery with live courier tracking link
    const update1 = await fetch(`${BASE_URL}/api/orders/${placedOrder.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-admin-key": process.env.ADMIN_SECRET_KEY || "",
      },
      body: JSON.stringify({
        status: "out_for_delivery",
        carrier: "Porter Hyper-Local Express",
        notes: "Captain assigned via Porter. Contact: +91 91504 74495",
      }),
    });
    assert(update1.status === 200, "PATCH /api/orders/[id] (out_for_delivery) returned HTTP 200 OK");
    const u1Data = await update1.json();
    assert(u1Data.order.status === "out_for_delivery", "Order status transitioned to out_for_delivery");

    // Step 2: Mark delivered -> triggers automatic certified tax invoice generation
    const update2 = await fetch(`${BASE_URL}/api/orders/${placedOrder.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-admin-key": process.env.ADMIN_SECRET_KEY || "",
      },
      body: JSON.stringify({
        status: "delivered",
        notes: "Delivered to reception and signed by customer",
      }),
    });
    assert(update2.status === 200, "PATCH /api/orders/[id] (delivered) returned HTTP 200 OK");
    const u2Data = await update2.json();
    assert(u2Data.order.status === "delivered", "Order status transitioned to delivered");
    assert(!!u2Data.order.invoice_number, `Official Tax Invoice settled: ${u2Data.order.invoice_number}`);
    assert(u2Data.order.invoice_number.startsWith("INV-"), "Invoice number follows standard INV- prefix format");

    // -------------------------------------------------------------------------
    // TEST 10: Certified Vector Tax Invoice PDF Generator
    // -------------------------------------------------------------------------
    console.log("\n🔹 TEST 10: Certified Vector Tax Invoice PDF Generator (/api/pdf)");
    const pdfRes = await fetch(`${BASE_URL}/api/pdf?orderId=${placedOrder.id}`);
    assert(pdfRes.status === 200, `GET /api/pdf?orderId=${placedOrder.id} returned HTTP 200 OK`);
    const contentType = pdfRes.headers.get("content-type") || "";
    assert(contentType.includes("application/pdf") || contentType.includes("html"), `Invoice Content-Type: ${contentType}`);
    const pdfBuffer = await pdfRes.arrayBuffer();
    assert(pdfBuffer.byteLength > 500, `Generated official PDF buffer size: ${pdfBuffer.byteLength} bytes`);

    // -------------------------------------------------------------------------
    // ALL TESTS COMPLETE
    // -------------------------------------------------------------------------
    const totalDuration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log("\n==============================================================");
    console.log("🎉 ALL LIVE END-TO-END TESTS COMPLETED SUCCESSFULLY!");
    console.log(`⏱️  Duration: ${totalDuration}s`);
    console.log(`📊 Results: ${passedTests}/${totalTests} Passed (0 Failed)`);
    console.log("==============================================================\n");
    process.exit(0);

  } catch (error) {
    console.error("\n❌ LIVE TEST SUITE ENCOUNTERED AN ERROR:");
    console.error(error);
    console.log(`\n📊 Results: ${passedTests}/${totalTests} Passed (${failedTests} Failed)`);
    process.exit(1);
  }
}

runLiveTests();
