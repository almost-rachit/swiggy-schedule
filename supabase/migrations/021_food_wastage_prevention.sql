-- Migration 021: Food Wastage Prevention (hostel availability periods, date-range pauses, skip reasons)

create table if not exists public.user_availability_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  start_date date not null,
  end_date date not null,
  reason text not null default 'away'
    check (reason in ('travel', 'holiday', 'exam_break', 'campus_event', 'eating_out', 'away')),
  label text not null default 'Away',
  auto_pause_schedules boolean not null default true,
  schedule_ids jsonb,
  created_at timestamptz not null default now(),
  constraint user_availability_date_range_check check (end_date >= start_date)
);

create index if not exists idx_user_availability_user_dates
  on public.user_availability_periods(user_id, start_date, end_date);

alter table public.user_availability_periods enable row level security;

drop policy if exists "Users manage own availability periods" on public.user_availability_periods;
create policy "Users manage own availability periods"
  on public.user_availability_periods for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.scheduled_orders
  add column if not exists skip_reason text
    check (skip_reason in ('holiday', 'exam_break', 'travel', 'campus_event', 'eating_out', 'away', 'manual'));
