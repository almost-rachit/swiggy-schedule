# Deployment & Production Runbook — Swiggy Autopilot

> **Competition Compliance:** Keep private for **Swiggy Food for Thought 2.0** evaluation only. Do not publish or deploy public showcases without prior Swiggy approval.

Production deployment guide for the **Frontend (Vercel / static CDN)** and **Backend (Render Web Service + optional Background Worker)** with **Supabase PostgreSQL**.

---

## 1. Architecture Overview

- **Frontend:** React + Vite SPA (`frontend/dist`) served via Vercel (`frontend/vercel.json` handles SPA rewrites `/(.*) -> /index.html`). All non-entry routes are code-split via `React.lazy()` and vendor libraries (`react`, `@supabase/supabase-js`, `lucide-react`) are split into cached vendor chunks.
- **Backend API:** Node/Express (`backend/src/index.js`) with:
  - Phase 07 request correlation (`X-Request-Id`), standardized JSON error envelope, `/api/health` + `/api/health/ready`, and graceful `SIGINT`/`SIGTERM` shutdown.
  - Phase 08 security headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`, `Permissions-Policy`, `CORP: same-site`, `x-powered-by` disabled), strict CORS allowlist, rate limiting, ownership enforcement, and server-authoritative pricing.
  - Fail-fast `validateProductionEnv()` on startup when `NODE_ENV=production`.
- **Automation Worker:**
  - When `DEMO_MODE=true`: runs **in-process** inside the Web Service (`backend/src/index.js`). Attach a persistent disk for `backend/data/demo-db.json` and **do not** start a separate worker service (separate disks cannot share `demo-db.json`).
  - When `DEMO_MODE=false` (recommended for production): run API + optional dedicated worker (`npm run worker`) backed by shared Supabase PostgreSQL.

---

## 2. Environment Variables

Templates are provided in `backend/.env.example` and `frontend/.env.example`. **Never commit real secrets.**

### Backend (Required in Production)
| Variable | Purpose |
| --- | --- |
| `NODE_ENV=production` | Enables fail-fast env validation & hides dev stack traces |
| `PORT=4000` | HTTP listen port |
| `TZ=UTC` | Keeps container clock standardized; app derives `Asia/Kolkata` explicitly |
| `ALLOWED_ORIGINS` | Comma-separated exact HTTPS origins (e.g., `https://app.example.com`). **No `*` wildcard.** |
| `FRONTEND_URL` | Primary frontend origin fallback when `ALLOWED_ORIGINS` is unset |
| `DEMO_MODE` | `false` for Supabase production; `true` only for isolated single-instance demos |
| `DEMO_TOKEN_SECRET` | Required (`>= 16` chars, non-placeholder) when `DEMO_MODE=true` in production |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Required when `DEMO_MODE=false` (`SERVICE_ROLE_KEY` is backend-only) |

### Backend (Optional)
| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS` | AI meal selection (defaults cleanly to deterministic engine if unset/timed out; timeout must be `>= 500` ms) |
| `SWIGGY_MCP_ENABLED`, `SWIGGY_MCP_URL`, `SWIGGY_MCP_TOKEN`, `SWIGGY_MCP_TIMEOUT_MS` | Optional Live Swiggy Food MCP Streamable HTTP endpoint (defaults cleanly to deterministic JSON-RPC sandbox) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push pair (`VAPID_SUBJECT` must start with `mailto:` or `https://`). Must be set as a complete pair or omitted. |
| `RATE_LIMIT_*` | Tuning for auth, trigger, and general API buckets |
| `SUPABASE_DB_URL` | Optional connection string used by migration verification/apply CLI |

### Frontend (`frontend/.env.example`)
| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Backend API base URL ending with `/api` |
| `VITE_DEMO_MODE` | `false` for live Supabase auth; `true` for Demo Mode |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Required when `VITE_DEMO_MODE=false` (never place service role key in frontend) |

Validate backend config before deploying:
```bash
cd backend && NODE_ENV=production npm run check:prod-env
```

---

## 3. Build & Start Commands

### Timezone Note (`TZ=UTC` / IST)
All schedule dates, cutoff deadlines, calendar cells, and reminders are computed explicitly in `Asia/Kolkata` regardless of host OS timezone. Run production containers and backend tests with `TZ=UTC` to guard against accidental host-timezone coupling.

### Backend
```bash
cd backend
npm install
npm run db:verify-migrations
TZ=UTC npm test
NODE_ENV=production TZ=UTC npm start
```

