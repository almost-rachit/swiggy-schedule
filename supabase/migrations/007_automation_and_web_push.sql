-- Migration 007: Phase 8 Full Automation Engine & Web Push Notifications

alter table public.scheduled_orders
  add column if not exists lifecycle_stage text not null default 'PENDING_CONFIRMATION'
    check (
      lifecycle_stage in (
        'SCHEDULED',
        'OCCURRENCE_GENERATED',
        'RECOMMENDATION_READY',
        'CART_PREPARED',
        'PENDING_CONFIRMATION',
        'CONFIRMED',
        'SIMULATED_PROCESSING',
        'SIMULATED_COMPLETED',
        'SKIPPED',
        'EXPIRED',
        'UNAVAILABLE',
        'EXECUTION_FAILED'
      )
    ),
  add column if not exists prepare_at timestamptz,
  add column if not exists cart_snapshot jsonb,
  add column if not exists execution_attempts integer not null default 0,
  add column if not exists last_attempt_at timestamptz;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user_active
  on public.push_subscriptions(user_id, active);

alter table public.push_subscriptions enable row level security;

create policy "Push subscriptions: manage own" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.automation_jobs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  schedule_id uuid references public.schedules(id) on delete cascade,
  scheduled_order_id uuid references public.scheduled_orders(id) on delete cascade,
  job_type text not null check (
    job_type in (
      'generate_occurrences',
      'prepare_cart',
      'send_notification',
      'expire_occurrence',
      'execute_simulated_order'
    )
  ),
  status text not null default 'pending' check (
    status in ('pending', 'running', 'completed', 'failed')
  ),
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  next_retry_at timestamptz,
  last_error text,
  payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_automation_jobs_user_status
  on public.automation_jobs(user_id, status, updated_at desc);

alter table public.automation_jobs enable row level security;

create policy "Automation jobs: manage own" on public.automation_jobs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
