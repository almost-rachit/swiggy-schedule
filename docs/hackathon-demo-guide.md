# Swiggy Scheduled Meals — Hackathon Demo Guide
**Hackathon:** Swiggy Food for Thought 2.0  
**Value Proposition:** *"Plan your meals once. Enjoy convenient food ordering on the days you choose."*

---

## 1. Product Overview & Problem Statement
Hostel/PG students and busy working professionals who do not cook face daily meal-planning decision fatigue, limited time between classes or meetings, and repetitive manual ordering. Existing one-off advance ordering does not solve recurring weekday routines.

**Swiggy Scheduled Meals** lets users configure recurring lunch or dinner schedules on chosen weekdays, pick a fixed favourite dish or let Gemini AI recommend budget-aware meals from the verified catalogue, and retain full control via 30-minute pre-order confirmation and one-tap skipping.

## 2. Target Audience
- **Primary:** College students in hostels and PG accommodation (initial validation market).
- **Secondary:** Working professionals and independent residents who rely on external food.

## 3. Main Differentiator
- **Flexible Weekday Recurrence** (e.g., Tue & Thu only, not forced daily subscriptions).
- **Backend-Validated AI Meal Mode** (enforces total payable including delivery & platform fees, dietary rules, disliked items, and meal variety — never inventing dishes or prices).
- **Explicit Confirmation & Safe Fallback** (no silent substitutions, no automatic order placement without confirmation).

## 4. Implemented vs. Simulated Functionality
- **Implemented (Real):**
  - Recurring weekday schedule CRUD, timezone-aware (`Asia/Kolkata`) occurrence generation, and DB-level duplicate prevention (`Supabase PostgreSQL` + `Demo Mode`).
  - Gemini AI meal recommendation (`@google/genai`) with strict backend catalogue/budget/dietary validation and deterministic fallback.
  - Persistent notification state machine (`pending` / `sent` / `failed`), expiry handling, availability rechecks, explicit alternative approval, and concurrency-safe confirmation.
- **Simulated (Hackathon Prototype Scope):**
  - Restaurant & food catalogue is mock seed data (not live Swiggy inventory).
  - Order execution & `order_history` are simulated (`is_simulated: true`), with no real payment gateway or live delivery tracking.
  - Notifications update DB state & pull-based `/confirmations` UI (no live push/SMS/email).

## 5. Business Value Hypotheses (To Validate in Pilot)
- Higher repeat order frequency and retention among hostel/PG cohorts.
- Reduced drop-off from daily decision fatigue.
- Improved restaurant demand predictability for recurring lunch/dinner slots.
*(Note: Incremental GMV must be measured net of displaced manual orders.)*

## 6. Known Limitations
- Single-user/demo context (`x-user-id` / default profile) until Supabase Auth JWT login UI is wired.
- Pull-based confirmation UI rather than WebSocket/push notifications.
- Free-tier Gemini API rate limits (20 req/day) automatically fall back to the deterministic engine.

---

## 7. Complete 3-Minute Demo Script

- **[0:00 – 0:30] The Problem & Dashboard (`/`)**
  - Open the Dashboard (`/`). Explain how hostel students dislike mess food on specific days (e.g., Tue & Thu) and waste time re-ordering.
  - Point out Active Schedule cards, pause/resume controls, and the pending confirmations banner.

- **[0:30 – 1:15] Scenario A: Fixed Food Mode (`/fixed-food` → `/create-schedule`)**
  - Browse `/fixed-food`, show transparent item + delivery + ₹5 platform fee pricing, and select **Paneer Rice Bowl** (₹135 total).
  - On `/create-schedule`, select **Lunch**, **13:00**, **Tue & Thu**, and **Fixed Food Mode**. Save and show the generated `pending_confirmation` occurrences.

- **[1:15 – 2:10] Scenario B: AI Food Mode (`/ai-config`)**
  - Open `/ai-config`, set **₹150 Daily Total Budget**, **Veg**, cuisines **North Indian & South Indian**, and **High Variety**.
  - Click **Get AI Recommendation** to show a validated meal under ₹150 with itemized fees and explanation ("Why this meal was selected").
  - Lower the budget to **₹60** to demonstrate the **No Eligible Meal Found** safe fallback.

- **[2:10 – 3:00] Confirmation, Fallback & Order History (`/confirmations` → `/history`)**
  - Open `/confirmations`, review restaurant, dish, fees, estimated delivery time, and notification badge.
  - Click **Confirm Order (Simulated)** on one meal and **Skip Today** on another.
  - Open `/history` to show **Confirmed (Simulated)** and **Skipped** records with simulated spend summary.
