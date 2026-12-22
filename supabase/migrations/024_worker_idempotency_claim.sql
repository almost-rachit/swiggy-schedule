-- 024_worker_idempotency_claim.sql
-- Ensures concurrent serverless automation workers cannot double-claim the same job.

create unique index if not exists idx_automation_jobs_idempotency_key
  on public.automation_jobs (idempotency_key);

create index if not exists idx_automation_jobs_status_updated
  on public.automation_jobs (status, updated_at desc);

create or replace function public.claim_automation_job(
  p_idempotency_key text,
  p_user_id uuid,
  p_job_type text,
  p_schedule_id uuid default null,
  p_scheduled_order_id uuid default null,
  p_payload jsonb default '{}'::jsonb
)
returns table (claimed boolean, job_id uuid, status text, attempts integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.automation_jobs%rowtype;
begin
  insert into public.automation_jobs (
    idempotency_key,
    user_id,
    schedule_id,
    scheduled_order_id,
    job_type,
    status,
    attempts,
    payload
  )
  values (
    p_idempotency_key,
    p_user_id,
    p_schedule_id,
    p_scheduled_order_id,
    p_job_type,
    'running',
    1,
    coalesce(p_payload, '{}'::jsonb)
  )
  on conflict (idempotency_key) do nothing
  returning * into v_row;

  if found then
    return query select true, v_row.id, v_row.status, v_row.attempts;
    return;
  end if;

  update public.automation_jobs
  set
    status = 'running',
    attempts = attempts + 1,
    updated_at = now()
  where idempotency_key = p_idempotency_key
    and status = 'failed'
    and attempts < max_attempts
  returning * into v_row;

  if found then
    return query select true, v_row.id, v_row.status, v_row.attempts;
    return;
  end if;

  select * into v_row
  from public.automation_jobs
  where idempotency_key = p_idempotency_key
  limit 1;

  return query select false, v_row.id, v_row.status, v_row.attempts;
end;
$$;

grant execute on function public.claim_automation_job(text, uuid, text, uuid, uuid, jsonb)
  to authenticated, service_role;
