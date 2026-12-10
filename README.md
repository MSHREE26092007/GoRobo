# Go RoBo — Robotics & DIY Electronics Platform

**Go RoBo** is a full-stack robotics and electronics component storefront, prototyping simulator, hyperlocal delivery tracker, and operations platform built with Next.js 16, React 19, TypeScript, and Neon Postgres / Supabase.

- **Production Site:** https://go-robo.vercel.app
- **Repository Visibility:** Private (`Go-RoBo-Services/GoRobo`)
- **Support Contact:** `goroboservices@gmail.com`

---

## Core Capabilities & Routes

| Area | Route(s) | Summary |
| --- | --- | --- |
| **Storefront & Catalog** | `/` | Browse **6,643 components** across **127 categories**, category sidebar filters, keyword + Semantic AI search (`/api/search/semantic`), and live stock indicators. |
| **Cart & Checkout** | `/cart` | Delivery zone/geolocation, saved addresses, hyperlocal delivery modes (`normal`, `buzz`, `bolt`), and order submission (`/api/orders`, `/api/gorobo/orders`). |
| **Project Simulator Studio** | `/simulator` | Interactive hardware stack & wiring studio with part picker, preset builds, pinout mapping, and Arduino/ESP32 firmware generation (`lib/project-simulator.ts`). |
| **Build Guides & Quotes** | `/projects`, `/estimate` | Curated robotics kit BOMs (FPV Quadcopter, 4WD Rover, SLAM UGV, Telemetry Node), 3D slicing/BOM quotation (`/api/quote`, `/api/ai/project-estimate`), and hardware detection (`/api/ai/hardware-detect`). |
| **Live Order Tracking** | `/track` | Track by order code, phone lookup, or Porter/Rapido hyperlocal delivery links (`/api/track`, `/api/track/scrape`). |
| **Customer Portal** | `/dashboard`, `/dashboard/orders`, `/dashboard/billing`, `/orders`, `/billing`, `/received-photos` | Authenticated customer order history, server-generated GST PDF tax invoices (`/api/pdf`), billing guide, and delivery proof photo uploads (`/api/orders/received-photos`). |
| **Authentication** | `/api/auth/google`, `/api/auth/phone-otp`, `/api/auth/session` | Direct Google OAuth 2.0 + PKCE (Neon Postgres backed), Twilio Phone OTP, and Supabase fallback with signed `httpOnly` session cookies (`lib/security.ts`). |
| **Admin Operations** | `/admin`, `/admin/login` | Order & revenue management, inventory toggles, customer ledger, delivery photos, invoice manager, WhatsApp alerts (CallMeBot/Twilio), Direct Google OAuth setup, and Zoho CRM v8 sync/webhooks (`/api/admin/*`, `/api/webhooks/zoho-crm`). |
| **AI Support & Voice Bot** | `/api/chat`, `/api/call`, `/api/voice/*` | AI assistant widget and Twilio voice agent with webhook signature verification, XML escaping, and transcript dispatch. |
| **Company & Updates** | `/about`, `/hall-of-fame`, `/changelog` | Brand overview, community showcase, and platform changelog. |

---

## Catalog Overview

The bundled catalog snapshot (`public/data/catalog/manifest.json`) indexes **6,643 components across 127 categories** (with live database sync via Postgres/Supabase). Top categories include:

| Category | Items |
| --- | ---: |
| IoT Development Boards | 550 |
| (ESC) Drone Speed Controller | 234 |
| Gas Sensors | 212 |
| Multi-Brands Drone Motors | 200 |
| PIR / IR and Optical Sensor | 175 |
| Pressure Sensors | 170 |
| Signal Generator Module & Oscilloscopes | 167 |
| ARM Microcontroller Boards | 165 |
| IMU, Accelerometer, Magnetometer and Gyroscope | 158 |
| FPV and Telemetry Transmitter-Receivers | 151 |
| Temperature and Humidity Sensor | 142 |
| Motors & Actuators | 136 |
| Rotary Encoder | 136 |
| Photoelectric Sensor | 134 |
| Bluetooth and NRF Modules | 126 |

---

## Tech Stack

