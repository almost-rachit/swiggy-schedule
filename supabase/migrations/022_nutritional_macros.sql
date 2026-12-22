-- Migration 022: Approximate carbs and fat macro estimates on food_items

alter table public.food_items
  add column if not exists approx_carbs_grams integer not null default 58;

alter table public.food_items
  add column if not exists approx_fat_grams integer not null default 14;
