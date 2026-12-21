-- Migration 009: Preserve Confirmed Orders & Order History on Schedule Delete
-- Decouples confirmed scheduled_orders and order_history from schedules so deleting
-- a schedule removes only future unconfirmed occurrences while preserving past/confirmed orders.

-- 1. Add user_id and snapshot columns to scheduled_orders so detached confirmed rows remain queryable
alter table public.scheduled_orders
  add column if not exists user_id uuid references public.profiles(id) on delete cascade,
  add column if not exists schedule_title_snapshot text,
  add column if not exists meal_type_snapshot text,
  add column if not exists preferred_time_snapshot text,
  add column if not exists timezone_snapshot text;

-- Backfill user_id and snapshot fields from schedules where missing
update public.scheduled_orders so
set
  user_id = coalesce(so.user_id, s.user_id),
  schedule_title_snapshot = coalesce(so.schedule_title_snapshot, s.title),
  meal_type_snapshot = coalesce(so.meal_type_snapshot, s.meal_type),
  preferred_time_snapshot = coalesce(so.preferred_time_snapshot, left(s.preferred_time::text, 5)),
  timezone_snapshot = coalesce(so.timezone_snapshot, s.timezone)
from public.schedules s
where so.schedule_id = s.id
  and (so.user_id is null or so.schedule_title_snapshot is null);

create index if not exists idx_scheduled_orders_user_id
  on public.scheduled_orders(user_id, scheduled_date);

-- 2. Allow scheduled_orders.schedule_id to be NULL and switch FK to ON DELETE SET NULL
alter table public.scheduled_orders
  alter column schedule_id drop not null;

do $$
declare
  fk_name text;
begin
  select c.conname into fk_name
  from pg_constraint c
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
  where c.conrelid = 'public.scheduled_orders'::regclass
    and c.contype = 'f'
    and a.attname = 'schedule_id'
  limit 1;

  if fk_name is not null then
    execute format('alter table public.scheduled_orders drop constraint %I', fk_name);
  end if;

  alter table public.scheduled_orders
    add constraint scheduled_orders_schedule_id_fkey
    foreign key (schedule_id) references public.schedules(id) on delete set null;
end $$;

-- 3. Allow order_history.scheduled_order_id to be NULL and switch FK to ON DELETE SET NULL
alter table public.order_history
  alter column scheduled_order_id drop not null;

do $$
declare
  fk_name text;
begin
  select c.conname into fk_name
  from pg_constraint c
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
  where c.conrelid = 'public.order_history'::regclass
    and c.contype = 'f'
    and a.attname = 'scheduled_order_id'
  limit 1;

  if fk_name is not null then
    execute format('alter table public.order_history drop constraint %I', fk_name);
  end if;

  alter table public.order_history
    add constraint order_history_scheduled_order_id_fkey
    foreign key (scheduled_order_id) references public.scheduled_orders(id) on delete set null;
end $$;

-- 4. Update RLS policy on scheduled_orders so detached rows (schedule_id IS NULL) remain accessible to owner
drop policy if exists "Scheduled orders: manage via own schedule" on public.scheduled_orders;
drop policy if exists "Scheduled orders: manage own" on public.scheduled_orders;
create policy "Scheduled orders: manage own" on public.scheduled_orders
  for all
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.schedules s
      where s.id = schedule_id and s.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    or exists (
      select 1 from public.schedules s
      where s.id = schedule_id and s.user_id = auth.uid()
    )
  );
