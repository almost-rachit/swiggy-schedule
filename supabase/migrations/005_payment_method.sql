-- Migration 005: Add simulated payment_method preference ('upi' | 'cod')

alter table public.schedules
  add column if not exists payment_method text not null default 'upi'
    check (payment_method in ('upi', 'cod'));

alter table public.scheduled_orders
  add column if not exists payment_method text not null default 'upi'
    check (payment_method in ('upi', 'cod'));

alter table public.order_history
  add column if not exists payment_method text not null default 'upi'
    check (payment_method in ('upi', 'cod'));
