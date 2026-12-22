-- Migration 017: Opt-in auto-confirm for selected schedules & confirmed_via tracking

alter table public.schedules
  add column if not exists auto_confirm boolean not null default false;

alter table public.scheduled_orders
  add column if not exists confirmed_via text default 'manual'
    check (confirmed_via in ('manual', 'auto', 'bulk'));
