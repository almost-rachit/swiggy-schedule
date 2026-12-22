# Swiggy Schedule

**Plan once. Confirm daily.**

A student-first recurring meal scheduler, group ordering companion, and nutrition-aware food planner built for India's college campuses and hostels.

- **Live Web App:** https://swiggy-schedule-frontend.vercel.app
- **Live Backend API Health:** https://swiggy-schedule.vercel.app/api/health
- **Submission Deck (PDF):** [submission/FFT2_Business_Case.pdf](submission/FFT2_Business_Case.pdf) (5 slides, built via `npm run pdf:deck`)

## Quick Evaluation Flow for Judges & Reviewers (30 Seconds)

1. Open **https://swiggy-schedule-frontend.vercel.app**.
2. Click **Continue as guest** on the Sign In screen to enter as `Rachit (Guest)` immediately (stateless HMAC-SHA256 guest session; no signup required), **or** register a real Supabase account.
3. Explore core flows: **Schedule Builder** (`/create-schedule`), **Fixed Menu & Macro Popover** (`/fixed-food`), **Group Meals** (`/groups`), **Exam & Late-Night Mode** (`/exam-mode`), **Budget** (`/budget`), and **Confirmations** (`/confirmations`).
4. Expand the collapsed **Hidden** section at the bottom of the desktop sidebar to inspect **Partner Portal** (`/partner`) and **Swiggy Impact & MCP** (`/impact`).

---

## 2. Visual Product Showcase

### Sign In & Instant Guest Access
![Swiggy Schedule Sign In](docs/screenshots/01-login.png)

### Desktop Overview Dashboard
![Swiggy Schedule Desktop Dashboard](docs/screenshots/02-dashboard.png)

### Schedule Builder (Live IST & Cost Preview)
![Swiggy Schedule Builder](docs/screenshots/03-schedule-builder.png)

### Fixed Menu & Interactive Macro Breakdown
![Swiggy Schedule Fixed Menu and Macro Popover](docs/screenshots/05-macro-popover.png)

### Group Meals (`Schedule` | `Order now` & Bill Splitting)
![Swiggy Schedule Group Meals](docs/screenshots/04-group-orders.png)

### Mobile Experience (`390x844` @ `2x`)
<p align="center">
  <img src="docs/screenshots/06-mobile-dashboard.png" alt="Mobile Dashboard" width="280" />
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/07-mobile-group-orders.png" alt="Mobile Group Meals" width="280" />
</p>

> Note: Screenshots above are captured directly from the live Vercel deployment (`DEMO_MODE=false`, `mode: "supabase"`). On the live backend, `GET /api/schedules`, `GET /api/confirmations`, and `GET /api/groups` currently return `[]` for fresh `Rachit (Guest)` sessions until schedules or groups are created in-app.

---

## 3. Problem Statement, Product Thesis & Honest Research Boundaries

### Observed Student Meal Problem
College students living in hostels and PGs face repetitive daily meal decisions, missed meals during classes or exams, delivery fee friction on small solo orders, and chaotic bill splitting when ordering with friends.

### What Is Built & Validated in This MVP
- End-to-end recurring meal scheduling (`fixed` and `ai` food modes) with IST (`Asia/Kolkata`) date handling, conflict detection, holiday checks, and pause/resume/skip/unskip flows.
- Group meal planning from a single restaurant with `Schedule` | `Order now` toggle, Swiggy Friends invites, and per-person rupee bill splits.
- Exam & Late-Night Mode with preset study slots and affordable late-night picks.
- Server-verified pricing, catalogue-grounded Gemini AI recommendations with deterministic fallback, and explicit `catalogue_verified: true` metadata.
- Automated background job tracking with idempotency keys and atomic PostgreSQL claim RPC (`supabase/migrations/024_worker_idempotency_claim.sql`).
- Swiggy Food MCP JSON-RPC adapter implementing all 6 tools in transparent `SANDBOX` mode with strict validation, timeouts, and structured JSON logs.
- Production Supabase Auth + Row Level Security (RLS) + explicit least-privilege SQL grants (`023_explicit_table_grants.sql`) + stateless HMAC guest tokens with an environment kill switch (`ALLOW_GUEST_LOGIN`).

