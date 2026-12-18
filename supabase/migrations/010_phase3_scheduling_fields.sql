-- Migration 010: Phase 03 Core Scheduling Fields
-- Adds optional date range (start_date, end_date), per-schedule ai_budget,
-- saved_dish_price snapshot for price drift detection, and skipped_dates.

alter table public.schedules
  add column if not exists start_date date,
  add column if not exists end_date date,
  add column if not exists ai_budget numeric(10, 2) check (ai_budget is null or ai_budget >= 50),
  add column if not exists saved_dish_price numeric(10, 2),
  add column if not exists skipped_dates text[] not null default array[]::text[];

alter table public.schedules
  drop constraint if exists schedules_date_range_check;

alter table public.schedules
  add constraint schedules_date_range_check check (
    end_date is null or start_date is null or end_date >= start_date
  );
