-- TRINETRA: target jobs with separate tracks (run AFTER 20261222000000_ai_usage.sql). Safe to run more than once.
--
-- A student can prepare for up to 3 target jobs (their saved dream_jobs). The active job's weekly plan lives in
-- prep_plans as before; when the student switches job, the plan they leave is parked here and the new job's plan is
-- brought back, so each job keeps its own plan, interview date and ticked tasks (ticks stay in plan_progress under the
-- parked plan's version).
--
-- track_plans  one parked plan per student per track: track = the dream job's id, or 'general' (no job, profile role).
-- Written only by the server after it checks who the student is; students read their own rows.

create table if not exists public.track_plans (
  user_id        uuid not null references auth.users (id) on delete cascade,
  track          text not null check (char_length(track) <= 64),
  answers        jsonb not null,
  plan           jsonb not null,
  interview_date date,
  updated_at     timestamptz not null default now(),
  primary key (user_id, track)
);

alter table public.track_plans enable row level security;
drop policy if exists "track_plans: read own" on public.track_plans;
create policy "track_plans: read own" on public.track_plans for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "track_plans: admin read" on public.track_plans;
create policy "track_plans: admin read" on public.track_plans for select to authenticated using ((select public.is_admin()));

notify pgrst, 'reload schema';
