import fs from 'node:fs'
import path from 'node:path'

const SRC_DIR = 'd:/GO-robo-services/GoRobo'
const DST_DIR = 'd:/GO-robo-services/gorobo-admin'

function copyFile(relSrc, relDst = relSrc) {
  const srcPath = path.join(SRC_DIR, relSrc)
  const dstPath = path.join(DST_DIR, relDst)
  if (!fs.existsSync(srcPath)) {
    console.warn(`[WARN] Source file not found: ${srcPath}`)
    return false
  }
  fs.mkdirSync(path.dirname(dstPath), { recursive: true })
  fs.copyFileSync(srcPath, dstPath)
  console.log(`[COPIED] ${relSrc} -> ${relDst}`)
  return true
}

function writeDstFile(relDst, content) {
  const dstPath = path.join(DST_DIR, relDst)
  fs.mkdirSync(path.dirname(dstPath), { recursive: true })
  fs.writeFileSync(dstPath, content, 'utf8')
  console.log(`[WRITTEN] ${relDst}`)
}

console.log('=== Assembling gorobo-admin standalone codebase ===')

// 1. Core configs
copyFile('tsconfig.json')
copyFile('postcss.config.mjs')
copyFile('eslint.config.mjs')
copyFile('next.config.mjs')

// Package.json for standalone admin repo
const packageJson = {
  name: "gorobo-admin",
  version: "1.0.0",
  private: true,
  description: "Go RoBo Central Admin Portal - Real-time Orders, Components Price Editor, GST Invoicing & Hyperlocal Radar",
  scripts: {
    "dev": "next dev --webpack -p 3005",
    "build": "next build",
    "start": "next start -p 3005",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit"
  },
  dependencies: {
    "@supabase/ssr": "^0.12.7",
    "@supabase/supabase-js": "^2.117.2",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "dotenv": "^18.0.8",
    "lucide-react": "^1.16.0",
    "next": "16.3.0",
    "react": "^19",
    "react-dom": "^19",
    "sharp": "0.35.6",
    "tailwind-merge": "^3.3.1",
    "xlsx": "^0.18.5"
  },
  devDependencies: {
    "@tailwindcss/postcss": "^4.3.3",
    "@types/node": "^24",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "eslint": "^9.39.5",
    "eslint-config-next": "16.3.0",
    "postcss": "^8.5",
    "tailwindcss": "^4.3.3",
    "typescript": "5.7.3"
  }
}
writeDstFile('package.json', JSON.stringify(packageJson, null, 2))

// .gitignore
const gitignore = `# Dependencies
/node_modules
/.pnp
.pnp.js

# Testing
/coverage

# Next.js build output
/.next/
/out/

# Production
/build

# Misc
.DS_Store
*.pem

# Local env files
.env*.local
.env
.env.production

# TypeScript
*.tsbuildinfo
next-env.d.ts
`
writeDstFile('.gitignore', gitignore)

// .env.example
const envExample = `# ==========================================
# Go RoBo Admin Portal - Environment Variables
# ==========================================

# Supabase Database Connection (Shared with Go RoBo Store)
NEXT_PUBLIC_SUPABASE_URL=https://your-supabase-url.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Postgres Database Connection (Server-only — the same one as the Go RoBo Store; product photos need it)
DATABASE_URL=postgresql://user:password@your-neon-host/your-database

# Admin Secret Key (Server-only — set a strong passkey; NEVER use NEXT_PUBLIC_)
ADMIN_SECRET_KEY=replace-with-strong-admin-password

# Site URLs
NEXT_PUBLIC_SITE_URL=http://localhost:3005
NEXT_PUBLIC_GOROBO_STORE_URL=https://gorobo.in
`
writeDstFile('.env.example', envExample)

// Copy .env.local if present in GoRobo
if (fs.existsSync(path.join(SRC_DIR, '.env.local'))) {
  copyFile('.env.local')
}

// 2. Library files
copyFile('lib/supabase.ts')
copyFile('lib/supabase-server.ts')
copyFile('lib/orders-db.ts')
copyFile('lib/products-db.ts')
copyFile('lib/security.ts')
copyFile('lib/hyperlocal-tracking.ts')
copyFile('lib/scanner-audio.ts')
copyFile('lib/site.ts')
copyFile('lib/rate-limit.ts')
copyFile('lib/email.ts')
copyFile('lib/products.ts')
copyFile('lib/product-picture.ts')
copyFile('lib/product-photos.ts')
copyFile('lib/shrink-photo.ts')

// 3. Components
copyFile('components/HyperlocalRadarView.tsx')
copyFile('components/InvoiceTemplate.tsx')
copyFile('components/gorobo-logo.tsx')

// 4. Admin UI Pages
copyFile('app/admin/AdminClientDashboard.tsx')
copyFile('app/admin/AdminComponentsTab.tsx')
copyFile('app/admin/ProductPhotoField.tsx')
copyFile('app/api/admin/components/photo/route.ts')
copyFile('app/product-photos/[id]/[file]/route.ts')
copyFile('app/admin/AdminInvoicesTab.tsx')
copyFile('app/admin/layout.tsx')
copyFile('app/admin/page.tsx')
copyFile('app/track/page.tsx')
copyFile('app/globals.css')

