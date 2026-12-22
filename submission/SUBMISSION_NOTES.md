# Swiggy Schedule: Food for Thought 2.0 Submission Notes

## What Is Wired vs. Simulated (3 Sentences)
All 22 SQL migrations with Row-Level Security (RLS) are written, verified, and ready for Supabase Postgres, while this local walkthrough runs in non-destructive Demo Mode so judges can test immediately without remote credentials. All 6 Swiggy MCP tools (`swiggy_get_saved_addresses`, `swiggy_search_menu`, `swiggy_verify_item`, `swiggy_create_cart`, `swiggy_report_demand_adjustment`, and `swiggy_track_order`) are wired behind a live HTTP adapter that gracefully falls back to a local campus sandbox when `SWIGGY_MCP_URL` is unset. Checkout, payment, and delivery tracking run in a non-charging demo flow so zero real money is billed during review.

## Verified Campus Poll Summary (n = 15 Students)
- Sample size: `n = 15` students
- Order-in / mess-skip frequency: `47%` order `4+ times/week` (`60%` order `2+ times/week`)
- Biggest annoyance: `73%` cite decision fatigue or delivery fees
- Openness to pre-scheduling with ₹0 batch delivery: `100%` open (`53%` yes definitely, `47%` maybe within budget)
- Confirm-before-order safety preference: `87%` want confirmation before any order is placed
- Meal budget split: `33%` under ₹120, `13%+` ₹120 to ₹160, `27%+` ₹160 to ₹220 (note: 4 PDF-dropped checkboxes)
- Quotes:
  - "Food must be delivered within the given time."
  - "Affordable campus delivery is a must so we don't have to leave campus every time we're hungry."

## 90 to 150 Second Walkthrough Beats
1. **0:00 to 0:18 · Welcome & Campus Insight (`/welcome`):** Share the verified `n = 15` poll insight (`73%` decision/fee pain, `100%` open to ₹0 batch pre-scheduling, `87%` confirm-before-order) and student quote.
2. **0:18 to 0:42 · Today's Meal & Deadline (`/`):** Show the Hero meal card, rating/ETA/macros, inline affordability comparison (`vs ₹210 avg Swiggy order`), safety guarantee (`Nothing is ordered until you confirm`), and `Meals Lined Up` (`waiting + confirmed`).
3. **0:42 to 1:00 · Confirm to Live Tracker (`/` to `/confirmations`):** Confirm a meal via Swiggy MCP to surface the 4-step Live Order Tracker, then briefly show Orders history and transparent refund rules.
4. **1:00 to 1:18 · Quick Mobile View (`375x812`):** Show the 4-tab mobile bottom nav (`Home`, `Schedule`, `Orders`, `Profile`) and scrollable pill bars reaching every Desktop destination.
5. **1:18 to 1:40 · Budget, Groups & Wastage (`/budget`, `/groups`, `/calendar`):** Show daily/weekly/monthly caps with 4-slot distribution, single-restaurant roommate split math, and date-range pause for breaks.
6. **1:40 to 2:00 · Swiggy Impact & MCP (`/impact`):** Highlight `1.8x to 4.2x orders/wk`, `₹40 to ₹13 rider cost/drop`, interactive campus volume slider, and all 6 live Swiggy MCP tools with session traces.

*(Keep team name and leader email aligned with your competition registration.)*

## Final Pre-Submission Checklist
- [ ] Repo visibility confirmed **Private** (`https://github.com/almost-rachit/swiggy-schedule.git`).
- [ ] Zero `.env` files, tokens, or temporary artifacts tracked or staged.
- [ ] Every link pasted into the submission portal opens cleanly in an incognito window.
- [ ] Backup screen recording saved alongside `submission/FFT2_Business_Case.pdf`.
