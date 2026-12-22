# Swiggy Schedule

**Plan once. Confirm daily.**

A student-first recurring meal scheduler, group ordering companion, and nutrition-aware food planner built for India's college campuses and hostels.

- **Live App:** https://swiggy-schedule-frontend.vercel.app
- **Live API Health:** https://swiggy-schedule.vercel.app/api/health
- **Submission Deck (PDF):** [submission/FFT2_Business_Case.pdf](submission/FFT2_Business_Case.pdf) (5 slides, built via `npm run pdf:deck`)

> **Quick Test for Judges:** Open the live app and click **Continue as guest** on the Sign In screen to explore immediately as `Rachit (Guest)` without creating an account.

---

## Product Showcase

### 1. Sign In & Instant Guest Access
Clean Savor-styled login with real Supabase authentication plus one-click guest access (`Rachit (Guest)`).

![Swiggy Schedule Sign In](docs/screenshots/01-login.png)

### 2. Overview Dashboard (Desktop)
Focused daily home view with remaining budget, meals lined up, quick actions, and a collapsible `Hidden` sidebar section keeping secondary views tucked away.

![Swiggy Schedule Desktop Dashboard](docs/screenshots/02-dashboard.png)

### 3. Schedule Builder
Step-by-step recurring schedule builder with 1-tap college routine presets, Fixed Food or AI Food mode, live weekly/monthly cost estimates, campus batch delivery savings, and holiday-aware upcoming dates.

![Swiggy Schedule Builder](docs/screenshots/03-schedule-builder.png)

### 4. Fixed Menu & Interactive Macro Breakdown
Full food-photo campus catalogue with search, dietary/budget filters, and clickable macro pills that expand inline (`kcal = Calories · P = Protein · C = Carbs · F = Fat`).

![Swiggy Schedule Fixed Menu and Macro Popover](docs/screenshots/05-macro-popover.png)

### 5. Group Meals & Bill Splitting
Order together from one restaurant with a `Schedule` | `Order now` segmented toggle, Swiggy Friends invites, and exact rupee splits.

![Swiggy Schedule Group Meals](docs/screenshots/04-group-orders.png)

### 6. Mobile Experience (`390x844`)
App-like responsive layout with sticky mobile top bar, 4-tab bottom navigation (`Home`, `Schedule`, `Orders`, `Profile`), and full desktop-to-mobile feature parity.

<p align="center">
  <img src="docs/screenshots/06-mobile-dashboard.png" alt="Mobile Dashboard" width="280" />
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/07-mobile-group-orders.png" alt="Mobile Group Meals" width="280" />
</p>

---

## Core Features

- **Recurring Fixed & AI Schedules:** Pick weekdays, lunch/dinner slots, IST delivery times, start/end dates or ongoing plans, and 1-tap college presets (`Weekday Class Lunch`, `Hostel Mess-Skip`, `Late-Night Study`, `Exam Week Autopilot`).
- **Smart Meal Discovery & Macro Pills:** Browse photo-backed campus dishes with spice, dietary, and price filters, AI-assisted recommendations with deterministic fallback, and clickable macro legend pills.
- **Group Orders & Friend Splits:** Create shared orders from a single restaurant, invite friends on Swiggy, switch between `Schedule` and `Order now`, and split totals per person to the exact rupee.
- **Exam & Late-Night Mode:** Quick study-routine meal slots (`Before 9 AM Revision`, `4:30 PM Study Break`, `11:30 PM Late-Night Fuel`, `1:00 AM All-Nighter`) with late-night kitchen picks and `Schedule` | `Order now` toggle.
- **Budget & Wastage Prevention:** Daily, weekly, and monthly budget caps, 4-slot meal allocation, hostel availability calendar, holiday detection, and date-range pause with auto-resume.
- **Confirmations, Automation & Notifications:** Confirm-before-order workflow, 1-tap confirm all, opt-in auto-confirm, skip/unskip persistence, in-app notification center, and browser Web Push support.
- **Partner Portal & Swiggy Impact / MCP:** Discreetly grouped inside the collapsible `Hidden` sidebar section along with `Under the Hood` architecture details.

