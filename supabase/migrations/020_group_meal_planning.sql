-- Migration 020: Group Ordering & Roommate Meal Planning (shared schedules, single-restaurant, individual bill splits)

create table if not exists public.meal_groups (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null,
  name text not null,
  hostel_address text not null default 'Hostel Block B, Campus Gate',
  invite_code text not null unique,
  restaurant_id text not null,
  restaurant_name text not null,
  meal_type text not null default 'dinner' check (meal_type in ('lunch', 'dinner')),
  days_of_week jsonb not null default '[1,3,5]'::jsonb,
  scheduled_time text not null default '20:30',
  is_active boolean not null default true,
  campus_batch boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.meal_group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.meal_groups(id) on delete cascade,
  user_id uuid,
  display_name text not null,
  avatar_seed text not null default 'DS',
  dietary_preference text not null default 'veg' check (dietary_preference in ('veg', 'egg', 'non_veg')),
  spice_level text not null default 'medium' check (spice_level in ('mild', 'medium', 'spicy')),
  custom_note text not null default '',
  selected_dish_id text,
  selected_dish_name text,
  selected_dish_price numeric(10,2) not null default 0,
  is_confirmed boolean not null default false,
  is_skipped boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_meal_groups_owner on public.meal_groups(owner_user_id);
create index if not exists idx_meal_group_members_group on public.meal_group_members(group_id);

alter table public.meal_groups enable row level security;
alter table public.meal_group_members enable row level security;

drop policy if exists "Owners manage meal groups" on public.meal_groups;
create policy "Owners manage meal groups"
  on public.meal_groups for all
  using (auth.uid() = owner_user_id)
  with check (auth.uid() = owner_user_id);

drop policy if exists "Owners manage meal group members" on public.meal_group_members;
create policy "Owners manage meal group members"
  on public.meal_group_members for all
  using (
    exists (
      select 1 from public.meal_groups g
      where g.id = meal_group_members.group_id
        and g.owner_user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.meal_groups g
      where g.id = meal_group_members.group_id
        and g.owner_user_id = auth.uid()
    )
  );
