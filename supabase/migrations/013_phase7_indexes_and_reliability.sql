-- Migration 013: Phase 07 Composite Indexes & Query Reliability
-- Uses actual table/column names established in Migrations 001–012:
--   public.schedules (active)
--   public.scheduled_orders (user_id, schedule_id, scheduled_date, status)
--   public.app_notifications (user_id, is_read, created_at)
--   public.automation_logs (user_id, created_at)
--   public.order_history (user_id, created_at)

create index if not exists idx_schedules_user_active
  on public.schedules (user_id, active);

create index if not exists idx_scheduled_orders_user_date_status
  on public.scheduled_orders (user_id, scheduled_date, status);

create index if not exists idx_scheduled_orders_schedule_date_composite
  on public.scheduled_orders (schedule_id, scheduled_date);

create index if not exists idx_app_notifications_user_read_created
  on public.app_notifications (user_id, is_read, created_at desc);

create index if not exists idx_automation_logs_created_desc
  on public.automation_logs (created_at desc);

create index if not exists idx_order_history_user_created_desc
  on public.order_history (user_id, created_at desc);

do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'public' and table_name = 'automation_jobs'
  ) then
    execute 'create index if not exists idx_automation_jobs_user_updated_desc on public.automation_jobs (user_id, updated_at desc)';
  end if;
end $$;
