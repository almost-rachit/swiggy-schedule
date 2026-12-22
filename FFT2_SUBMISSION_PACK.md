# Swiggy Food for Thought 2.0 — Final Submission Pack

> **Compliance Notice:** Private competition prototype prepared exclusively for **Swiggy Food for Thought 2.0**. Do **not** publish screenshots, videos, repositories, or hosted links publicly without prior written approval from Swiggy.

---

## Part A — 5-Slide Business Case Blueprint (70% Judging Weight)

### Slide 1: Campus Insight & Primary Research Summary

**Core Insight:** Indian college students do not suffer from a lack of food options—they suffer from **decision fatigue, messy-schedule unpredictability, and small-ticket delivery-fee friction** between lectures and late-night study sessions.

#### Campus Primary Research (Fill Before Export)

> [!IMPORTANT]
> Replace bracketed `[...]` placeholders below with your team's actual campus survey & interview dataset before converting to slides. Never submit unverified numbers.

| Segment / Question | Poll Sample (`N = [__]` Students) | Illustrative Pattern to Validate |
| --- | --- | --- |
| Respondent Mix (Hostelers / PG / Day Scholars) | `[__]%` Hostel · `[__]%` PG · `[__]%` Day | Hostelers drive highest dinner/mess-skip frequency |
| How often do you skip mess food per week? | `[__]` meals/week median | Peaks Tue/Thu lunch & Sat dinner |
| Main friction on Swiggy for ₹100–₹140 daily meals | `[__]%` cite delivery + platform fees (`₹20–₹25`) | Fee adds `+18%` to a `₹115` bowl |
| Biggest trigger for ordering outside mess | `[__]%` back-to-back labs / `[__]%` late-night study | Time-starved decision paralysis at `12:45` & `21:15 IST` |
| Would you opt into batch gate delivery for `₹0` fee? | `[__]%` say Yes (`5–10 min` hostel-gate drop window) | High willingness when delivery fee drops to `₹0` |

**Qualitative Quotes Placeholder (from campus interviews):**
- *"[Insert student quote on rushing out of 12 PM lecture / missing lunch cutoff]."* — `[Year, Branch, Hostel]`
- *"[Insert student quote on paying ₹20 delivery fee repeatedly for ₹110–₹130 combos]."* — `[Year, Hostel]`

---

### Slide 2: Proposed Solution — Swiggy Schedule (Powered by Swiggy Food MCP)

**One-Line Pitch:** A **consent-first recurring meal scheduler** inside Swiggy that learns campus routines, batches hostel-gate deliveries for **`₹0` Student Rewards**, and stages verified carts via **Swiggy Food MCP**—never auto-charging without a 1-tap yes.

| Student Pain Point | How Swiggy Schedule Solves It | Live Feature in Prototype |
| --- | --- | --- |
| Daily decision fatigue (`"Kya mangwaun?"`) | 1-tap routine presets (`Weekday Class Lunch`, `Hostel Mess-Skip`, `Late-Night Study`, `Exam Week Autopilot`) | `/create-schedule` + AI Variety Rotation |
| Fear of auto-ordering when mess plan changes | **Consent-first autopilot:** 30-min pre-meal nudge + Tinder-style swipe right (`Confirm`) / left (`Skip`) | `/` Hero Deck + `/confirmations` |
| `₹15–₹25` delivery fees on student-budget bowls | **Campus Batch Delivery (`₹0` fee via Swiggy Student Rewards)** grouped by hostel/library drop points | `Campus Batch` toggle + Savings counter |
| Menu stockouts / sudden price hikes | Real-time JSON-RPC **Swiggy Food MCP** verification + instant photo-first `Swap dish` | `swiggyMcpService` + MCP Trace Drawer |

---

### Slide 3: Multi-Stakeholder Value Flywheel

```mermaid
flowchart LR
  S["Students (Hostel & PG)"] -->|"Batch meals & confirm by cutoff (-30m)"| K["Partner Kitchens"]
  K -->|"Prep 60m ahead + predictable ticket volume"| R["Delivery Partners"]
  R -->|"1-trip batched Hostel Gate drops (zero stairs wait)"| S
```