### Business Assumptions & Proposed Pilot Targets (Unvalidated Hypotheses)
- Weekly order frequency uplift (`1.8x -> 4.2x orders/wk`), hostel batch delivery cost reduction (`₹40 -> ₹13`), and monthly GMV sliders shown on `/impact` are **illustrative modeling assumptions** intended for discussion and pilot design.
- Multi-campus rollout efficiency, kitchen prep waste reduction estimates, and student retention targets are **hypotheses to be validated in a live campus pilot**, not production Swiggy metrics.
- No official Swiggy consumer API access, official Swiggy endorsement, or live restaurant dispatch partnership is claimed.

---

## 4. Complete Feature Map (Exact Frontend Routes)

Defined in [frontend/src/App.jsx](frontend/src/App.jsx):

| Route | View | Key Capabilities |
|---|---|---|
| `/welcome` | Welcome | Product intro and campus walkthrough entry |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Auth | Supabase email/password auth plus 1-click **Continue as guest** |
| `/` | Overview | Daily focus view, remaining budget, meals lined up, quick links |
| `/create-schedule` | Schedule Builder | Fixed/AI modes, 1-tap college presets, weekdays, IST delivery time, ongoing/bounded dates, live cost preview |
| `/schedules` | My Schedule | Manage, edit, pause/resume, duplicate, toggle auto-confirm, skip/unskip dates |
| `/calendar` | Calendar | Daily & weekly schedule views, filters, direct occurrence rescheduling |
| `/groups` | Group Meals | Single-restaurant group orders, `Schedule` \| `Order now` toggle, friend invites, exact rupee split |
| `/exam-mode` | Exam & Late-Night | Study-routine meal slots, `Schedule` \| `Order now` toggle, affordable late-night picks |
| `/fixed-food` | Fixed Menu | Photo-backed catalogue, dietary/spice/price filters, clickable `kcal · P · C · F` macro pill popover |
| `/ai-config` | Food Preferences | Dietary type, spice level, cuisine prefs, disliked items, daily budget cap |
| `/discover` | Campus Discover | Campus-popular picks and quick scheduling |
| `/rewards` | Campus Rewards | Student Rewards batch savings overview |
| `/budget` | Budget | Daily/weekly/monthly caps, 4-slot meal allocation, budget-aware picks |
| `/confirmations` | Confirmations | Pending confirmation queue, 1-tap confirm all, approve alternative, skip/unskip, live/simulated tracker |
| `/history` | Order History | Past orders, savings summary, waste-prevented signals |
| `/notifications/preferences` | Notification Settings | In-app & Web Push VAPID notification preferences |
| `/profile` | Profile | Account details, delivery context, theme toggle (light/dark) |
| `/partner` | Partner Portal | Inside collapsed `Hidden` sidebar section |
| `/impact` | Swiggy Impact & MCP | Inside collapsed `Hidden` sidebar section (`/under-the-hood` redirects here) |

---

## 5. System Architecture & Split Vercel Deployment

```mermaid
flowchart LR
    U["Browser (Desktop / Mobile)"] --> FE["Vercel Frontend (Vite + React)<br/>swiggy-schedule-frontend.vercel.app"]
    FE -->|"/api/:path* Proxy Rewrite<br/>(frontend/vercel.json)"| BE["Vercel Serverless Backend (Express)<br/>swiggy-schedule.vercel.app"]
    BE --> SUPA["Supabase<br/>Auth + Postgres + 24 Migrations<br/>RLS + Explicit Grants"]
    BE --> GEM["Google Gemini API<br/>(Grounded + Deterministic Fallback)"]
    BE --> MCP["Swiggy Food MCP Adapter<br/>(SANDBOX Default / LIVE Optional)"]
```

- **Same-Origin Proxy Rewrite:** [frontend/vercel.json](frontend/vercel.json) rewrites `/api/:path*` to `https://swiggy-schedule.vercel.app/api/:path*` and SPA paths to `/index.html`, eliminating cross-origin cookie/CORS failures and `405 Method Not Allowed` errors.
- **Serverless Resilience:**
  - `backend/src/db/scheduleStore.js` defaults writable demo JSON storage to `os.tmpdir()` when running on Vercel and gracefully falls back to in-memory state on `EROFS`, `EACCES`, or `ENOENT`.
  - Unfiltered read-only `GET /api/catalogue` uses a 5-minute in-memory TTL cache (`backend/src/routes/catalogueRoutes.js`) to reduce cold/warm latency against remote Supabase.

