-- Migration 016: Smart Meal Recommendation preferences & dish nutrition metadata

alter table public.food_preferences
  add column if not exists nutrition_focus text not null default 'balanced'
    check (nutrition_focus in ('balanced', 'high_protein', 'light', 'comfort'));

alter table public.food_items
  add column if not exists nutrition_tags jsonb not null default '["balanced"]'::jsonb;

alter table public.food_items
  add column if not exists approx_calories integer not null default 480;

alter table public.food_items
  add column if not exists approx_protein_grams integer not null default 14;