| Stakeholder | Before Swiggy Schedule | With Swiggy Schedule + Campus Batching |
| --- | --- | --- |
| **1. Students** | Impulse-decide at peak hunger (`13:15 IST`), pay full delivery on ₹115 bowls, sometimes skip meals during labs/exams. | Set semester routine once; 1 swipe confirms or swaps; **save ₹15/meal** (`₹45–₹105/wk`) via Student Rewards. |
| **2. Campus Kitchen Partners** | Chaotic 12:45–13:30 IST rush spikes cause longer prep times and stockouts on high-margin budget bowls/thalis. | **Pre-confirmed demand signals** (`prepare_at -60m`) allow batch prep of popular bowls, lifting kitchen throughput & cutting food waste. |
| **3. Delivery Partners** | Low-ticket single orders with scattered hostel gate waits erode drops/hour. | **1 rider trip = 4–6 confirmed orders** to a single drop zone (`Hostel Block B · Campus Gate`), cutting wait time and boosting rider earnings/hour. |

---

### Slide 4: Business Impact & Unit Economics Model

> [!NOTE]
> Metrics below present an **explicitly labeled pilot financial model** (`[Assumed]` baseline ranges) designed to plug directly into your team's slide deck alongside real primary survey inputs.

| Metric | Single Ad-Hoc Student Order `[Baseline Assumed]` | Campus Batch Scheduled Order `[Target Model]` | Ecosystem Lever |
| --- | --- | --- | --- |
| Typical Meal Item Value (AOV) | `₹115–₹130` | `₹115–₹145` | Higher meal consistency (`3–5x/week`) |
| Delivery Fee Paid by Student | `₹15` | **`₹0`** (Student Rewards Perk) | Subsidized by multi-order batch density |
| Delivery Cost per Order (Swiggy) | `~₹28–₹35` (1 drop/trip) | `~₹10–₹14` (`3–5` drops/Hostel Gate trip) | **~55–65% rider cost reduction per order** |
| Scheduled Habit Retention (Monthly) | `[Insert Retention % Baseline]` | **Higher repeat lock-in** (`[+X pp Assumed]`) | Eliminates competing mess-skip drop-off |
| Student Rewards Cross-Sell | Occasional discount hunter | Anchor habit benefit driving **Student Rewards** activation | Increases weekly order Share-of-Wallet |

**Why Swiggy Wins Structurally:** Batching `3+` confirmed scheduled meals per hostel gate compresses fulfillment cost enough to fund **`₹0` Student Rewards delivery profitably**, turning low-frequency budget orders into high-retention weekly habits.

---

### Slide 5: Execution & 8-Week Campus Pilot Plan

| Phase | Timeline | Focus & Actions | Exit / Success Criteria |
| --- | --- | --- | --- |
| **1. Kitchen & MCP Wiring** | Weeks 1–2 | Integrate top 8–10 high-velocity kitchens near 1–2 flagship Tier-1 campuses using **Swiggy Food MCP** (`search_menu`, `verify_item`, `create_cart`, `get_saved_addresses`). | `< 1.5%` stockout at confirmation; verified campus drop-zone mapping |
| **2. Closed Hostel Beta** | Weeks 3–4 | Invite `300–500` Student Rewards members in 2 hostel blocks with 12:30 PM Lunch & 9:15 PM Study batch slots. | `>= 65%` confirmation rate on scheduled occurrences; `< 2 min` gate drop turnaround |
| **3. AI Variety & Habit Loop** | Weeks 5–6 | Enable diet/spice/budget AI rotation + mess-skip calendar sync & post-midterm holiday alerts. | `>= 3.2` confirmed meals/active student/week; zero unintended charges |
| **4. Scale Readiness** | Weeks 7–8 | Expand to PG clusters + academic hubs across top 15 college towns ahead of next semester start. | Positive contribution margin per batched trip vs single-order control cohort |

---

## Part B — 2.5-Minute Prototype Video Walkthrough Script (30% Judging Weight)

**Recording Setup Before Hitting Record:**
- Resolution: `1440x900` crisp desktop Chrome window (`100%` zoom, Light Mode default, optional 3s Dark Mode peek in Settings).
- Fresh Reset (so Home Hero card stack has 3–4 rich actionable meals & zero duplicate entries):
  1. Stop backend, delete `backend/data/demo-db.json`, restart backend (`PORT=4000 DEMO_MODE=true node src/index.js`) and frontend.
  2. Clear browser `localStorage` once to start cleanly on `/welcome`.

