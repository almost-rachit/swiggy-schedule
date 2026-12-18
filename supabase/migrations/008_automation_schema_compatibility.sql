-- Migration 008: Additive Schema Compatibility for Phase 8 Automation & Web Push
-- Safe, non-destructive migration: preserves all existing tables, rows, and RLS policies.

-- 1. Align push_subscriptions with scheduleStore (is_active, updated_at, unique(user_id, endpoint))
-- Only add and backfill is_active from legacy active when is_active does not already exist.
do $$
declare
  is_active_existed boolean;
  active_existed boolean;
begin
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'push_subscriptions'
      and column_name = 'is_active'
  ) into is_active_existed;

  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'push_subscriptions'
      and column_name = 'active'
  ) into active_existed;

  if not is_active_existed then
    alter table public.push_subscriptions
      add column is_active boolean not null default true;

    if active_existed then
      update public.push_subscriptions
        set is_active = active
        where is_active is distinct from active;
    end if;
  end if;
end $$;

alter table public.push_subscriptions
  add column if not exists updated_at timestamptz not null default now();

-- Replace unique(endpoint) with unique(user_id, endpoint) to match ON CONFLICT (user_id, endpoint)
do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.push_subscriptions'::regclass
      and conname = 'push_subscriptions_endpoint_key'
  ) then
    alter table public.push_subscriptions drop constraint push_subscriptions_endpoint_key;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.push_subscriptions'::regclass
      and conname = 'push_subscriptions_user_endpoint_key'
  ) then
    alter table public.push_subscriptions
      add constraint push_subscriptions_user_endpoint_key unique (user_id, endpoint);
  end if;
end $$;

create index if not exists idx_push_subscriptions_user_is_active
  on public.push_subscriptions(user_id, is_active);

-- 2. Expand automation_jobs CHECK constraints to permit all worker job_types and retrying status
alter table public.automation_jobs
  drop constraint if exists automation_jobs_job_type_check,
  drop constraint if exists automation_jobs_status_check;

alter table public.automation_jobs
  add constraint automation_jobs_job_type_check check (
    job_type in (
      'generate_occurrence',
      'generate_occurrences',
      'prepare_cart',
      'send_notification',
      'notify_confirmation',
      'deadline_approaching',
      'expire_occurrence',
      'execute_simulated_order'
    )
  ),
  add constraint automation_jobs_status_check check (
    status in ('pending', 'running', 'retrying', 'completed', 'failed')
  );