- **Framework & Runtime:** Next.js `^16.4.6` (App Router, Turbopack), React `^19`, TypeScript `5.7`, Node.js `22+`
- **UI & Media:** Tailwind CSS v4, `@base-ui/react`, `lucide-react`, `framer-motion`, `@remotion/player`
- **Databases & Storage:** Neon Postgres (`DATABASE_URL` / SQL HTTP API), Supabase (`@supabase/ssr`, `@supabase/supabase-js`)
- **Validation & Security:** Zod v4 (`lib/validation.ts`), rate limiting + IP/SSRF guards (`lib/api-guard.ts`, `lib/security.ts`), security headers & CSP (`next.config.mjs`)
- **Integrations:** Google Gemini (`@google/genai`), OpenAI (`openai`), Resend (`resend`), Twilio (`twilio`), Zoho CRM v8
- **Testing & QA:** Vitest (`^4.1.12`), ESLint 9 (`eslint-config-next`), CodeRabbit (`.coderabbit.yaml`), Gitleaks, GitHub Actions

---

## Project Structure

```text
.
├── app/                     # Next.js App Router pages & /api/* route handlers
├── components/              # Storefront, simulator, auth, tracking & modal UI components
├── lib/                     # Core business logic, DB clients, security, validation & *.test.ts suites
├── public/data/catalog/     # Versioned catalog snapshot & manifest
├── scripts/                 # Catalog sync, DB seeding, Android build & security/live test suites
├── supabase/                # SQL schemas & RLS security migrations
├── docs/admin/              # Admin & ops architecture specs (01-overview through 07-implementation)
├── android/                 # Android Trusted Web Activity (TWA) build project
└── .github/workflows/       # CI safety/test/build workflow & 6-hour catalog/deploy pipeline
```

---

## Local Setup

1. **Install dependencies** (uses `pnpm`):
   ```bash
   pnpm install --frozen-lockfile
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and populate your credentials (never commit `.env.local`):
   - **Database:** `DATABASE_URL` (Neon Postgres) and/or `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - **Auth & Signing Secrets:** `ADMIN_SECRET_KEY`, `ADMIN_TOKEN_SECRET`, `USER_SESSION_SECRET` (required in production; ephemeral fallback only runs in dev/test)
   - **Optional Direct Google OAuth:** Configure in `/admin` → **Alerts & Google Auth** (saved to Neon `public.auth_settings`), or set `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` with Authorized Redirect URI `https://go-robo.vercel.app/api/auth/google/callback`
   - **Optional AI / Comms / CRM:** `GEMINI_API_KEY`, `OPENAI_API_KEY`, `RESEND_API_KEY`, `TWILIO_*`, `ZOHO_*` (see [`.env.example`](./.env.example))

3. **Apply database schemas** (when provisioning a fresh database):
   Apply [`supabase/schema.sql`](./supabase/schema.sql), [`supabase/products_schema.sql`](./supabase/products_schema.sql), and migrations in `supabase/migrations/`.

4. **Start the development server:**
   ```bash
   pnpm dev
   ```

---

## Scripts & Verification

```bash
pnpm typecheck          # TypeScript check (tsc --noEmit)
pnpm lint               # ESLint check (eslint .)
pnpm test               # Run Vitest unit & regression suites (16 files in lib/*.test.ts)
pnpm build              # Production Next.js build
pnpm audit              # Dependency vulnerability check (high/critical)
pnpm test:live          # Run live end-to-end checks (scripts/test-live-suite.mjs)
```

For production security smoke checks against a running server:

```bash
node scripts/test-security-suite.mjs
```

---

## CI/CD & Documentation

- **CI Pipeline ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)):** Runs Gitleaks secret scanning, malware signature checks, `pnpm audit --audit-level=high`, ESLint, `tsc --noEmit`, Vitest unit tests, and `next build`.
- **Deploy Pipeline ([`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)):** Refreshes catalog snapshot data, builds Next.js, and deploys to Vercel when Vercel secrets are configured.
- **Additional Guides:** [`docs/admin/README.md`](./docs/admin/README.md) and [`PLAYSTORE_PUBLISHING_GUIDE.md`](./PLAYSTORE_PUBLISHING_GUIDE.md).

---

## License & Confidentiality

Copyright © 2026 Go RoBo Services. All Rights Reserved.  
This repository is **private and proprietary**. Unauthorized copying, distribution, or disclosure is prohibited.