| Timestamp | Screen / Action | Exact Narration Cue |
| --- | --- | --- |
| **0:00 – 0:20** | `/welcome` Hero + Interactive Preview Card | *"College students skip mess food 2–4 times a week, get stuck deciding what to eat between classes, and end up paying steep delivery fees on ₹115 bowls. Meet **Swiggy Schedule**—built for Indian hostel and campus routines. Notice the interactive live preview: one tap to confirm or swap—zero auto-ordering without explicit student consent."* |
| **0:20 – 0:50** | Click `Start planning meals` -> Home Dashboard (`/`) + **Your Meals Swipe Stack** | *"Inside Home, students see their stacked **Your Meals** queue in Asia/Kolkata IST. We have both class-break lunches and late-night study dinners queued up—already flagged with **Campus Batch · ₹0 delivery** via **Swiggy Student Rewards**. Let's swipe right to confirm today's lunch—[drag right or click Confirm]—smooth fly-out celebration, backed by verified stock & price checks."* |
| **0:50 – 1:15** | Click `Calendar` shortcut in Top Bar -> Smooth scroll to `#meal-calendar` -> Click `New Schedule` (`/create-schedule`) | *"With one tap on the Top Bar Calendar shortcut, students inspect their entire Week or Month schedule including Indian holidays. Creating a new habit takes 10 seconds with **1-Tap College Presets**—let's tap **Late-Night Study**. Notice our smart conflict engine avoids overlap automatically, turns on **Campus Batch Delivery (₹0 delivery)**, and updates Live Schedule Preview savings instantly. Click **Save Schedule**."* |
| **1:15 – 1:40** | Visit `/confirmations` -> Click **Swap dish** -> Then `/history` | *"On **Confirmations**, AI meals never repeat blindly—clicking **Swap dish** opens photo-first alternatives within your `₹145` cap, filtered strictly by your Veg/Spice preferences. Over on **Order History**, students track total spend and cumulative **Student Rewards delivery savings**."* |
| **1:40 – 2:00** | Scroll to Footer -> Click **`Swiggy MCP · Connected`** -> **Swiggy MCP Live Activity Drawer** | *"Under the hood, this isn't hardcoded static UI. Opening the **Swiggy Food MCP** inspector in the footer shows live Model Context Protocol JSON-RPC 2.0 traces from our session—calling `swiggy_search_menu`, `swiggy_verify_item`, `swiggy_get_saved_addresses` for hostel gates, and consent-first `swiggy_create_cart` handoffs with sub-50ms latency."* |
| **2:00 – 2:30** | Quick return to Overview (optionally toggle Dark Mode pill or point to Weekly Overview card) | *"By shifting chaotic impulse lunch orders into scheduled hostel-gate batches, Students save on delivery, Partner Kitchens prep 60 minutes ahead, and Riders complete multi-order gate drops in one trip—turning daily campus hunger into Swiggy's stickiest Student Rewards habit. Thank you!"* |

---

## Part C — Submission Day Checklist & Compliance Rules

- [ ] **Compliance Check:** Verify zero public GitHub URLs, hosted deployment URLs, or personal laptop paths exist in slides, video description, or shared docs; mark deck/video access **Restricted / Competition Only** unless Swiggy approves otherwise.
- [ ] **Primary Research Plugged In:** Replace every `[__]` placeholder in Slide 1 & Slide 4 with your team's real campus survey results & transparent baseline notes.
- [ ] **Clean Demo DB Reset:** Reset `backend/data/demo-db.json` right before recording so the Hero card stack has clean conflict-free upcoming meals (`Hostel Paneer Rice Lunch`, `Late Study Campus Dinner`, `Budget Veg AI Lunch`).
- [ ] **Verified Quality Gates:**
  - `cd frontend && npm run lint` (`0` errors)
  - `cd frontend && npm run build` (`0` `> 500 kB` chunk warnings)
  - `cd backend && TZ=UTC npm test` (`100%` pass)
  - `cd backend && npm run db:verify-migrations` (`MIGRATIONS_OK`)
  - `npm run test:e2e` (two consecutive green runs, `0` console/image errors)
- [ ] **Video File Spec:** Export MP4 (`1080p`, clear voiceover, length between `2:00` and `2:45`, captions/highlights readable on fullscreen).
