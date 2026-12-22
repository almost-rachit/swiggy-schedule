-- 023_explicit_table_grants.sql
-- explicit least-privilege grants across all public schema tables & sequences

grant usage on schema public to anon, authenticated, service_role;

-- public read-only catalog tables
grant select on table public.restaurants to anon, authenticated;
grant select on table public.food_items to anon, authenticated;

-- user-scoped tables (protected by existing RLS policies)
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.food_preferences to authenticated;
grant select, insert, update, delete on table public.schedules to authenticated;
grant select, insert, update, delete on table public.schedule_days to authenticated;
grant select, insert, update, delete on table public.scheduled_orders to authenticated;
grant select, insert, update, delete on table public.notifications to authenticated;
grant select, insert, update, delete on table public.app_notifications to authenticated;
grant select, insert, update, delete on table public.notification_preferences to authenticated;
grant select, insert, update, delete on table public.order_history to authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
grant select, insert, update, delete on table public.automation_jobs to authenticated;
grant select, insert, update, delete on table public.automation_logs to authenticated;
grant select, insert, update, delete on table public.meal_groups to authenticated;
grant select, insert, update, delete on table public.meal_group_members to authenticated;
grant select, insert, update, delete on table public.user_availability_periods to authenticated;

-- service role full privileges & sequence access
grant all privileges on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