---

## 6. Swiggy Food MCP Integration & Sandbox Transparency

**Default Mode: `SANDBOX` (Simulated).** Public live Swiggy consumer and merchant ordering APIs are not publicly accessible. The backend never fabricates a live Swiggy order, real restaurant acceptance, or real rider dispatch.

### Transparency, Validation & Failure Safeguards
- **Explicit Metadata:** `GET /api/mcp/status` and every MCP tool response include `mode: "sandbox" | "live"`, `mode_label: "SANDBOX" | "LIVE"`, `simulated: true | false`, and a human-readable `disclaimer` in sandbox mode.
- **UI Badge & Honesty:** [SwiggyImpactPage.jsx](frontend/src/pages/SwiggyImpactPage.jsx) and [UnderTheHoodPage.jsx](frontend/src/pages/UnderTheHoodPage.jsx) display a **`SANDBOX MODE`** badge (or `LIVE` when enabled) plus the explicit sandbox disclaimer next to traces.
- **Validation & Timeouts:** `validateMcpToolArgs` validates required arguments and types before execution (`400 MCP_VALIDATION_ERROR`, `404 MCP_TOOL_NOT_FOUND`). Live HTTP JSON-RPC calls use `AbortController` + `setTimeout` (`8000ms` default) returning structured `MCP_TIMEOUT` or `MCP_UNAVAILABLE` errors with graceful fallback.
- **Structured Logging:** Every MCP invocation emits a single-line JSON log (`event: "mcp_tool_call"`, `toolName`, `mode`, `durationMs`, `status`, `requestId`, `errorCode`) with zero secrets, tokens, or PII.

### 6-Tool Reference Table
Implemented in [backend/src/services/swiggyMcpService.js](backend/src/services/swiggyMcpService.js) and exposed via [backend/src/routes/mcpRoutes.js](backend/src/routes/mcpRoutes.js) (`GET /api/mcp/status`, `GET /api/mcp/traces`, `GET /api/mcp/addresses`, `POST /api/mcp/call`):

| Tool Name | Purpose | Input Validation | Sandbox Behavior |
|---|---|---|---|
| `swiggy_get_saved_addresses` | Load hostel/campus drop-off locations | `userId` (non-empty string) | Returns 3 campus gate/hostel addresses |
| `swiggy_search_menu` | Search dishes by query, cuisine, diet, price | Optional string/boolean/non-negative number types | Filters catalogue items & computes fees |
| `swiggy_verify_item` | Verify stock status and server pricing | `itemId` (non-empty string) | Checks catalogue availability & Campus Batch pricing |
| `swiggy_create_cart` | Stage a simulated cart handoff payload | `userId` & `itemId` (non-empty strings) | Returns `CART_READY_SIMULATED` (`simulated: true`) |
| `swiggy_report_demand_adjustment` | Report early skip/pause demand signals | `skippedCount` (`>= 0`), `dateRange` (non-empty string) | Logs simulated demand signal & waste estimate |
| `swiggy_track_order` | Return sample order tracking progress | `orderId` (non-empty string) | Returns simulated `out_for_gate` status (`simulated: true`) |

---

## 7. Authentication, Authorization & Database Security

| Security Control | Implementation File / Migration |
|---|---|
| Supabase Bearer JWT verification (never trusts `x-user-id`) | [backend/src/middleware/authMiddleware.js](backend/src/middleware/authMiddleware.js) |
| Stateless HMAC-SHA256 guest tokens (`demo.*`, `Rachit (Guest)`) with deterministic secret derivation across Vercel instances | [backend/src/middleware/authMiddleware.js](backend/src/middleware/authMiddleware.js) |
| Guest login kill switch (`ALLOW_GUEST_LOGIN=false` rejects `/api/auth/demo-login` with `403` and `demo.*` tokens with `401` when `DEMO_MODE=false`) | [backend/src/config/env.js](backend/src/config/env.js), [backend/src/routes/authRoutes.js](backend/src/routes/authRoutes.js), [backend/src/middleware/authMiddleware.js](backend/src/middleware/authMiddleware.js) |
| Strict per-user isolation & anti-IDOR scoping (`req.user.id` enforced on all protected routes including `/api/mcp/call` and `/api/mcp/traces`) | All route modules under `backend/src/routes/` |
| Security headers, CORS allowlist (`OPTIONS` returns `204`), rate limiting, `X-Request-Id` | [backend/src/app.js](backend/src/app.js), `backend/src/middleware/` |
| Row Level Security (RLS) & policies across user-scoped tables | [006_auth_profile_trigger_and_rls.sql](supabase/migrations/006_auth_profile_trigger_and_rls.sql), [014_phase8_security_rls_and_audit.sql](supabase/migrations/014_phase8_security_rls_and_audit.sql) |
| Explicit least-privilege SQL `GRANT`s across all 17 `public.*` tables & sequences | [023_explicit_table_grants.sql](supabase/migrations/023_explicit_table_grants.sql) |
| Server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `GEMINI_API_KEY`, `DEMO_TOKEN_SECRET`) | Never referenced in `frontend/src/` or client bundle |

