-- Migration 003: Add AI preference metadata and AI recommendation explanation fields for Phase 4

alter table public.food_preferences
  add column if not exists meal_type text not null default 'lunch'
    check (meal_type in ('lunch', 'dinner'));

alter table public.food_preferences
  add column if not exists variety_preference text not null default 'balanced'
    check (variety_preference in ('high_variety', 'balanced', 'comfort_repeats'));

alter table public.scheduled_orders
  add column if not exists ai_explanation text;
