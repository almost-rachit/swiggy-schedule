-- Migration 004: Notification Engine & Order Confirmation Execution for Phase 5

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  scheduled_order_id uuid not null unique references public.scheduled_orders(id) on delete cascade,
  notify_at timestamptz not null,
  expires_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  sent_at timestamptz,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_status_notify_at
  on public.notifications(status, notify_at);

create index if not exists idx_notifications_user_id
  on public.notifications(user_id, created_at desc);

alter table public.notifications enable row level security;

create policy "Notifications: manage own" on public.notifications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.scheduled_orders
  add column if not exists alternative_food_item_id uuid references public.food_items(id) on delete set null,
  add column if not exists preferred_delivery_at timestamptz,
  add column if not exists order_processing_at timestamptz,
  add column if not exists confirmed_at timestamptz,
  add column if not exists execution_error text,
  add column if not exists is_simulated boolean not null default true;

alter table public.order_history
  add column if not exists food_name_snapshot text,
  add column if not exists restaurant_name_snapshot text,
  add column if not exists is_simulated boolean not null default true,
  add column if not exists execution_error text;