// 5. Clean Layout for Standalone Admin
const adminLayout = `import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "Go RoBo Central Admin Portal | Orders, Price Editor & Invoices",
  description: "Official administrative dashboard and inventory operations hub for Go RoBo.",
  icons: {
    icon: "/gorobo-logo.png",
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 font-sans text-slate-100 antialiased selection:bg-cyan-500/30 selection:text-cyan-200">
        {children}
      </body>
    </html>
  )
}
`
writeDstFile('app/layout.tsx', adminLayout)

// 6. API routes
copyFile('app/api/admin/auth/route.ts')
copyFile('app/api/admin/components/route.ts')
copyFile('app/api/orders/route.ts')
copyFile('app/api/orders/[id]/route.ts')
copyFile('app/api/gorobo/items/route.ts')
copyFile('app/api/gorobo/orders/route.ts')
copyFile('app/api/track/route.ts')
copyFile('app/api/track/scrape/route.ts')
copyFile('app/api/pdf/route.ts')

// 7. Public assets
copyFile('public/gorobo-logo.png')
copyFile('public/gorobo-marketing-banner.png')

// 8. Custom Root Page (app/page.tsx) that renders the Admin Dashboard directly
const rootPage = `import AdminPage from "./admin/page"

export const metadata = {
  title: "Go RoBo Central Admin Portal | Orders, Price Editor & Invoices",
  description: "Official administrative dashboard and inventory operations hub for Go RoBo.",
}

export default AdminPage
`
writeDstFile('app/page.tsx', rootPage)

// 9. Comprehensive README.md
const readme = `# 🚀 Go RoBo Central Admin Portal

The dedicated, standalone operations hub and fulfillment control center for **Go RoBo Services**.

[![GitHub Org](https://img.shields.io/badge/GitHub-Go--RoBo--Services-181717?logo=github)](https://github.com/Go-RoBo-Services)
[![Next.js](https://img.shields.io/badge/Next.js-16.3-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?logo=react)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Database-3ecf8e?logo=supabase)](https://supabase.com/)

---

## 🌟 Key Features

### 1. 📦 Ongoing Orders & Real-time Fulfillment Pipeline
- Live order tracking connected directly to Supabase \`orders\` database.
- Real-time status transitions: \`Pending\` ➔ \`Confirmed\` ➔ \`Dispatched\` ➔ \`In Transit\` ➔ \`Delivered\`.
- Customer contact integration, line-item inspection, and delivery address verification.
- Instant WhatsApp updates with custom tracking links.

### 2. 🛡️ Hyperlocal Radar & Business Privacy Cloaking
- **Porter & Rapido Safe Link Generation**:
  - Store owner inputs raw Porter (\`prtr.in\`) or Rapido (\`rapido.link\`) delivery URLs.
  - Generates a **100% Shielded Customer Safe Link** (\`/track?code=ORDER_ID\`).
  - **Zero Supplier Leakage**: Supplier and warehouse "From" addresses are strictly masked as **Go RoBo Central Fulfillment Hub, Chennai**.
  - **Time Alone**: Prominently features the arrival countdown (\`~25–35 mins\`) with live radar pulsing.
  - **Point-to-Point Corridor**: Shows verified journey from Go RoBo Hub to the Customer Doorstep.
  - **Packaging Transitions**: Displays Go RoBo 4-stage anti-static ESD packaging verification.

### 3. ⚡ 6,569+ Components & Live Price Editor
- Live search and real-time inventory management across all 6,569+ Go RoBo catalog items and 13,212 products.
- Edit component prices with instant Supabase database persistence.
- Toggle stock availability and quantities in real-time.
- Bulk pricing tools and category filtering.

### 4. 🧾 GST Tax Invoice Engine & PDF Tool
- Professional GST-compliant tax invoices with automated CGST, SGST, IGST calculation.
- 1-Click order prefill: load any live or historical order into an invoice in a single click.
- High-fidelity printable view with downloadable PDF output.

### 5. 📊 Past Performance & Live Profit Tracker
- Records the verified **₹20,000 Historical Profit** showcase.
- Test maker and zero metrics cleared, with clean real-time order tracking from here on.

---

## 🛠️ Quick Start

### 1. Prerequisites
- Node.js 20+ installed
- Supabase project credentials

### 2. Installation
\`\`\`bash
git clone https://github.com/Go-RoBo-Services/gorobo-admin.git
cd gorobo-admin
npm install
\`\`\`

### 3. Environment Setup
Copy the sample environment file and configure your Supabase keys and the store's Postgres connection:
\`\`\`bash
cp .env.example .env.local
\`\`\`

Fill in:
\`\`\`env
NEXT_PUBLIC_SUPABASE_URL=https://your-supabase-url.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
DATABASE_URL=postgresql://user:password@your-neon-host/your-database
ADMIN_SECRET_KEY=replace-with-strong-admin-password
\`\`\`

### 4. Run Development Server
\`\`\`bash
npm run dev
\`\`\`
The admin dashboard runs by default on **http://localhost:3005** and authenticates via server \`httpOnly\` cookies.

---

## 🔒 Security Model

- **Session & Key Authentication**: Protected with \`ADMIN_SECRET_KEY\` cookie and header verification.
- **Server-Side Masking**: Non-admin requests to \`/api/track\` strip all raw courier URLs and warehouse addresses.
- **Role Isolation**: Service role keys are kept strictly on the backend and never exposed to the client.

---

## 🏢 Organization
Managed by **[Go RoBo Services](https://github.com/Go-RoBo-Services)**.
`
writeDstFile('README.md', readme)

console.log('=== gorobo-admin preparation complete! ===')
