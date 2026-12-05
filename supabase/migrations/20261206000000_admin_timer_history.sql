-- TRINETRA migration 4: admin role + analytics, strict timer, zero-repeat question history, student percentiles.
-- Run AFTER 20261205020000_reviews.sql. Safe to run more than once.
--
-- Admin role: stored in the JWT claim app_metadata.user_role = 'admin'. app_metadata can only be written with the service
-- key (never by the student, unlike user_metadata or profiles), so it is safe to trust in RLS. Grant it to an account with
-- the snippet at the bottom of this file, then that person signs out and in again (the claim is read from a fresh token).

-- ───────────────────────────── 1. Admin check, usable in RLS policies and functions
create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'user_role') = 'admin', false);
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- Admins can read every student's rows (read only: all writes still go through the server).
drop policy if exists "profiles: admin read"   on public.profiles;
create policy "profiles: admin read"   on public.profiles           for select to authenticated using ((select public.is_admin()));
drop policy if exists "attempts: admin read"   on public.aptitude_attempts;
create policy "attempts: admin read"   on public.aptitude_attempts  for select to authenticated using ((select public.is_admin()));
drop policy if exists "responses: admin read"  on public.aptitude_responses;
create policy "responses: admin read"  on public.aptitude_responses for select to authenticated using ((select public.is_admin()));
drop policy if exists "readiness: admin read"  on public.readiness;
create policy "readiness: admin read"  on public.readiness          for select to authenticated using ((select public.is_admin()));
drop policy if exists "interviews: admin read" on public.interviews;
create policy "interviews: admin read" on public.interviews         for select to authenticated using ((select public.is_admin()));
drop policy if exists "reviews: admin read"    on public.reviews;
create policy "reviews: admin read"    on public.reviews            for select to authenticated using ((select public.is_admin()));

-- ───────────────────────────── 2. Strict timer on each diagnostic stage
alter table public.aptitude_attempts add column if not exists duration_s   integer;      -- time allowed for the stage
alter table public.aptitude_attempts add column if not exists deadline_at  timestamptz;  -- started_at + duration_s: hard stop
alter table public.aptitude_attempts add column if not exists last_sync_at timestamptz;  -- last autosave / answer
alter table public.aptitude_attempts add column if not exists ended_by     text not null default '';
-- Autosaved pick for the question on screen: { q: question id, c: option or null, at: epoch ms }. Kept out of "state" so an
-- autosave can never overwrite an answer saved at the same moment. Hidden from students like "state".
alter table public.aptitude_attempts add column if not exists draft        jsonb;
alter table public.aptitude_attempts drop constraint if exists aptitude_attempts_ended_by_check;
alter table public.aptitude_attempts add constraint aptitude_attempts_ended_by_check
  check (ended_by in ('', 'submitted', 'timeout', 'abandoned'));
alter table public.aptitude_attempts drop constraint if exists aptitude_attempts_duration_check;
alter table public.aptitude_attempts add constraint aptitude_attempts_duration_check check (duration_s is null or duration_s between 60 and 7200);

-- "state" stays hidden from students: re-grant every other column, including the new ones.
revoke select on public.aptitude_attempts from authenticated, anon;
grant select (id, user_id, target_role, company_type, level, status, stage, track, quant, logical, verbal, sjt, domain,
              overall, weak_topics, started_at, completed_at, duration_s, deadline_at, last_sync_at, ended_by)
  on public.aptitude_attempts to authenticated;

-- ───────────────────────────── 3. Zero-repeat: every question a student has been shown
create table if not exists public.user_question_history (
  user_id         uuid not null references auth.users (id) on delete cascade,
  question_id     text not null,
  stage           text not null check (stage in ('general', 'domain')),
  first_seen_at   timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  times_seen      integer not null default 1,
  last_attempt_id uuid references public.aptitude_attempts (id) on delete set null,
  primary key (user_id, question_id)
);
create index if not exists uqh_user_seen_idx on public.user_question_history (user_id, last_seen_at desc);
alter table public.user_question_history enable row level security;
drop policy if exists "history: read own"   on public.user_question_history;
create policy "history: read own"   on public.user_question_history for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "history: admin read" on public.user_question_history;
create policy "history: admin read" on public.user_question_history for select to authenticated using ((select public.is_admin()));
-- No write policies: only the server records what was shown, through this function.