---

## Architecture

```mermaid
flowchart LR
    U[Browser / Mobile] --> FE[Vite + React on Vercel<br/>swiggy-schedule-frontend.vercel.app]
    FE -->|/api/* Rewrite Proxy| BE[Express Serverless on Vercel<br/>swiggy-schedule.vercel.app]
    BE --> DB[(Supabase Postgres<br/>23 SQL Migrations, RLS & Explicit Grants)]
    BE --> AUTH[Supabase Auth + Stateless HMAC Guest Tokens]
    BE --> AI[Google Gemini API<br/>with Deterministic Fallback]
    BE --> MCP[Swiggy Food MCP Adapter<br/>Deterministic Sandbox / Live URL]
```

- **Frontend:** React 19, Vite, Tailwind CSS, Lucide icons, custom Savor design tokens (light and dark mode), deployed on Vercel with `/api/:path*` proxy rewrite in `frontend/vercel.json`.
- **Backend:** Node.js, Express serverless entrypoint (`backend/api/index.js` + `backend/vercel.json`), strict CORS preflight handling, stateless HMAC guest tokens (`demo.*`), security headers, rate limiting, and `/tmp` fallback for read-only serverless filesystems.
- **Database:** Supabase PostgreSQL with 23 idempotent migrations (`001` through `023`), Row Level Security (RLS), and explicit least-privilege table grants (`023_explicit_table_grants.sql`).

---

## Verification Summary

| Check | Result |
|---|---|
| Backend Test Suite (`DEMO_MODE=true TZ=UTC npm test`) | `102+` passing (`0` failed; see latest test run) |
| Database Migrations (`supabase/migrations/`) | `24` migrations (`001` through `024`, RLS + explicit grants + atomic worker claim) |
| Frontend ESLint (`cd frontend && npm run lint`) | `0` errors |
| Frontend Production Build (`cd frontend && npm run build`) | Clean build, all chunks under `500 kB` |
| Live Health Check (`GET /api/health`) | `200 OK` (`mode: "supabase"`, `supabaseConfigured: true`) |
| Live Security Probes | `401` on unauthenticated & tampered HMAC tokens; `204` CORS preflight |
| Live Burst Stability | `15/15` parallel requests returned `200` (zero `429`s) |
| Copy & Repo Hygiene | `0` em-dashes, `0` en-dashes, `0` legacy terminology strings, `0` `.DS_Store` files |

---

## Swiggy Food MCP Sandbox Mode

All 6 Swiggy Food MCP tools are implemented in `backend/src/services/swiggyMcpService.js` and exposed via `/api/mcp/status`, `/api/mcp/traces`, `/api/mcp/addresses`, and `/api/mcp/call`:

1. `swiggy_get_saved_addresses`
2. `swiggy_search_menu`
3. `swiggy_verify_item`
4. `swiggy_create_cart`
5. `swiggy_report_demand_adjustment`
6. `swiggy_track_order`

- **Why Sandbox Mode is Active:** Public live Swiggy merchant and consumer ordering APIs are not available for external prototypes.
- **Mode Switching:** Defaults safely to `SANDBOX` (`mode: "sandbox"`, `mode_label: "SANDBOX"`, `simulated: true`). Set `SWIGGY_MCP_ENABLED=true`, `SWIGGY_MCP_URL`, and `SWIGGY_MCP_TOKEN` to switch to `LIVE` transport.
- **Safety Guarantees:** Strict input validation (`400 MCP_VALIDATION_ERROR`), unknown tool protection (`404 MCP_TOOL_NOT_FOUND`), `8000ms` timeout via `AbortController`, structured JSON call logging (no secrets or PII), and explicit sandbox disclaimers on both API responses and UI pages (`Swiggy Impact & MCP`, `Under the Hood`).

