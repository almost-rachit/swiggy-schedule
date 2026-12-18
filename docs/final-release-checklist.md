# Swiggy Scheduled Meals — Final Release & Demo Checklist

> **WARNING: DO NOT DEPLOY TO PUBLIC PRODUCTION.**  
> This prototype lacks verified Supabase Auth JWT enforcement on API routes and uses simulated order execution. Keep for local/controlled hackathon demonstration only.

---

## 1. Environment Setup
- **Backend (`backend/.env`):** Verify from [backend/.env.example](file:///Users/lakhyajeetmohanty/Antigravity%20/swiigy/backend/.env.example):
  - `PORT=4000`
  - `NODE_ENV=development`
  - `FRONTEND_URL=http://localhost:5173`
  - `DEMO_MODE=true` (set `false` only when testing live Supabase)
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (when `DEMO_MODE=false`)
  - `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-4-hydrogen`
- **Frontend (`frontend/.env`):** Verify from [frontend/.env.example](file:///Users/lakhyajeetmohanty/Antigravity%20/swiigy/frontend/.env.example):
  - `VITE_API_BASE_URL=http://localhost:4000/api`
  - `VITE_DEMO_MODE=true`
- Ensure `.env` files remain excluded by [.gitignore](file:///Users/lakhyajeetmohanty/Antigravity%20/swiigy/.gitignore).

## 2. Database Migrations (When Using Supabase)
Run in Supabase SQL Editor in order:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_schedule_title_and_indexes.sql`
3. `supabase/migrations/003_ai_recommendation_fields.sql`
4. `supabase/migrations/004_notifications_and_execution.sql`
5. `supabase/seed/001_sample_data.sql`

## 3. Startup Commands
- **Backend:**
  ```bash
  cd backend && npm install && npm start
  ```
- **Frontend:**
  ```bash
  cd frontend && npm install && npm run dev
  ```

## 4. Pre-Demo Health Checks
1. `curl -s http://localhost:4000/api/health` → expect `HTTP 200` with `"status":"ok"`.
2. `curl -s http://localhost:4000/api/schedules` → expect `HTTP 200` with JSON `schedules` array.
3. Open `http://localhost:5173` → confirm Overview, Weekly Calendar, Right Rail, and all 6 routes load with zero console errors.

## 5. Safe Demo Reset Procedure (Demo Mode Only)
To reset local demo state to clean seed data **without touching production Supabase**:
1. Ensure `DEMO_MODE=true` in `backend/.env`.
2. Stop the backend server.
3. Remove `backend/data/demo-db.json` (`rm -f backend/data/demo-db.json`).
4. Restart `cd backend && npm start` — `demo-db.json` reinitializes automatically with the 2 sample schedules and fresh catalogue.

## 6. Troubleshooting
- **"Could not load schedules — Failed to fetch":** Confirm backend is running on port `4000` (`lsof -nP -iTCP:4000 -sTCP:LISTEN`) and `VITE_API_BASE_URL=http://localhost:4000/api`.
- **Gemini 429 Rate Limit:** Expected on Free Tier after 20 req/day; backend automatically uses `deterministic_fallback` so the demo continues smoothly.
- **Visual / Responsive Check (Manual):** Open `http://localhost:5173` in Chrome DevTools (`Cmd+Opt+I` → Toggle Device Toolbar) and inspect `1440px` (3-column), `1024px` (2-column, right rail hidden), and `390px` (mobile topbar + bottom nav, zero horizontal overflow).
