-- Migration 001: Initial Database Foundation for Swiggy Scheduled Meals
-- Tables: profiles, food_preferences, schedules, schedule_days,
--         restaurants, food_items, scheduled_orders, order_history

create extension if not exists "pgcrypto";

-- 1. profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text unique not null,
  created_at timestamptz not null default now()
);

-- 2. food_preferences
create table if not exists public.food_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  dietary_type text not null default 'veg' check (dietary_type in ('veg', 'non_veg', 'any')),
  preferred_cuisines text[] not null default array[]::text[],
  disliked_items text[] not null default array[]::text[],
  daily_budget numeric(10, 2) not null default 150.00 check (daily_budget > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. restaurants
create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  availability_status boolean not null default true,
  rating numeric(2, 1) not null default 4.2 check (rating >= 0 and rating <= 5.0),
  created_at timestamptz not null default now()
);

-- 4. food_items
create table if not exists public.food_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  description text not null default '',
  price numeric(10, 2) not null check (price > 0),
  dietary_type text not null check (dietary_type in ('veg', 'non_veg')),
  availability_status boolean not null default true,
  created_at timestamptz not null default now()
);

-- 5. schedules
create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  meal_type text not null check (meal_type in ('lunch', 'dinner')),
  preferred_time time not null,
  selection_mode text not null check (selection_mode in ('fixed', 'ai')),
  fixed_food_item_id uuid references public.food_items(id) on delete set null,
  active boolean not null default true,
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now(),
  constraint fixed_mode_requires_food check (
    (selection_mode = 'fixed' and fixed_food_item_id is not null) or
    (selection_mode = 'ai')
  )
);

-- 6. schedule_days
create table if not exists public.schedule_days (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.schedules(id) on delete cascade,
  weekday smallint not null check (weekday >= 0 and weekday <= 6),
  unique (schedule_id, weekday)
);

-- 7. scheduled_orders
create table if not exists public.scheduled_orders (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.schedules(id) on delete cascade,
  scheduled_date date not null,
  food_item_id uuid references public.food_items(id) on delete set null,
  status text not null default 'pending_confirmation' check (
    status in ('pending_confirmation', 'confirmed', 'skipped', 'cancelled', 'expired', 'unavailable')
  ),
  confirmation_deadline timestamptz not null,
  total_amount numeric(10, 2) not null default 0 check (total_amount >= 0),
  created_at timestamptz not null default now(),
  unique (schedule_id, scheduled_date)
);

-- 8. order_history
create table if not exists public.order_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  scheduled_order_id uuid not null unique references public.scheduled_orders(id) on delete cascade,
  food_item_id uuid references public.food_items(id) on delete set null,
  total_amount numeric(10, 2) not null default 0 check (total_amount >= 0),
  order_status text not null check (
    order_status in ('confirmed', 'skipped', 'cancelled', 'expired')
  ),
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_food_preferences_user_id on public.food_preferences(user_id);
create index if not exists idx_food_items_restaurant_id on public.food_items(restaurant_id);
create index if not exists idx_schedules_user_id on public.schedules(user_id);
create index if not exists idx_schedule_days_schedule_id on public.schedule_days(schedule_id);
create index if not exists idx_scheduled_orders_schedule_date on public.scheduled_orders(schedule_id, scheduled_date);
create index if not exists idx_scheduled_orders_status on public.scheduled_orders(status);
create index if not exists idx_order_history_user_id on public.order_history(user_id, created_at desc);

-- Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.food_preferences enable row level security;
alter table public.restaurants enable row level security;
alter table public.food_items enable row level security;
alter table public.schedules enable row level security;
alter table public.schedule_days enable row level security;
alter table public.scheduled_orders enable row level security;
alter table public.order_history enable row level security;

-- RLS Policies
create policy "Profiles: select own" on public.profiles
  for select using (auth.uid() = id);
create policy "Profiles: insert own" on public.profiles
  for insert with check (auth.uid() = id);
create policy "Profiles: update own" on public.profiles
  for update using (auth.uid() = id);

create policy "Food preferences: manage own" on public.food_preferences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Restaurants: public read" on public.restaurants
  for select using (true);

create policy "Food items: public read" on public.food_items
  for select using (true);

create policy "Schedules: manage own" on public.schedules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Schedule days: manage via own schedule" on public.schedule_days
  for all using (
    exists (
      select 1 from public.schedules s
      where s.id = schedule_id and s.user_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.schedules s
      where s.id = schedule_id and s.user_id = auth.uid()
    )
  );

create policy "Scheduled orders: manage via own schedule" on public.scheduled_orders
  for all using (
    exists (
      select 1 from public.schedules s
      where s.id = schedule_id and s.user_id = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.schedules s
      where s.id = schedule_id and s.user_id = auth.uid()
    )
  );

create policy "Order history: manage own" on public.order_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
