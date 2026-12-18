-- Migration 006: Auto-create public.profiles row on Supabase Auth signup & ensure RLS

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1)),
    new.email
  )
  on conflict (id) do update
    set name = excluded.name,
        email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

-- Ensure RLS remains enabled on all user-owned tables
alter table public.profiles enable row level security;
alter table public.food_preferences enable row level security;
alter table public.schedules enable row level security;
alter table public.schedule_days enable row level security;
alter table public.scheduled_orders enable row level security;
alter table public.notifications enable row level security;
alter table public.order_history enable row level security;
