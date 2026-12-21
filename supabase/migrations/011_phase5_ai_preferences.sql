-- Migration 011: Phase 05 AI Meal Intelligence (dietary options, spice level, feedback, reasoning)

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.food_preferences'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%dietary_type%'
  ) then
    execute (
      select 'alter table public.food_preferences drop constraint ' || quote_ident(conname)
      from pg_constraint
      where conrelid = 'public.food_preferences'::regclass
        and contype = 'c'
        and pg_get_constraintdef(oid) ilike '%dietary_type%'
      limit 1
    );
  end if;
end $$;

alter table public.food_preferences
  drop constraint if exists food_preferences_dietary_type_check;

alter table public.food_preferences
  add constraint food_preferences_dietary_type_check
  check (dietary_type in ('veg', 'non_veg', 'eggetarian', 'vegan', 'any'));

alter table public.food_preferences
  add column if not exists spice_level text not null default 'medium'
    check (spice_level in ('mild', 'medium', 'spicy'));

alter table public.food_preferences
  add column if not exists liked_food_ids jsonb not null default '[]'::jsonb;

alter table public.food_preferences
  add column if not exists disliked_food_ids jsonb not null default '[]'::jsonb;

alter table public.food_items
  add column if not exists spice_level text not null default 'medium'
    check (spice_level in ('mild', 'medium', 'spicy'));

alter table public.food_items
  add column if not exists is_vegan boolean not null default false;

alter table public.food_items
  add column if not exists contains_egg boolean not null default false;

alter table public.scheduled_orders
  add column if not exists ai_reasoning jsonb not null default '[]'::jsonb;

alter table public.scheduled_orders
  add column if not exists ai_source text;
