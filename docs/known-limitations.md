# Swiggy Scheduled Meals — Known Limitations

1. **Gemini Free-Tier Quota & Deterministic Fallback**
   - Live Gemini calls (`gemini-4-hydrogen` via `@google/genai`) are subject to Free Tier rate limits (observed `429 Rate limit exceeded: 20 requests per day`).
   - When quota is exhausted or the Gemini API is unavailable, `aiRecommendationService.js` automatically falls back to `deterministic_fallback`, which selects from the verified eligible catalogue using cuisine match and variety rules.

2. **Pull-Based Notifications (No Push Delivery)**
   - The background worker (`notificationService.js`) updates `notifications.status` (`pending` → `sent` / `failed`) in persistent storage and expires missed confirmation windows.
   - Users view reminders via the `/confirmations` page and navbar badge (`GET /api/confirmations` / `GET /api/notifications`). Real-time WebSocket/SSE push, mobile push, email, and SMS delivery are **not implemented**.

3. **Simulated Order Execution (Sandboxed Swiggy MCP Handoff)**
   - Restaurant and food item data comes from deterministic sandbox catalog data (`001_sample_data.sql` / `demoSeed.js`) via the `swiggyMcpService` JSON-RPC adapter (or a live remote `SWIGGY_MCP_URL` endpoint when configured).
   - Order confirmations stage a consent-first `cart_snapshot` (`CART_READY_SIMULATED`) and record `is_simulated: true` in `scheduled_orders` and `order_history`. No real payment gateway or live rider dispatch is triggered.

4. **Authentication & RLS Hardening**
   - Bearer JWT verification (Demo HMAC tokens and Supabase JWT) and PostgreSQL RLS policies (`001`–`015`) enforce strict user ownership (`req.user.id`).

5. **Automated Browser Verification**
   - End-to-end Playwright suite (`npm run test:e2e`) and multi-breakpoint visual QA verify desktop (`1440px`), laptop (`1280px`), tablet (`768px`), and mobile (`375px`) flows locally without modifying host browser binaries.