---

## 8. Automation Worker & Scheduling Reliability

- **Atomic Idempotency Claim:** [backend/src/services/automationWorker.js](backend/src/services/automationWorker.js) skips jobs that are already `completed` or `running` while allowing `failed` jobs to retry safely. At the PostgreSQL layer, [024_worker_idempotency_claim.sql](supabase/migrations/024_worker_idempotency_claim.sql) adds a unique index on `automation_jobs (idempotency_key)` and an atomic `public.claim_automation_job(...)` RPC with `GRANT EXECUTE` to `authenticated` and `service_role`.
- **Deterministic IST Handling:** Timezone utilities ensure consistent `Asia/Kolkata` weekday and deadline calculations even when running under `TZ=UTC`.
- **Date & Conflict Validation:** Past/invalid scheduling dates return `400`, recurring schedule conflicts are detected server-side, and failed jobs persist error state for safe retry without duplicate orders.

---

## 9. Gemini AI Recommendation Engine (Grounding & Fallback)

Implemented in [backend/src/services/aiRecommendationService.js](backend/src/services/aiRecommendationService.js):

- **Safe Parsing:** Strips optional markdown code fences before extracting JSON and safely catches malformed, truncated, or non-JSON responses without throwing.
- **Strict Post-AI Catalogue Grounding:** `validateAiCandidate` cross-checks every AI candidate against the verified database catalogue before returning. Hallucinated dish IDs, unavailable restaurants/items, dietary violations, disliked items, and over-budget prices are rejected in code. Item prices, fees, and macros always come from the server catalogue.
- **Transparent Fallback Metadata:** When Gemini is unconfigured, times out, fails, or returns an ungrounded candidate, the engine falls back to deterministic catalogue scoring (`selectBestDeterministic`). Responses include:
  - `source`: `'gemini_api' | 'deterministic_fallback' | 'safe_fallback'`
  - `ai_grounding`: `'gemini_grounded' | 'catalogue_fallback'`
  - `catalogue_verified`: `true`

---

## 10. Verified API Endpoints, Database Tables & Repo Map

### Mounted API Route Groups ([backend/src/app.js](backend/src/app.js))

