-- Migration 019: Intelligent Budget Management (daily/weekly/monthly caps, meal-slot allocation, alerts)

alter table public.food_preferences
  add column if not exists budget_period text not null default 'monthly'
    check (budget_period in ('daily', 'weekly', 'monthly'));

alter table public.food_preferences
  add column if not exists budget_amount integer not null default 3000
    check (budget_amount >= 50 and budget_amount <= 200000);

alter table public.food_preferences
  add column if not exists meal_allocation jsonb not null default '{"breakfast":15,"lunch":35,"snacks":15,"dinner":35}'::jsonb;

alter table public.food_preferences
  add column if not exists budget_alerts_enabled boolean not null default true;
