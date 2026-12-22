-- Migration 018: Direct in-calendar occurrence rescheduling overrides

alter table public.scheduled_orders
  add column if not exists rescheduled_from_date date;

alter table public.scheduled_orders
  add column if not exists rescheduled_from_time text;

alter table public.scheduled_orders
  add column if not exists custom_time text;

alter table public.scheduled_orders
  add column if not exists custom_meal_type text
    check (custom_meal_type in ('lunch', 'dinner'));