| Base Path | Auth | Handler File | Purpose |
|---|---|---|---|
| `/api/health` (`GET /`, `/ready`) | Public | `healthRoutes.js` | Service mode, Supabase status & readiness |
| `/api/auth` (`register`, `login`, `demo-login`, `forgot-password`, `me`) | Mixed | `authRoutes.js` | Auth, guest login (`ALLOW_GUEST_LOGIN`), profile check |
| `/api/catalogue` (`GET /`) | Optional | `catalogueRoutes.js` | Public read-only menu with 5-min TTL cache |
| `/api/schedules` (CRUD, `pause`, `resume`, `toggle`, `auto-confirm`, `skip-date`, `unskip-date`, `holidays`, `generate`, `occurrences`) | Protected | `scheduleRoutes.js` | Recurring schedules & holiday/conflict logic |
| `/api/occurrences` (`PATCH /:id/reschedule`) | Protected | `occurrenceRoutes.js` | Direct calendar rescheduling |
| `/api/confirmations` (`GET /`, `confirm-all`, `confirm`, `skip`, `unskip`, `approve-alternative`, `regenerate`) | Protected | `confirmationRoutes.js` | Confirmation queue & actions |
| `/api/orders` (`GET /history`) | Protected | `orderHistoryRoutes.js` | Order history & savings |
| `/api/groups` (CRUD, `members`, `confirm`) | Protected | `groupRoutes.js` | Group meals & friend bill splitting |
| `/api/budget` (`GET /`, `PUT /`) | Protected | `budgetRoutes.js` | Daily/weekly/monthly caps & allocation |
| `/api/availability` (CRUD, `pause-period`, `suggestions/*`) | Protected | `availabilityRoutes.js` | Hostel availability & wastage prevention |
| `/api/preferences` (`GET /`, `PUT /`) | Protected | `preferencesRoutes.js` | Food/dietary/spice preferences |
| `/api/ai` (`POST /recommend`, `POST /feedback`) | Protected | `aiRoutes.js` | Grounded Gemini recommendations & feedback |
| `/api/recommendations` (`GET /personalized`, `/alternatives`) | Protected | `recommendationRoutes.js` | Personalized picks & dish substitutes |
| `/api/notifications` (list, `preferences`, `read`, `read-all`, `delete`, `process`) | Protected | `notificationRoutes.js` | In-app notifications |
| `/api/push` (`vapid-public-key`, `subscriptions`, `subscribe`, `unsubscribe`, `test`) | Protected | `pushRoutes.js` | Web Push VAPID management |
| `/api/automation` (`status`, `jobs`, `run`, `run-now`) | Protected | `automationRoutes.js` | Worker status & manual tick (rate-limited) |
| `/api/mcp` (`status`, `traces`, `addresses`, `call`) | Protected | `mcpRoutes.js` | Swiggy Food MCP adapter (6 tools) |

### Database Migrations (`supabase/migrations/`)
**24 sequential SQL migrations (`001` through `024`)**:
- Core tables protected by RLS & explicit grants (`023_explicit_table_grants.sql`):
  - Public read-only (`anon`, `authenticated`): `restaurants`, `food_items`
  - User-scoped (`authenticated` + RLS): `profiles`, `food_preferences`, `schedules`, `schedule_days`, `scheduled_orders`, `notifications`, `app_notifications`, `notification_preferences`, `order_history`, `push_subscriptions`, `automation_jobs`, `automation_logs`, `meal_groups`, `meal_group_members`, `user_availability_periods`
- Latest migration: `024_worker_idempotency_claim.sql` (unique index on `automation_jobs.idempotency_key` + `claim_automation_job` RPC).

### Repository Structure
```text
.
├── backend/
│   ├── api/index.js          # Vercel serverless Express entrypoint
│   ├── src/
│   │   ├── app.js            # Express app, middleware, route mounts
│   │   ├── config/           # env, supabase, holidays, validateProdEnv
│   │   ├── db/               # scheduleStore (EROFS-safe), demoSeed
│   │   ├── middleware/       # auth, rateLimit, securityHeaders, requestId, errorHandler
│   │   ├── routes/           # 19 route modules
│   │   └── services/         # MCP, AI, worker, schedule, budget, group, availability
│   ├── tests/                # Node test suite (including preMidnightHardening.test.js)
│   ├── .env.example          # Safe placeholder env template
│   └── vercel.json           # Serverless routing config
├── docs/screenshots/         # 7 verified 2x live screenshots
├── e2e/                      # Playwright E2E suite
├── frontend/
│   ├── src/
│   │   ├── components/       # Shell, UI primitives, cards, calendar, modals
│   │   ├── context/          # Auth, MealPlanner, Theme contexts
│   │   ├── pages/            # 22 route pages
│   │   └── services/         # API client & feature services
│   ├── .env.example
│   └── vercel.json           # /api/:path* proxy rewrite to backend
├── submission/               # FFT 2.0 5-slide HTML deck, exporter & PDF
├── supabase/migrations/      # 24 sequential SQL migrations (001 to 024)
├── DEPLOYMENT.md
├── README.md
└── package.json
```

---

## 11. Verified Test, Lint & Security Audit Summary

