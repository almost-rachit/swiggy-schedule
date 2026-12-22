# Swiggy Schedule

Stop the daily "what should we eat today?" loop. **Swiggy Schedule** lets you set recurring meals once, coordinate group orders with exact rupee splits, and let grounded AI pick dishes that actually fit your budget and taste.

**[Live App](https://swiggy-schedule-frontend.vercel.app)** · **[Backend Health](https://swiggy-schedule.vercel.app/api/health)** · **[GitHub Repo](https://github.com/almost-rachit/swiggy-schedule)** · **[Business Case PDF](submission/FFT2_Business_Case.pdf)**

> **Quickest way to try it:** Click **Continue as guest** on the login page to jump straight in as `Rachit (Guest)` (no signup needed), or create your own account with email and password. `Partner Portal` and `Swiggy Impact & MCP` live inside the `Hidden` dropdown at the bottom of the sidebar.

![Swiggy Schedule Dashboard](docs/screenshots/dashboard-live.png)

---

## What It Does

### Recurring Meal Schedules (Fixed & AI Mode)
Set lunch or dinner once for the week, pick days and IST delivery times, and see your weekly and monthly cost before saving. Pause, resume, or skip individual days anytime, with automatic holiday and conflict warnings built in.

![Schedule Builder](docs/screenshots/schedule-builder-live.png)

### Group Meals & Exact-Rupee Bill Splitting
Order together from one restaurant, invite friends, toggle between recurring **Schedule** and instant **Order now**, and split the bill automatically down to the exact rupee with a 1-tap WhatsApp summary copy.

![Group Meals and Bill Splitting](docs/screenshots/group-meals-live.png)

### Exam & Late-Night Mode
Built for long nights and tight schedules. Pick from quick preset slots (`Before 9 AM Revision`, `4:30 PM Study Break`, `11:30 PM Late-Night Fuel`, `1:00 AM All-Nighter`), toggle **Exam-Week Mode**, and switch between **Schedule** and **Order now**.

![Exam and Late-Night Mode](docs/screenshots/exam-latenight-live.png)

### Smart Discovery, Nutrition Macros & Budget Controls
Filter dishes by diet, spice level, and price cap. Tap any dish's macro pill (`kcal · P · C · F`) for an inline breakdown, split your monthly budget across Breakfast, Lunch, Snacks, and Dinner, and review past deliveries inside **Confirmations & Order History**.

![Fixed Menu and Macro Popover](docs/screenshots/discover-macros-live.png)

![Food Budget and Meal-Slot Split](docs/screenshots/budget-and-prefs.png)

### Swiggy Food MCP (Sandbox) & Partner Portal
Tucked under **Hidden** in the sidebar, this view shows how scheduled meals hand off to all 6 Swiggy Food MCP tools (`swiggy_get_saved_addresses`, `swiggy_search_menu`, `swiggy_verify_item`, `swiggy_create_cart`, `swiggy_report_demand_adjustment`, `swiggy_track_order`). A clear **`SANDBOX MODE`** badge and disclaimer keep simulated tool outputs visibly separate from live orders.

![Swiggy Impact and MCP Sandbox](docs/screenshots/mcp-sandbox-live.png)

### Built for Mobile Too
Responsive layout with a compact sticky top bar and 4-tab bottom navigation (`Home`, `Schedule`, `Orders`, `Profile`).

<p align="center">
  <img src="docs/screenshots/mobile-app-live.png" alt="Swiggy Schedule Mobile App" width="280" />
</p>

---

## How It Works Under the Hood

```mermaid
flowchart LR
    B["Browser (React + Vite)"] -->|"/api/* same-origin proxy"| BE["Express Serverless API<br/>(Vercel)"]
    BE --> DB["Supabase<br/>(Auth + Postgres + RLS)"]
    BE --> AI["Gemini AI<br/>(Catalogue-Grounded)"]
    BE --> MCP["Swiggy Food MCP Adapter<br/>(Sandbox / Live)"]
```

```mermaid
flowchart TD
    S["Create Recurring Schedule"] --> G["Gemini Suggests Dish"]
    G --> V{"Matches Real Catalogue,<br/>Diet & Budget?"}
    V -->|Yes| C["Verified Pick"]
    V -->|No / Timeout| F["Deterministic Catalogue Fallback"]
    C --> J["Atomic DB Job Claim<br/>(Idempotency Key)"]
    F --> J
    J --> M["MCP Sandbox Cart Handoff<br/>& Confirmation Alert"]
```

- **Auth & Data Isolation:** Real accounts authenticate via Supabase JWT with Postgres Row Level Security and explicit table grants. Guest mode uses stateless HMAC tokens (`ALLOW_GUEST_LOGIN` toggleable) completely isolated from real accounts.
- **Grounded AI (No Hallucinated Menus):** Every Gemini pick is checked against the real dish catalogue, server price, and budget cap before reaching the UI, falling back cleanly to catalogue scoring if the API times out or returns bad JSON.
- **Double-Order Protection:** Database-level atomic job claiming and idempotency keys (`024_worker_idempotency_claim.sql`) prevent duplicate orders or duplicate notifications on serverless retries.
- **Honest MCP Sandbox:** Input validation, `8s` transport timeouts, and structured JSON logging cover all 6 MCP tools, clearly badged as simulated sandbox data since public live Swiggy ordering APIs are not open.

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS, Lucide icons, custom Savor theme (light & dark mode)
- **Backend:** Node.js, Express serverless (`backend/api/index.js`), rate limiting, CORS allowlist, structured logging
- **Database & Auth:** Supabase PostgreSQL (24 migrations with RLS, explicit table grants, and atomic claim RPC)
- **AI & Deployment:** Google Gemini API (with deterministic fallback), split Vercel hosting with `/api/:path*` proxy rewrite

---

## Run Locally

1. **Clone and copy env templates:**
   ```bash
   git clone https://github.com/almost-rachit/swiggy-schedule.git
   cd swiggy-schedule
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
   See `backend/.env.example` and `frontend/.env.example` for the full list of variables (set `DEMO_MODE=true` to run locally without Supabase credentials).

2. **Start the backend:**
   ```bash
   cd backend && npm install && npm start
   ```

3. **Start the frontend (new terminal):**
   ```bash
   cd frontend && npm install && npm run dev
   ```

**Tests:** `cd backend && DEMO_MODE=true TZ=UTC npm test` (currently `105/106` passing; includes MCP, guest kill-switch, worker idempotency, and Gemini grounding tests).

---

*Prototype note: Swiggy Food MCP runs in `SANDBOX` mode by default. Simulated cart staging and order tracking do not place live orders or charge real payments.*