create or replace function public.record_question_seen(p_user uuid, p_question text, p_stage text, p_attempt uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.user_question_history as h (user_id, question_id, stage, last_attempt_id)
  values (p_user, p_question, p_stage, p_attempt)
  on conflict (user_id, question_id) do update
    set last_seen_at = now(),
        times_seen = h.times_seen + case when h.last_attempt_id is distinct from excluded.last_attempt_id then 1 else 0 end,
        last_attempt_id = excluded.last_attempt_id;
$$;
revoke all on function public.record_question_seen(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.record_question_seen(uuid, text, text, uuid) to service_role;

-- ───────────────────────────── 4. Student percentiles (latest completed attempt per student and stage)
create or replace function public.my_percentiles()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  res jsonb := '{}'::jsonb;
  st text;
  mine record;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  foreach st in array array['general', 'domain'] loop
    select overall, quant, logical, verbal, sjt, domain, track into mine
    from public.aptitude_attempts
    where user_id = uid and stage = st and status = 'completed'
    order by completed_at desc limit 1;
    continue when not found;
    res := res || jsonb_build_object(st, (
      with latest as (
        select distinct on (a.user_id) a.overall, a.quant, a.logical, a.verbal, a.sjt, a.domain, a.track
        from public.aptitude_attempts a
        where a.stage = st and a.status = 'completed' and (st = 'general' or a.track = mine.track)
        order by a.user_id, a.completed_at desc
      )
      select jsonb_build_object(
        'n', count(*),
        'track', mine.track,
        -- percentile = share of students below you, counting ties as half
        'overall', round(100.0 * (count(*) filter (where overall < mine.overall) + 0.5 * count(*) filter (where overall = mine.overall)) / nullif(count(*), 0)),
        'quant',   round(100.0 * (count(*) filter (where quant   < mine.quant)   + 0.5 * count(*) filter (where quant   = mine.quant))   / nullif(count(*) filter (where quant   is not null), 0)),
        'logical', round(100.0 * (count(*) filter (where logical < mine.logical) + 0.5 * count(*) filter (where logical = mine.logical)) / nullif(count(*) filter (where logical is not null), 0)),
        'verbal',  round(100.0 * (count(*) filter (where verbal  < mine.verbal)  + 0.5 * count(*) filter (where verbal  = mine.verbal))  / nullif(count(*) filter (where verbal  is not null), 0)),
        'sjt',     round(100.0 * (count(*) filter (where sjt     < mine.sjt)     + 0.5 * count(*) filter (where sjt     = mine.sjt))     / nullif(count(*) filter (where sjt     is not null), 0))
      )
      from latest
    ));
  end loop;
  return res;
end;
$$;
revoke all on function public.my_percentiles() from public, anon;
grant execute on function public.my_percentiles() to authenticated;

-- ───────────────────────────── 5. Admin analytics (one call returns the whole dashboard)
create or replace function public.admin_analytics(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  days integer := least(greatest(coalesce(p_days, 30), 7), 180);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;

  with
  activity as (                                     -- any sign of a student using the product
    select user_id, created_at as at from public.aptitude_responses
    union all select user_id, started_at from public.aptitude_attempts
    union all select user_id, created_at from public.interviews
  ),
  act_day as (select distinct user_id, (at at time zone 'Asia/Kolkata')::date as d from activity),
  users as (select id, (created_at at time zone 'Asia/Kolkata')::date as d from auth.users),
  days_series as (select generate_series(today - (days - 1), today, interval '1 day')::date as d),
  latest_general as (
    select distinct on (user_id) user_id, overall, quant, logical, verbal, sjt
    from public.aptitude_attempts where stage = 'general' and status = 'completed'
    order by user_id, completed_at desc
  ),
  latest_domain as (
    select distinct on (user_id) user_id, track, domain
    from public.aptitude_attempts where stage = 'domain' and status = 'completed'
    order by user_id, completed_at desc
  ),
  scores as (                                        -- one row per student per section, for the heatmap
    select 'Quantitative' as section, quant as score from latest_general
    union all select 'Logical', logical from latest_general
    union all select 'Verbal', verbal from latest_general
    union all select 'Judgement', sjt from latest_general
    union all select 'Domain: ' || track, domain from latest_domain
  ),
  ranked as (                                        -- attempts ranked within their stage, for item discrimination
    select id, stage, overall, percent_rank() over (partition by stage order by overall) as pr
    from public.aptitude_attempts where status = 'completed' and overall is not null
  ),
  cohort as (
    select u.id, date_trunc('week', u.d)::date as wk, u.d from users u where u.d > today - 63
  )
  select jsonb_build_object(
    'generated_at', now(),
    'days', days,
    'totals', jsonb_build_object(
      'students', (select count(*) from users),
      'signups_today', (select count(*) from users where d = today),
      'signups_7d', (select count(*) from users where d > today - 7),
      'active_now', (select count(distinct user_id) from public.aptitude_attempts
                     where status = 'in_progress' and coalesce(last_sync_at, started_at) > now() - interval '15 minutes'
                       and (deadline_at is null or deadline_at > now())),
      'dau', (select count(distinct user_id) from act_day where d = today),
      'wau', (select count(distinct user_id) from act_day where d > today - 7),
      'mau', (select count(distinct user_id) from act_day where d > today - 30),
      'interviews', (select count(*) from public.interviews),
      'reviews', (select count(*) from public.reviews)
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'd', s.d,
        'signups', (select count(*) from users u where u.d = s.d),
        'active', (select count(*) from act_day a where a.d = s.d),
        'started', (select count(*) from public.aptitude_attempts t where (t.started_at at time zone 'Asia/Kolkata')::date = s.d),
        'completed', (select count(*) from public.aptitude_attempts t where t.status = 'completed' and (t.completed_at at time zone 'Asia/Kolkata')::date = s.d)
      ) order by s.d), '[]'::jsonb)
      from days_series s
    ),
    'funnel', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'stage', stage, 'started', started, 'completed', completed, 'timeout', timeout, 'abandoned', abandoned, 'in_progress', in_progress,
        'completion_rate', case when started - in_progress > 0 then round(100.0 * completed / (started - in_progress)) end
      ) order by stage), '[]'::jsonb)
      from (
        select stage, count(*) as started,
               count(*) filter (where status = 'completed') as completed,
               count(*) filter (where ended_by = 'timeout') as timeout,
               count(*) filter (where status = 'abandoned') as abandoned,
               count(*) filter (where status = 'in_progress') as in_progress
        from public.aptitude_attempts group by stage
      ) f
    ),
    'cohorts', (
      select coalesce(jsonb_agg(jsonb_build_object('week', wk, 'size', size, 'w1', w1, 'w2', w2, 'w3', w3, 'w4', w4) order by wk desc), '[]'::jsonb)
      from (
        select c.wk, count(*) as size,
          round(100.0 * count(*) filter (where exists (select 1 from act_day a where a.user_id = c.id and a.d >= c.wk + 7  and a.d < c.wk + 14)) / count(*)) as w1,
          round(100.0 * count(*) filter (where exists (select 1 from act_day a where a.user_id = c.id and a.d >= c.wk + 14 and a.d < c.wk + 21)) / count(*)) as w2,
          round(100.0 * count(*) filter (where exists (select 1 from act_day a where a.user_id = c.id and a.d >= c.wk + 21 and a.d < c.wk + 28)) / count(*)) as w3,
          round(100.0 * count(*) filter (where exists (select 1 from act_day a where a.user_id = c.id and a.d >= c.wk + 28 and a.d < c.wk + 35)) / count(*)) as w4
        from cohort c group by c.wk
      ) k
    ),
    'streams', (
      select coalesce(jsonb_agg(jsonb_build_object('stream', stream, 'students', n, 'tested', tested, 'avg_diagnostic', avg_diag) order by n desc), '[]'::jsonb)
      from (
        select coalesce(nullif(p.stream, ''), 'not set') as stream, count(*) as n,
               count(r.diagnostic) as tested, round(avg(r.diagnostic)) as avg_diag
        from public.profiles p left join public.readiness r on r.user_id = p.id
        group by 1
      ) s
    ),
    'colleges', (
      select coalesce(jsonb_agg(jsonb_build_object('college', college, 'students', n, 'avg_diagnostic', avg_diag) order by n desc), '[]'::jsonb)
      from (
        select initcap(lower(trim(p.college))) as college, count(*) as n, round(avg(r.diagnostic)) as avg_diag
        from public.profiles p left join public.readiness r on r.user_id = p.id
        where trim(p.college) <> ''
        group by 1 order by count(*) desc limit 15
      ) c
    ),
    'heatmap', (
      select coalesce(jsonb_agg(jsonb_build_object('section', section, 'n', n, 'bands', bands, 'p25', p25, 'p50', p50, 'p75', p75, 'p90', p90) order by section), '[]'::jsonb)
      from (
        select section, count(*) as n,
          jsonb_build_array(
            count(*) filter (where score < 10), count(*) filter (where score >= 10 and score < 20),
            count(*) filter (where score >= 20 and score < 30), count(*) filter (where score >= 30 and score < 40),
            count(*) filter (where score >= 40 and score < 50), count(*) filter (where score >= 50 and score < 60),
            count(*) filter (where score >= 60 and score < 70), count(*) filter (where score >= 70 and score < 80),
            count(*) filter (where score >= 80 and score < 90), count(*) filter (where score >= 90)) as bands,
          percentile_cont(0.25) within group (order by score::float8) as p25,
          percentile_cont(0.5)  within group (order by score::float8) as p50,
          percentile_cont(0.75) within group (order by score::float8) as p75,
          percentile_cont(0.9)  within group (order by score::float8) as p90
        from scores where score is not null group by section
      ) h
    ),
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', question_id, 'answered', n, 'pass_rate', pass_rate, 'avg_time_s', avg_time_s,
        'discrimination', d_index, 'point_biserial', pbis, 'shown', shown
      ) order by question_id), '[]'::jsonb)
      from (
        select r.question_id, count(*) as n,
          round(100.0 * avg(r.correct::int)) as pass_rate,
          round(avg(r.time_ms) / 1000.0) as avg_time_s,
          -- upper-lower index: pass rate in the top 27 % of test-takers minus the bottom 27 %
          round((avg(r.correct::int) filter (where k.pr >= 0.73) - avg(r.correct::int) filter (where k.pr <= 0.27))::numeric, 2) as d_index,
          round(corr(r.correct::int, k.overall)::numeric, 2) as pbis,
          (select coalesce(sum(h.times_seen), 0) from public.user_question_history h where h.question_id = r.question_id) as shown
        from public.aptitude_responses r join ranked k on k.id = r.attempt_id
        group by r.question_id
      ) i
    ),
    'exposure', (                                     -- shown-but-never-answered counts too (timeouts)
      select coalesce(jsonb_object_agg(question_id, shown), '{}'::jsonb)
      from (select question_id, sum(times_seen) as shown from public.user_question_history group by question_id) e
    )
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_analytics(integer) from public, anon;
grant execute on function public.admin_analytics(integer) to authenticated;

notify pgrst, 'reload schema';

-- ───────────────────────────── Make someone an admin (run separately, with their email):
-- update auth.users
--    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"user_role":"admin"}'
--  where email = 'you@example.com';
-- Then that person signs out and signs in again. To remove: raw_app_meta_data - 'user_role'.