| Check | Exact Observed Output |
|---|---|
| Backend Tests (`cd backend && DEMO_MODE=true TZ=UTC npm test`) | `106` total tests: `105` pass, `1` fail (`tests/frictionlessConfirm.test.js:107` expected a pending occurrence after test 2 ran `confirm-all` without resetting demo state). All `4` new hardening tests in `preMidnightHardening.test.js` passed (MCP 6 tools + validation + timeout fallback, `ALLOW_GUEST_LOGIN=false`, worker idempotency, Gemini fenced JSON & hallucination fallback). |
| Frontend ESLint (`cd frontend && npm run lint`) | `0` errors, `5` warnings (pre-existing `react-refresh/only-export-components` notices) |
| Frontend Production Build (`cd frontend && npm run build`) | Clean build in `1.17s` (all chunks `< 500 kB`) |
| Live Health (`curl -sS https://swiggy-schedule.vercel.app/api/health`) | `{"status":"ok","service":"swiggy-scheduled-meals-backend","phase":7,"mode":"supabase","supabaseConfigured":true}` |
| Copy & Repo Hygiene | `0` em-dashes, `0` en-dashes, `0` legacy terminology strings, `0` `.DS_Store` files |

---

## 12. Local Setup, Environment Variables & Known Limitations

### Local Development
```bash
# 1. Backend
cd backend && npm install && npm start

# 2. Frontend (separate terminal)
cd frontend && npm install && npm run dev

# 3. Tests & Builds
cd backend && DEMO_MODE=true TZ=UTC npm test
cd frontend && npm run lint && npm run build
```

### Environment Variables (Placeholders Only)

**`backend/.env` (see [backend/.env.example](backend/.env.example)):**

| Variable | Example / Default | Purpose |
|---|---|---|
| `PORT` | `4000` | Local Express port |
| `NODE_ENV` | `development` | Environment mode |
| `TZ` | `UTC` | Keep deterministic server timezone |
| `FRONTEND_URL` | `http://localhost:5173` | Primary allowed frontend origin |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Exact CORS allowlist (no wildcards) |
| `DEMO_MODE` | `true` | Local demo JSON mode when Supabase is omitted |
| `ALLOW_GUEST_LOGIN` | `true` | Kill switch for guest access when `DEMO_MODE=false` (`false` disables) |
| `DEMO_TOKEN_SECRET` | `replace-with-strong-random-secret` | HMAC secret for signing guest tokens |
| `SUPABASE_URL` | `https://your-project-ref.supabase.co` | Supabase project URL |
| `SUPABASE_ANON_KEY` | `your-supabase-anon-key` | Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | `your-supabase-service-role-key` | Server-only service key |
| `GEMINI_API_KEY` | `your-gemini-api-key` | Server-only Gemini key |
| `GEMINI_MODEL` | `gemini-4-hydrogen` | Gemini model ID |
| `GEMINI_TIMEOUT_MS` | `8000` | Gemini request timeout |
| `SWIGGY_MCP_ENABLED` | `false` | `true` switches MCP from `SANDBOX` to `LIVE` |
| `SWIGGY_MCP_URL` | *(blank)* | Optional live MCP HTTP endpoint |
| `SWIGGY_MCP_TOKEN` | *(blank)* | Optional live MCP bearer token |
| `SWIGGY_MCP_TIMEOUT_MS` | `8000` | MCP live transport timeout |

**`frontend/.env` (see [frontend/.env.example](frontend/.env.example)):**
- `VITE_API_URL` (optional; defaults to same-origin `/api` proxy rewrite on Vercel)
- `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (public client keys for Supabase Auth)

### Database Setup
Run SQL migrations `001` through `024` sequentially inside the **Supabase SQL Editor** (including `023_explicit_table_grants.sql` and `024_worker_idempotency_claim.sql`).

### Known Limitations (Honest Disclosure)
- Swiggy Food MCP operates in simulated **`SANDBOX`** mode by default because live Swiggy ordering APIs are not publicly available; no real orders or payments are executed.
- On the live Vercel deployment (`DEMO_MODE=false`), `Rachit (Guest)` sessions start empty until the user creates schedules or groups.
- Free-tier Vercel serverless + remote Supabase introduce occasional cold-start latency.
- `backend/tests/frictionlessConfirm.test.js:107` currently fails when run directly after test 2 in the same file because test 2 executes `confirm-all` without resetting demo state.
- Business impact numbers and campus batch savings remain pilot hypotheses pending real-world rollout validation.

---

<p align="center">
  <b>Plan once. Confirm daily.</b>
</p>
