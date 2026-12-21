-- Migration 012: Phase 06 Automation Engine Logs, In-App Notifications & Preferences
-- Note: Preserves legacy public.notifications scheduler rows from Migration 004.

create table if not exists public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null default 'system'
    check (category in ('reminder', 'missed', 'price_alert', 'holiday', 'unavailable', 'system')),
  severity text not null default 'info'
    check (severity in ('info', 'warning', 'error', 'success')),
  title text not null,
  message text not null,
  action_url text,
  action_label text,
  occurrence_id uuid references public.scheduled_orders(id) on delete set null,
  schedule_id uuid references public.schedules(id) on delete set null,
  dedupe_key text not null,
  is_read boolean not null default false,
  read_at timestamptz,
  dismissed boolean not null default false,
  delivery_channels jsonb not null default '["in_app"]'::jsonb,
  delivery_status text not null default 'delivered',
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

create index if not exists idx_app_notifications_user_created
  on public.app_notifications (user_id, created_at desc);

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  in_app_enabled boolean not null default true,
  browser_push_enabled boolean not null default false,
  reminder_lead_minutes integer not null default 30
    check (reminder_lead_minutes in (30, 60, 90)),
  category_confirmations boolean not null default true,
  category_missed boolean not null default true,
  category_price_alerts boolean not null default true,
  category_holidays boolean not null default true,
  quiet_hours_enabled boolean not null default false,
  quiet_hours_start text not null default '22:30',
  quiet_hours_end text not null default '07:00',
  updated_at timestamptz not null default now()
);

create table if not exists public.automation_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  event_type text not null,
  status text not null default 'ok'
    check (status in ('ok', 'warning', 'error')),
  summary text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_automation_logs_user_created
  on public.automation_logs (user_id, created_at desc);
