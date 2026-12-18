-- TRINETRA: dream job, saved resume checks and the preparation plan
-- (run AFTER 20261218000000_game_round.sql). Safe to run more than once.
--
-- dream_jobs     a job description the student is preparing for (pasted or from a PDF), the AI's reading of it and the
--                skill gap. One is "active": it shapes the plan, the resume check and the voice interview.
-- resume_checks  the student's latest resume check result (issues, keywords, rewrites). The plain-text copy of the resume is NOT stored.
-- plan_progress  plan steps the student ticked off by hand (most steps tick themselves from their results).
-- All three are written only by the server after it checks who the student is; students read their own rows.

create table if not exists public.dream_jobs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  title       text not null default '',
  company     text not null default '',
  jd_text     text not null check (char_length(jd_text) <= 8000),
  jd_hash     text not null,                       -- sha-256 of the normalised JD: the same campus JD is analysed once
  analysis    jsonb not null,                      -- role, level, must/nice skills, responsibilities, rounds, tips
  provider    text not null default 'gemini',      -- 'gemini' or 'rules'
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists dream_jobs_user on public.dream_jobs (user_id, created_at desc);
create index if not exists dream_jobs_hash on public.dream_jobs (jd_hash, created_at desc);
-- At most one active dream job per student.
create unique index if not exists dream_jobs_one_active on public.dream_jobs (user_id) where is_active;

alter table public.dream_jobs enable row level security;
drop policy if exists "dream_jobs: read own" on public.dream_jobs;
create policy "dream_jobs: read own" on public.dream_jobs for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "dream_jobs: admin read" on public.dream_jobs;
create policy "dream_jobs: admin read" on public.dream_jobs for select to authenticated using ((select public.is_admin()));

create table if not exists public.resume_checks (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  result       jsonb not null,                     -- the AtsResult shown to the student (no resume text)
  score        smallint not null,
  dream_job_id uuid references public.dream_jobs (id) on delete set null,
  checked_at   timestamptz not null default now()
);
alter table public.resume_checks enable row level security;
drop policy if exists "resume_checks: read own" on public.resume_checks;
create policy "resume_checks: read own" on public.resume_checks for select to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.plan_progress (
  user_id  uuid not null references auth.users (id) on delete cascade,
  step     text not null check (char_length(step) <= 120),
  done_at  timestamptz not null default now(),
  primary key (user_id, step)
);
alter table public.plan_progress enable row level security;
drop policy if exists "plan_progress: read own" on public.plan_progress;
create policy "plan_progress: read own" on public.plan_progress for select to authenticated using ((select auth.uid()) = user_id);

-- No write policies on any of the three: only the server writes.

notify pgrst, 'reload schema';
