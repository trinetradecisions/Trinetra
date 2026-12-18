-- TRINETRA: payments (Razorpay) and voice-interview credits (run AFTER 20261220000000_weekly_plan.sql).
-- Safe to run more than once. Nothing here charges anyone: metering only starts when PAYMENTS_ENABLED=1 is set.
--
-- payments          one row per Razorpay order. Kept when a student deletes their account (user_id becomes null,
--                   the email snapshot stays): payment records must be kept for tax purposes.
-- credit_grants     interviews a student may use: the free ones, a pack, or a pass. Expire after `expires_at`.
-- interview_usage   one row per interview started; completed when its report is saved. A restart within 20 minutes of
--                   an unfinished interview reuses the same credit (a dropped connection must not cost an interview).
-- Only the server writes, through the two functions below; students read their own rows.

create table if not exists public.payments (
  id            uuid primary key default gen_random_uuid(),
  receipt_no    bigint generated always as identity unique,
  user_id       uuid references auth.users (id) on delete set null,
  email         text not null default '',
  product       text not null,
  amount        integer not null check (amount > 0),          -- paise
  currency      text not null default 'INR',
  status        text not null default 'created' check (status in ('created', 'paid', 'failed', 'refunded')),
  rz_order_id   text not null unique,
  rz_payment_id text unique,
  method        text,
  created_at    timestamptz not null default now(),
  paid_at       timestamptz,
  refunded_at   timestamptz
);
create index if not exists payments_user on public.payments (user_id, created_at desc);

create table if not exists public.credit_grants (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  source      text not null check (source in ('free', 'pack', 'pass', 'admin')),
  product     text,
  payment_id  uuid references public.payments (id) on delete set null,
  interviews  integer not null check (interviews >= 0),
  used        integer not null default 0 check (used >= 0),
  expires_at  timestamptz,
  revoked     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists credit_grants_user on public.credit_grants (user_id);
create unique index if not exists credit_grants_one_free on public.credit_grants (user_id) where source = 'free';
create unique index if not exists credit_grants_one_per_payment on public.credit_grants (payment_id) where payment_id is not null;

create table if not exists public.interview_usage (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  grant_id     uuid references public.credit_grants (id) on delete set null,
  restarts     smallint not null default 0,
  started_at   timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists interview_usage_user on public.interview_usage (user_id, started_at desc);

alter table public.payments enable row level security;
alter table public.credit_grants enable row level security;
alter table public.interview_usage enable row level security;
drop policy if exists "payments: read own" on public.payments;
create policy "payments: read own" on public.payments for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "payments: admin read" on public.payments;
create policy "payments: admin read" on public.payments for select to authenticated using ((select public.is_admin()));
drop policy if exists "credit_grants: read own" on public.credit_grants;
create policy "credit_grants: read own" on public.credit_grants for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "credit_grants: admin read" on public.credit_grants;
create policy "credit_grants: admin read" on public.credit_grants for select to authenticated using ((select public.is_admin()));
drop policy if exists "interview_usage: read own" on public.interview_usage;
create policy "interview_usage: read own" on public.interview_usage for select to authenticated using ((select auth.uid()) = user_id);

-- Use one interview credit (or reuse the credit of an unfinished interview started in the last 20 minutes, up to twice).
-- Paid grants are used before the free one. Creates the free grant on first use. Returns ok=false when nothing is left;
-- source = 'free' means the student gets the 5-minute taster.
drop function if exists public.use_interview_credit(uuid, integer);
create or replace function public.use_interview_credit(p_user uuid, p_free integer)
returns table (ok boolean, usage_id uuid, reused boolean, left_total integer, source text)
language plpgsql security definer set search_path = public as $$
declare
  g record;
  u record;
begin
  perform pg_advisory_xact_lock(hashtext('credits:' || p_user::text));
  insert into credit_grants (user_id, source, interviews) values (p_user, 'free', p_free) on conflict do nothing;

  select * into u from interview_usage
   where user_id = p_user and completed_at is null and started_at > now() - interval '20 minutes' and restarts < 2
   order by started_at desc limit 1;
  if found then
    update interview_usage set restarts = restarts + 1, started_at = now() where id = u.id;
    return query select true, u.id, true,
      coalesce((select sum(interviews - used)::int from credit_grants where user_id = p_user and not revoked and (expires_at is null or expires_at > now())), 0),
      coalesce((select cg.source from credit_grants cg where cg.id = u.grant_id), 'pack');
    return;
  end if;

  select * into g from credit_grants
   where user_id = p_user and not revoked and used < interviews and (expires_at is null or expires_at > now())
   order by expires_at nulls last, created_at
   limit 1 for update;
  if not found then
    return query select false, null::uuid, false, 0, null::text;
    return;
  end if;
  update credit_grants set used = used + 1 where id = g.id;
  insert into interview_usage (user_id, grant_id) values (p_user, g.id) returning id into u;
  return query select true, u.id, false,
    coalesce((select sum(interviews - used)::int from credit_grants where user_id = p_user and not revoked and (expires_at is null or expires_at > now())), 0),
    g.source;
end $$;

-- Mark a Razorpay order paid and grant its interviews, exactly once (safe to call from both the browser callback
-- and the webhook). Returns true only for the call that did it.
create or replace function public.fulfil_payment(p_order text, p_payment text, p_method text, p_interviews integer, p_days integer, p_kind text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  p record;
begin
  update payments set status = 'paid', rz_payment_id = p_payment, method = p_method, paid_at = now()
   where rz_order_id = p_order and status in ('created', 'failed')
   returning * into p;
  if not found or p.user_id is null then
    return false;
  end if;
  insert into credit_grants (user_id, source, product, payment_id, interviews, expires_at)
  values (p.user_id, p_kind, p.product, p.id, p_interviews, now() + make_interval(days => p_days))
  on conflict do nothing;
  return true;
end $$;

revoke all on function public.use_interview_credit(uuid, integer) from public, anon, authenticated;
revoke all on function public.fulfil_payment(text, text, text, integer, integer, text) from public, anon, authenticated;

notify pgrst, 'reload schema';
