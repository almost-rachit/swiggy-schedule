-- Migration 014: Phase 08 Security, Row Level Security (RLS) & Audit Hardening
-- Enables RLS on Phase 06 user-scoped and automation log tables with strict owner policies.

alter table public.app_notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.automation_logs enable row level security;

-- app_notifications: users can read, mark read, and dismiss only their own notifications
drop policy if exists "App notifications: select own" on public.app_notifications;
create policy "App notifications: select own" on public.app_notifications
  for select using (auth.uid() = user_id);

drop policy if exists "App notifications: update own" on public.app_notifications;
create policy "App notifications: update own" on public.app_notifications
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "App notifications: delete own" on public.app_notifications;
create policy "App notifications: delete own" on public.app_notifications
  for delete using (auth.uid() = user_id);

-- notification_preferences: users can manage only their own preferences
drop policy if exists "Notification preferences: manage own" on public.notification_preferences;
create policy "Notification preferences: manage own" on public.notification_preferences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- automation_logs: users can read only their own log entries; inserts handled by service role
drop policy if exists "Automation logs: select own" on public.automation_logs;
create policy "Automation logs: select own" on public.automation_logs
  for select using (auth.uid() = user_id);