---

## AI Grounding & Fallback Safety

- **Catalogue Grounding:** Every Gemini recommendation is cross-checked against the verified restaurant and dish catalogue (`validateAiCandidate`). Hallucinated dishes, unavailable items, dietary violations, and over-budget items are rejected in code.
- **Safe Parsing:** Markdown code fences are stripped before JSON extraction so malformed or truncated LLM output never crashes an endpoint.
- **Transparent Fallback:** If Gemini is unconfigured, times out, errors, or returns an ungrounded candidate, the engine falls back to deterministic catalogue selection and tags every response with `catalogue_verified: true` and `ai_grounding: "gemini_grounded" | "catalogue_fallback"`.

---

## Validated Implementation vs. Business Assumptions

- **Validated in Code:** Recurring scheduling, IST date handling, conflict detection, server-side pricing, Swiggy MCP sandbox adapter, atomic automation job claim migration (`024_worker_idempotency_claim.sql`), Supabase Auth + RLS + explicit grants, and strict guest/real-account isolation.
- **Proposed Assumptions & Pilot Targets:** Weekly order frequency uplift (`1.8x -> 4.2x`), hostel batch delivery cost (`₹40 -> ₹13`), and monthly GMV sliders in the Judge Impact view are illustrative product modeling assumptions to be tested during a real campus pilot, not live Swiggy production metrics.

---

## Known Limitations & Environment Controls

- Simulated Swiggy MCP cart staging and order tracking do not place live orders, dispatch real riders, or charge real payments.
- On serverless deployments running `DEMO_MODE=false`, guest login (`Rachit (Guest)`) is enabled by default for judge walkthroughs and can be disabled anytime by setting `ALLOW_GUEST_LOGIN=false`.
- See `backend/.env.example` for required environment keys (`ALLOW_GUEST_LOGIN`, `SWIGGY_MCP_ENABLED`, `SWIGGY_MCP_URL`, `SWIGGY_MCP_TOKEN`, `SWIGGY_MCP_TIMEOUT_MS`). No real secrets are committed in `.env.example`.

---

## Project Structure

```text
.
├── backend/              # Express API, services, automation engine, Vercel serverless entry
├── docs/screenshots/     # Live 2x screenshots captured from production deployment
├── e2e/                  # Playwright E2E tests
├── frontend/             # Vite + React app, Savor design system, Vercel rewrite config
├── submission/           # FFT 2.0 5-slide HTML source, PDF exporter, and FFT2_Business_Case.pdf
├── supabase/migrations/  # 23 idempotent SQL migrations (schema, RLS, explicit grants)
├── DEPLOYMENT.md         # Deployment runbook
└── package.json          # Root E2E and PDF export scripts
```

---

## Local Development

### Prerequisites
- Node.js 20+
- npm

### 1. Backend
```bash
cd backend
npm install
npm start
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

### 3. Tests & Builds
```bash
# Backend tests (isolated demo mode, UTC timezone)
cd backend && DEMO_MODE=true TZ=UTC npm test

# Frontend lint and production build
cd frontend && npm run lint && npm run build

# End-to-end tests
npm run test:e2e

# Export 5-slide Business Case PDF
npm run pdf:deck
```

For environment variables and deployment setup, see [DEPLOYMENT.md](DEPLOYMENT.md).

---

## Prototype Scope & Compliance

Swiggy Schedule is a private competition prototype built for **Swiggy Food for Thought 2.0**. Restaurant discovery and cart handoff use a Swiggy Food MCP JSON-RPC adapter with deterministic sandbox fallback (or optional live `SWIGGY_MCP_URL`). Order placement is simulated with no real charges. Real Supabase accounts are strictly isolated from guest sessions (`Rachit (Guest)`).

---

<p align="center">
  <b>Plan once. Confirm daily.</b>
</p>
