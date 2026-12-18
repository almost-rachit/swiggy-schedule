# Swiggy Scheduled Meals — Final Demo Script (3–5 Minutes)

**Hackathon:** Swiggy Food for Thought 2.0  
**Value Proposition:** *"Plan your meals once. Enjoy convenient food ordering on the days you choose."*

---

## 1. Problem Statement & Target Audience (0:00 – 0:45)
- **Problem:** Hostel and PG students—as well as busy working professionals who do not cook—face daily meal-planning decision fatigue, tight academic/work schedules, and repetitive manual ordering. Existing one-off advance ordering does not solve recurring weekday routines.
- **Target Audience:**
  - **Primary (Initial Validation Market):** Hostel and PG college students.
  - **Secondary:** Working professionals and independent residents who rely on restaurant food.

## 2. Product Solution & Differentiator (0:45 – 1:15)
- **Swiggy Scheduled Meals** combines flexible weekday scheduling (e.g., Tue & Thu only), **Fixed Food Mode** (repeat a favourite dish) or **AI Food Mode** (Gemini-powered, backend-validated recommendations within a total budget including fees), and a **30-minute pre-order confirmation** so nothing is ever ordered without user approval.

## 3. Fixed Food Mode Demonstration (1:15 – 2:10)
1. Start on **Overview** (`/`): Point out the **Swiggy Schedule** workspace, **Upcoming Meal Hero**, **7-Day Weekly Calendar** (`Asia/Kolkata`), and **Weekly Overview** right rail.
2. Open **Fixed Menu** (`/fixed-food`): Show transparent pricing (`Item + Delivery + ₹5 Platform Fee`) and unavailable item handling. Select **Paneer Rice Bowl** (`Hostel Bowl Co.`, ₹135 total).
3. On **My Schedule** (`/create-schedule`): Choose **Lunch**, **13:00**, **Tue & Thu**, and **Fixed Food Mode**. Click **Save Schedule**.
4. Return to **Overview** (`/`): Show the new schedule in **Active Plans**, the updated **Weekly Calendar** indicators, and **Upcoming Meals** in the right rail.
5. Demonstrate **Pause / Resume**, **Edit**, and **Delete** on the schedule card.

## 4. AI Food Mode Demonstration (2:10 – 3:05)
1. Open **Food Preferences** (`/ai-config`).
2. Set **Daily Total Budget** to **₹150** (including delivery & ₹5 platform fees), **Veg**, preferred cuisines **North Indian & South Indian**, and **High Variety**.
3. Click **Get AI Recommendation**: Show the validated dish, restaurant, itemized fee breakdown, and **"Why this meal was selected"** explanation.
4. *(Optional Fallback Demo)* Lower budget to **₹60** and click **Get AI Recommendation** to show the safe **"No Eligible Meal Found"** fallback (never inventing dishes or prices).
5. Save preferences and create an **AI Food Mode** schedule for **Mon & Wed** — show that generated occurrences remain in `pending_confirmation`.

## 5. Daily Confirmation Workflow & Simulated Order History (3:05 – 3:55)
1. Open **Confirmations** (`/confirmations`): Show the 30-minute reminder card with restaurant, dish, itemized fees, estimated delivery time, and `Simulated Order` badge.
2. Click **Confirm Order (Simulated)** on one occurrence and **Skip Today** on another (explaining that skipping never cancels future days, and no response expires safely).
3. Show how an unavailable item presents an alternative requiring explicit **Approve Alternative** (no silent substitution).
4. Open **Order History** (`/history`): Show **Confirmed (Simulated)** and **Skipped** records with simulated spend metrics.

## 6. Business Value Hypothesis & Closing Pitch (3:55 – 4:30)
- **Business Value Hypotheses (to validate in pilot):** Higher repeat engagement and retention among hostel/PG cohorts, reduced decision-fatigue drop-off, and better restaurant demand predictability for recurring meal slots (measuring incremental orders net of displaced manual orders).
- **Closing:** *"Swiggy Scheduled Meals turns daily food decision fatigue into a 10-second confirmation—giving students convenience and giving Swiggy predictable, recurring demand."*
