-- Migration 002: Add schedule title column and active schedule index for Phase 3

alter table public.schedules
  add column if not exists title text not null default 'Scheduled Meal';

create index if not exists idx_schedules_active on public.schedules(active);
