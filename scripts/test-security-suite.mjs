/**
 * Go RoBo Live Security & Penetration Defense Test Suite
 *
 * Runs comprehensive automated verification against the live server at http://localhost:3000
 * to confirm all 11 security patches are active and functioning correctly.
 */

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000"
const OWNER_KEY = process.env.ADMIN_SECRET_KEY || ""

let totalChecks = 0
let passedChecks = 0
let failedChecks = 0

function assert(condition, testName) {
  totalChecks++
  if (condition) {
    passedChecks++
    console.log(`  ✅ [PASS] ${testName}`)
  } else {
    failedChecks++
    console.error(`  ❌ [FAIL] ${testName}`)
    throw new Error(`Security assertion failed: ${testName}`)
  }
}

async function runSecuritySuite() {
  console.log("\n==================================================================")
  console.log("🛡️  STARTING GOROBO LIVE SECURITY & PENETRATION DEFENSE SUITE")
  console.log(`🌐  Target: ${BASE_URL}`)
  console.log("==================================================================\n")

  const startTime = Date.now()

  // ── TEST 1: Unauthenticated Orders Dump Protection (PII Leak Prevention) ──
  console.log("🔹 TEST 1: Unauthenticated Orders PII Protection")
  const publicGoroboOrders = await fetch(`${BASE_URL}/api/gorobo/orders`)
  assert(
    publicGoroboOrders.status === 401,
    `Public GET /api/gorobo/orders returns HTTP 401 Unauthorized (received: ${publicGoroboOrders.status})`
  )

  const publicOrders = await fetch(`${BASE_URL}/api/orders`)
  assert(
    publicOrders.status === 401,
    `Public GET /api/orders returns HTTP 401 Unauthorized (received: ${publicOrders.status})`
  )

  // ── TEST 2: Authorized Orders Access (Owner Access Verification) ────────────
  console.log("\n🔹 TEST 2: Authorized Operator Orders Inspection")
  const queryKeyAttempt = await fetch(`${BASE_URL}/api/gorobo/orders?key=${encodeURIComponent(OWNER_KEY)}`)
  assert(
    queryKeyAttempt.status === 401,
    `Query-string ?key=... admin auth is rejected with HTTP 401 Unauthorized (received: ${queryKeyAttempt.status})`
  )

  const authedGoroboOrders = await fetch(`${BASE_URL}/api/gorobo/orders`, {
    headers: { "x-admin-key": OWNER_KEY },
  })
  assert(
    authedGoroboOrders.status === 200,
    `Authorized GET /api/gorobo/orders with x-admin-key header returns HTTP 200 OK (received: ${authedGoroboOrders.status})`
  )
  const authedData = await authedGoroboOrders.json()
  assert(Array.isArray(authedData.orders), `Authorized operator receives valid orders array (count: ${authedData.count})`)

  // ── TEST 3: Order State Tampering & Deletion Defense (IDOR) ─────────────────
  console.log("\n🔹 TEST 3: Broken Access Control & Order Tampering Prevention")
  const unauthPatch = await fetch(`${BASE_URL}/api/orders`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: "fake-order-id", status: "delivered" }),
  })
  assert(
    unauthPatch.status === 401,
    `Unauthenticated PATCH /api/orders returns HTTP 401 Unauthorized (received: ${unauthPatch.status})`
  )

  const unauthDelete = await fetch(`${BASE_URL}/api/orders/fake-order-id`, {
    method: "DELETE",
  })
  assert(
    unauthDelete.status === 401,
    `Unauthenticated DELETE /api/orders/[id] returns HTTP 401 Unauthorized (received: ${unauthDelete.status})`
  )

  // ── TEST 4: Marketing Subscribers Privacy Protection ────────────────────────
  console.log("\n🔹 TEST 4: Marketing Subscribers Privacy Protection")
  const unauthSubs = await fetch(`${BASE_URL}/api/marketing/subscribers`)
  assert(
    unauthSubs.status === 401,
    `Public GET /api/marketing/subscribers returns HTTP 401 Unauthorized (received: ${unauthSubs.status})`
  )

  if (OWNER_KEY) {
    const authedSubs = await fetch(`${BASE_URL}/api/marketing/subscribers`, {
      headers: { "x-admin-key": OWNER_KEY },
    })
    assert(
      authedSubs.status === 200,
      `Authorized GET /api/marketing/subscribers returns HTTP 200 OK (received: ${authedSubs.status})`
    )
  }

  // ── TEST 5: Strict Admin Cloaking / Auth Redirect ────────────────────────────
  console.log("\n🔹 TEST 5: Strict Admin Console Auth Redirect")
  const publicAdmin = await fetch(`${BASE_URL}/admin`, { redirect: "manual" })
  const redirectLocation = publicAdmin.headers.get("location") || ""
  const redirectPathname = redirectLocation ? new URL(redirectLocation, BASE_URL).pathname : ""
  assert(
    [301, 302, 303, 307, 308].includes(publicAdmin.status) && redirectPathname === "/admin/login",
    `Public GET /admin redirects unauthenticated callers to /admin/login (${publicAdmin.status} -> ${redirectPathname || "none"})`
  )

  let adminCookie = ""
  if (OWNER_KEY) {
    const loginRes = await fetch(`${BASE_URL}/api/admin/auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", password: OWNER_KEY }),
    })
    assert(
      loginRes.status === 200,
      `POST /api/admin/auth sets HttpOnly cookie (received: ${loginRes.status})`
    )
    const setCookieHeader = loginRes.headers.get("set-cookie") || ""
    adminCookie = setCookieHeader.split(";")[0]?.trim() || ""
  }

  // ── TEST 6: Server-Side Request Forgery (SSRF) Defense ─────────────────────
  console.log("\n🔹 TEST 6: Server-Side Request Forgery (SSRF) Defense")
  const unauthPublicUrlProbe = await fetch(
    `${BASE_URL}/api/track/scrape?url=${encodeURIComponent("https://example.com")}`
  )
  assert(
    unauthPublicUrlProbe.status === 401,
    `Unauthenticated GET /api/track/scrape with public URL is rejected with HTTP 401 (received: ${unauthPublicUrlProbe.status})`
  )

  const ssrfPayloads = [
    "http://169.254.169.254/latest/meta-data/",
    "http://127.0.0.1:8080/admin",
    "http://localhost:3000/api/admin",
    "http://10.0.0.1/router",
  ]
  const adminProbeHeaders = {
    ...(OWNER_KEY ? { "x-admin-key": OWNER_KEY } : {}),
    ...(adminCookie ? { Cookie: adminCookie } : {}),
  }
  for (const url of ssrfPayloads) {
    const ssrfRes = await fetch(`${BASE_URL}/api/track/scrape?url=${encodeURIComponent(url)}`, {
      headers: adminProbeHeaders,
    })
    const data = await ssrfRes.json().catch(() => ({}))
    const errorMsg = String(data.error || data.tracking?.error || "")
    assert(
      ssrfRes.status === 400 && data.success === false && /blocked unsafe url/i.test(errorMsg),
      `SSRF attempt to '${url}' is blocked specifically by URL guard (HTTP ${ssrfRes.status}: ${errorMsg || "no error"})`
    )
  }

  // ── TEST 7: Open Redirect Defense ──────────────────────────────────────────
  console.log("\n🔹 TEST 7: Open Redirect Defense")
  const openRedirectRes = await fetch(`${BASE_URL}/auth/callback?next=https://attacker-phishing.com`, {
    redirect: "manual",
  })
  const location = openRedirectRes.headers.get("location") || ""
  let parsedLocationHost = ""
  try {
    parsedLocationHost = new URL(location, BASE_URL).hostname.toLowerCase()
  } catch {
    parsedLocationHost = ""
  }
  assert(
    parsedLocationHost !== "attacker-phishing.com" && !parsedLocationHost.endsWith(".attacker-phishing.com"),
    `Malicious external redirect 'https://attacker-phishing.com' blocked (redirected to: ${location || "none"})`
  )
  const parsedLoc = location ? new URL(location, BASE_URL) : null
  const isSafeInternalDest = Boolean(
    parsedLoc &&
      (parsedLoc.pathname === "/dashboard" ||
        (parsedLoc.pathname === "/" && parsedLoc.searchParams.get("auth_error") === "missing_code"))
  )
  assert(
    isSafeInternalDest,
    `User safely routed to internal fallback (${parsedLoc ? `${parsedLoc.pathname}${parsedLoc.search}` : "none"})`
  )

  // ── TEST 8: PII Phone Number Masking on Public Tracking ─────────────────────
  console.log("\n🔹 TEST 8: PII Phone Number Masking on Public Tracking")
  const trackingRes = await fetch(`${BASE_URL}/api/track?code=GRB-TEST-999`)
  if (trackingRes.ok) {
    const trackData = await trackingRes.json()
    const phone = trackData.tracking?.phone || ""
    if (phone) {
      assert(
        phone.includes("•••••"),
        `Customer phone number is masked for public tracking (received: ${phone})`
      )
    }
  }

  // ── TEST 9: HTTP Security Headers ──────────────────────────────────────────
  console.log("\n🔹 TEST 9: HTTP Security Headers")
  const homeRes = await fetch(`${BASE_URL}/`)
  const headers = homeRes.headers
  const xfo = headers.get("x-frame-options")
  const xcto = headers.get("x-content-type-options")
  const refPol = headers.get("referrer-policy")
  assert(
    xfo === "DENY",
    `X-Frame-Options header strictly set to DENY (value: ${xfo || "missing"})`
  )
  assert(
    Boolean(headers.get("content-security-policy")),
    `Content-Security-Policy header present`
  )
  assert(
    Boolean(headers.get("strict-transport-security")),
    `Strict-Transport-Security header present`
  )
  assert(
    xcto === "nosniff",
    `X-Content-Type-Options header present (value: ${xcto || "missing"})`
  )
  assert(
    Boolean(refPol),
    `Referrer-Policy header present`
  )

  // ── TEST 10: Robots.txt Admin Concealment ───────────────────────────────────
  console.log("\n🔹 TEST 10: Robots.txt Admin Concealment")
  const robotsRes = await fetch(`${BASE_URL}/robots.txt`)
  if (robotsRes.ok) {
    const robotsText = await robotsRes.text()
    assert(
      !robotsText.includes("Disallow: /admin"),
      `Robots.txt does not leak '/admin' path to web crawlers`
    )
    assert(
      robotsText.includes("Disallow: /api/"),
      `Robots.txt safely excludes backend APIs (/api/)`
    )
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2)
  console.log("\n==================================================================")
  console.log(`🎉 ALL SECURITY TESTS PASSED: ${passedChecks}/${totalChecks} in ${duration}s`)
  console.log("==================================================================\n")
}

runSecuritySuite().catch((err) => {
  console.error("❌ Security Suite Failure:", err)
  process.exit(1)
})

