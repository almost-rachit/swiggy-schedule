# Deployment Guide — Swiggy Scheduled Meals

This guide covers deploying the **Frontend (Vercel)** and **Backend (Render)** with `DEMO_MODE=true` (or switching later to `DEMO_MODE=false` with Supabase).

---

## 1. Architecture & Storage Note (`DEMO_MODE=true`)

- In `DEMO_MODE=true`, state is stored in `backend/data/demo-db.json`.
- **Important:** Separate Render services (Web Service + Background Worker) have **isolated filesystems** and **cannot share** `demo-db.json`.
- `backend/src/index.js` already starts the automation worker (`startAutomationWorker(30000)`) inside the Web Service process when `NODE_ENV !== 'test'`.
- **For `DEMO_MODE=true`:** Deploy **only** the Render Web Service (`npm start`) and attach a Persistent Disk (on a paid Render plan) mounted at `backend/data` if you want demo data to survive restarts/redeploys. Do **not** run a separate Render Background Worker in `DEMO_MODE=true`.
- **For separate Render Web Service + Background Worker (`npm run worker`):** Set `DEMO_MODE=false` on both services so both share Supabase PostgreSQL (with Migrations `001`–`008` applied).

---

## 2. Backend Deployment (Render Web Service)

- **Root Directory:** `backend`
- **Runtime:** Node
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Optional Persistent Disk (Paid Render Plan):** Mount Path `/opt/render/project/src/backend/data`

### Required Backend Environment Variables (set in Render Dashboard)
- `NODE_ENV=production`
- `PORT=4000`
- `DEMO_MODE=true`
- `FRONTEND_URL=https://<your-vercel-domain>.vercel.app`
- `VAPID_PUBLIC_KEY` (generated via `npx web-push generate-vapid-keys`)
- `VAPID_PRIVATE_KEY` (**backend only — never expose to frontend**)
- `VAPID_SUBJECT=mailto:demo@swiggy-scheduled.local`
- `GEMINI_API_KEY` *(optional; falls back deterministically if omitted or quota-limited)*
- `GEMINI_MODEL=gemini-4-hydrogen`
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` *(only needed when `DEMO_MODE=false`)*

---

## 3. Frontend Deployment (Vercel)

- **Root Directory:** `frontend`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Routing:** Configured in `frontend/vercel.json` (`/(.*) -> /index.html`)

### Required Frontend Environment Variables (set in Vercel Dashboard)
- `VITE_API_BASE_URL=https://<your-render-api>.onrender.com/api`
- `VITE_DEMO_MODE=true`
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` *(only needed when `VITE_DEMO_MODE=false`)*

---

## 4. Post-Deployment Smoke Checks
1. `GET https://<your-render-api>.onrender.com/api/health` returns `200` (`status: "ok"`).
2. Open `https://<your-vercel-domain>.vercel.app`, click **Continue as Demo Student**, and confirm `/confirmations` refresh works (SPA rewrite).
3. Verify browser console has no CORS errors (`FRONTEND_URL` matches exact Vercel origin).
4. Enable Web Push in the navbar notification bell dropdown and verify `sw.js` registers over HTTPS.
