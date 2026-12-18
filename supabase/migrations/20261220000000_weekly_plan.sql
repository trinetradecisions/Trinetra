-- TRINETRA: weekly preparation plan (run AFTER 20261219000000_dream_job_plan.sql). Safe to run more than once.
--
-- prep_plans  one per student: their questionnaire answers (interview date, time per day, days a week, the round that
--             worries them, their level in each concept) and the week-by-week plan built from them. Rebuilding the
--             plan replaces the row; its tasks are ticked in plan_progress as "wk:<plan version>:<task id>".
-- Written only by the server after it checks who the student is; students read their own row.

create table if not exists public.prep_plans (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  answers        jsonb not null,
  plan           jsonb not null,
  interview_date date,
  dream_job_id   uuid references public.dream_jobs (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

alter table public.prep_plans enable row level security;
drop policy if exists "prep_plans: read own" on public.prep_plans;
create policy "prep_plans: read own" on public.prep_plans for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "prep_plans: admin read" on public.prep_plans;
create policy "prep_plans: admin read" on public.prep_plans for select to authenticated using ((select public.is_admin()));

notify pgrst, 'reload schema';
