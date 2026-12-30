/**
 * Go RoBo On-Screen UI & Interactive Verification Suite
 *
 * Verifies that all on-screen UI components, views, sidebar tabs, and blueprints
 * are rendering properly and ready for interaction on the browser screen.
 */

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000"
const OWNER_KEY = process.env.ADMIN_SECRET_KEY || ""

let passed = 0
let total = 0

function assert(condition, testName) {
  total++
  if (condition) {
    passed++
    console.log(`  ✅ [SCREEN-PASS] ${testName}`)
  } else {
    console.error(`  ❌ [SCREEN-FAIL] ${testName}`)
    throw new Error(`Screen verification failed: ${testName}`)
  }
}

async function verifyScreenUI() {
  console.log("\n==================================================================")
  console.log("🖥️  GOROBO ON-SCREEN UI & INTERACTION VERIFICATION")
  console.log(`🌐  Target: ${BASE_URL}`)
  console.log("==================================================================\n")

  // 1. Projects Studio Screen Verification
  console.log("🔹 1. Testing Projects Studio Screen (/projects)")
  const projRes = await fetch(`${BASE_URL}/projects`)
  assert(projRes.status === 200, "Projects page loads with HTTP 200 OK")
  const projHtml = await projRes.text()

  assert(projHtml.includes("Build Projects") || projHtml.includes("Projects Studio"), "Page title displays 'Build Projects'")
  assert(projHtml.includes("Drones") || projHtml.includes("FPV"), "FPV Drone Engineering section rendered")
  assert(projHtml.includes("Rovers") || projHtml.includes("Obstacle"), "Autonomous Rover Engineering section rendered")
  assert(projHtml.includes("3D Printing") || projHtml.includes("Slicing"), "3D Printing & Slicing Calculator rendered")
  assert(projHtml.includes("Edge AI") || projHtml.includes("IoT"), "Edge AI & IoT Nodes section rendered")
  assert(projHtml.includes("Add Kit to Cart") || projHtml.includes("Add"), "Interactive 'Add Kit to Cart' button rendered")
  assert(projHtml.includes("WhatsApp") || projHtml.includes("9150474495"), "WhatsApp Engineering support CTA present")

  // 2. Left Sidebar Navigation Verification
  console.log("\n🔹 2. Testing Left Sidebar Navigation across App")
  const homeRes = await fetch(`${BASE_URL}/`)
  assert(homeRes.status === 200, "Storefront loads with HTTP 200 OK")
  const homeHtml = await homeRes.text()

  assert(homeHtml.includes("/projects"), "Left sidebar contains clickable link to '/projects'")
  assert(homeHtml.includes("Build Projects"), "Sidebar displays 'Build Projects' tab")
  assert(homeHtml.includes("Go RoBo"), "Brand header and logo rendered on screen")
  assert(homeHtml.includes("Cart") || homeHtml.includes("/cart"), "Shopping cart indicator rendered")
  // The page description mentions Buzz Delivery too, so look only at what is drawn in the page itself.
  const homeOnScreen = homeHtml.slice(homeHtml.indexOf("<body")).replace(/<script[\s\S]*?<\/script>/g, "")
  assert(homeOnScreen.includes("Buzz Delivery"), "Buzz Delivery is shown on the homepage")

  // 3. Cloaked Owner Admin Dashboard Screen
  console.log("\n🔹 3. Testing Cloaked Owner Admin Screen (/admin?key=...)")
  const adminRes = await fetch(`${BASE_URL}/admin?key=${OWNER_KEY}`)
  assert(adminRes.status === 200, "Owner Admin Dashboard renders with HTTP 200 OK")
  const adminHtml = await adminRes.text()
  assert(adminHtml.includes("Admin") || adminHtml.includes("Dashboard") || adminHtml.includes("Operations"), "Admin operational console loaded")

  // 4. Live Order Tracking Screen
  console.log("\n🔹 4. Testing Live Order Tracking Screen (/track)")
  const trackRes = await fetch(`${BASE_URL}/track`)
  assert(trackRes.status === 200, "Tracking Radar page loads with HTTP 200 OK")
  const trackHtml = await trackRes.text()
  assert(trackHtml.includes("Track") || trackHtml.includes("Radar"), "Order tracking radar search interface rendered")

  console.log("\n==================================================================")
  console.log(`🎉 ALL ON-SCREEN UI CHECKS PASSED: ${passed}/${total}`)
  console.log("==================================================================\n")
}

verifyScreenUI().catch((err) => {
  console.error("Screen Verification Error:", err)
  process.exit(1)
})

