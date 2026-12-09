import fs from "fs"

const content = fs.readFileSync("app/admin/AdminClientDashboard.tsx", "utf8")
const lines = content.split("\n")

console.log("Total lines in AdminClientDashboard.tsx:", lines.length)

lines.forEach((l, i) => {
  if (
    l.includes("useState") ||
    l.includes("activeTab") ||
    l.includes("tab =") ||
    l.includes("currentTab") ||
    l.includes("InvoiceTemplate") ||
    l.includes("invoiceOrder") ||
    l.includes("selectedOrder")
  ) {
    console.log(`L${i + 1}: ${l.trim()}`)
  }
})

