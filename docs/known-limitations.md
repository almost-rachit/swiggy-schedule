# Swiggy Scheduled Meals — Known Limitations

1. **Gemini Free-Tier Quota & Deterministic Fallback**
   - Live Gemini calls (`gemini-4-hydrogen` via `@google/genai`) are subject to Free Tier rate limits (observed `429 Rate limit exceeded: 20 requests per day`).
   - When quota is exhausted or the Gemini API is unavailable, `aiRecommendationService.js` automatically falls back to `deterministic_fallback`, which selects from the verified eligible catalogue using cuisine match and variety rules.

2. **Pull-Based Notifications (No Push Delivery)**
   - The background worker (`notificationService.js`) updates `notifications.status` (`pending` → `sent` / `failed`) in persistent storage and expires missed confirmation windows.
   - Users view reminders via the `/confirmations` page and navbar badge (`GET /api/confirmations` / `GET /api/notifications`). Real-time WebSocket/SSE push, mobile push, email, and SMS delivery are **not implemented**.

3. **Simulated Order Execution (No Real Swiggy Integration)**
   - Restaurant and food item data comes from mock seed data (`001_sample_data.sql` / `demoSeed.js`), not live Swiggy inventory.
   - Order confirmations record `is_simulated: true` in `scheduled_orders` and `order_history`. No real payment gateway, restaurant POS dispatch, or live delivery tracking is connected.

4. **Authentication & RLS Production Limitations**
   - Multi-user Supabase Auth JWT verification is not yet wired to API routes.
   - Backend routes currently use the Supabase `service_role` client (`getSupabaseClient()`) and resolve `userId` from `x-user-id` or a default demo profile. While PostgreSQL RLS policies exist in `001_initial_schema.sql` and `004_notifications_and_execution.sql` (and block unauthenticated anon queries), **do not treat this prototype as production-secure for multi-user deployment** until JWT verification and user-scoped RLS clients are implemented.

5. **Visual QA & Automated Screenshots**
   - Automated Chrome DevTools inspection and screenshot capture were blocked by macOS `EPERM` reading `/Users/lakhyajeetmohanty/Library/Application Support/Google/Chrome/DevToolsActivePort`.
   - Responsive layouts (`1440px`, `1024px`, `390px`) were verified at the CSS/build level; manual visual verification in Chrome is required before final presentation.