### Frontend
```bash
cd frontend
npm install
npm run build
# Optional local production preview (proxies /api -> http://localhost:4000)
npm run preview
```

---

## 4. Supabase Remote Migration Runbook (`001`–`014`)

First, run the local static migration audit:
```bash
cd backend && npm run db:verify-migrations
# Expect: MIGRATIONS_OK
```

### Key Migrations (`009`–`014` — all idempotent)
- `009_preserve_confirmed_orders.sql` — Decouples confirmed orders from schedule deletes (`ON DELETE SET NULL` + snapshots, idempotent policy recreation).
- `010_phase3_scheduling_fields.sql` — Date bounds (`start_date`, `end_date`), `ai_budget`, `saved_dish_price`, `skipped_dates`.
- `011_phase5_ai_preferences.sql` — Expanded dietary types, `spice_level`, `liked_food_ids`/`disliked_food_ids`, `ai_reasoning`, `ai_source`.
- `012_phase6_automation_notifications.sql` — `app_notifications`, `notification_preferences`, `automation_logs`.
- `013_phase7_indexes_and_reliability.sql` — Composite hot-path indexes (`schedules`, `scheduled_orders`, `app_notifications`, `automation_logs`, `order_history`).
- `014_phase8_security_rls_and_audit.sql` — Enables Row Level Security (`auth.uid() = user_id`) on `app_notifications`, `notification_preferences`, and `automation_logs`.

### Apply Remotely (Execute Only Against Target Supabase Project)
Option A — Supabase CLI:
```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

Option B — Ordered `psql` apply (using `SUPABASE_DB_URL` from your secret manager):
```bash
for f in supabase/migrations/0*.sql; do
  echo "Applying $f"
  psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```

### Verify Applied RLS & Indexes
```sql
-- Confirm Phase 08 RLS is enabled
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('app_notifications', 'notification_preferences', 'automation_logs');

-- Confirm Phase 07 composite indexes exist
select indexname
from pg_indexes
where schemaname = 'public'
  and indexname like 'idx_%';
```

---

## 5. Security, CORS & Smoke Verification Checklist

1. **Liveness & Readiness:**
   ```bash
   curl -i https://<api-host>/api/health
   curl -i https://<api-host>/api/health/ready
   ```
   Confirm HTTP `200`, `x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy: strict-origin-when-cross-origin`, `cross-origin-resource-policy: same-site`, **no** `x-powered-by`, and **no** secrets or filesystem paths in JSON.
2. **Auth Enforcement:**
   ```bash
   curl -i https://<api-host>/api/schedules
   ```
   Confirm HTTP `401` with `{ error, code: "UNAUTHORIZED", requestId }`.
3. **CORS Enforcement:**
   ```bash
   curl -i -H "Origin: https://evil.example.com" https://<api-host>/api/health
   ```
   Confirm untrusted origin is rejected (`403 CORS_FORBIDDEN` or no wildcard `Access-Control-Allow-Origin`).
4. **Rate Limits:** Repeated auth or `/api/automation/run-now` bursts return `429 RATE_LIMIT_EXCEEDED` with `Retry-After`.
5. **Automated E2E Suite (Local / Staging Gate):**
   ```bash
   npm run test:e2e
   ```
6. **UI Smoke Checks:** Sign in, confirm Dashboard (`Your Meals`, `UpcomingMealHero`, collapsed `AutomationStatusSection`), verify `/confirmations` refresh (SPA rewrite), test `Swap Meal`, check `/history`, confirm AI & notification preferences persist across reload, and verify `0` browser console errors.

---

## 6. Rollback Procedure

1. **Frontend (Vercel):** Promote the previous green deployment in Vercel Deployments (`Instant Rollback`).
2. **Backend (Render):** Roll back to the previous deploy commit in Render (`Manual Deploy -> Rollback`). Keep `NODE_ENV=production` and confirm `/api/health/ready` returns `200`.
3. **Database (Supabase):** Migrations `009`–`014` are strictly additive/backward-compatible with earlier application releases. Do **not** drop user tables or `order_history` during rollback; instead roll back the application version and inspect `pg_stat_activity` / Render logs using `X-Request-Id`.
4. **Automation Incident:** If a worker tick misbehaves, pause the separate Render worker service (or disable external triggers) while keeping `/api/health` and read/confirm API routes serving.
