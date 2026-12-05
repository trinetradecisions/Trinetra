-- MockPanel: initial schema, Row-Level Security and storage rules.
-- Run once in Supabase: Dashboard → SQL Editor → paste this file → Run (or `supabase db push` with the CLI).
--
-- Security model
--   * Every table has RLS ON. Students can READ only their own rows.
--   * Students can WRITE only what is theirs to edit: their profile and their projects/experience.
--   * Anything that is a score or a judgement (aptitude attempts/answers, readiness, interview reports, parsed resumes)
--     is written ONLY by the server with the secret key after it has verified the user, so students cannot fake results.
--   * Resume PDFs live in a PRIVATE storage bucket, one folder per user id.

-- ─────────────────────────────────────────────────────────────── helpers

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ─────────────────────────────────────────────────────────────── profiles (one per student)

create table if not exists public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  full_name        text not null default '' check (char_length(full_name) <= 80),
  college          text not null default '' check (char_length(college) <= 120),
  branch           text not null default '' check (char_length(branch) <= 40),
  grad_year        text not null default '' check (char_length(grad_year) <= 20),   -- "Final", "Pre-final", "2027"...
  target_role      text not null default '' check (char_length(target_role) <= 80), -- "Software developer"
  company_type     text not null default 'any' check (company_type in ('service', 'product', 'any')),
  experience_level text not null default 'fresher' check (experience_level in ('fresher', 'intern', 'experienced')),
  skills           text[] not null default '{}' check (cardinality(skills) <= 60),
  domains          text[] not null default '{}' check (cardinality(domains) <= 20), -- "web", "data", "embedded"...
  cgpa             text not null default '' check (char_length(cgpa) <= 20),
  coding_score     text not null default '' check (char_length(coding_score) <= 60),
  summary          text not null default '' check (char_length(summary) <= 4000),  -- résumé summary / extra notes
  notes            text not null default '' check (char_length(notes) <= 1000),
  onboarded        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create an empty profile for every new sign-up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
create policy "profiles: read own"   on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
-- No insert/delete policy: rows are created by the trigger and removed with the auth user.

-- ─────────────────────────────────────────────────────────────── experiences (projects, internships, jobs...)

create table if not exists public.experiences (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null default 'project' check (kind in ('project', 'internship', 'job', 'hackathon', 'certification', 'other')),
  title      text not null check (char_length(title) between 1 and 120),
  org        text not null default '' check (char_length(org) <= 120),
  summary    text not null default '' check (char_length(summary) <= 1500),
  role       text not null default '' check (char_length(role) <= 300),   -- what the student personally did
  tech       text[] not null default '{}' check (cardinality(tech) <= 30),
  domain     text not null default '' check (char_length(domain) <= 60),
  period     text not null default '' check (char_length(period) <= 60),
  source     text not null default 'manual' check (source in ('manual', 'resume')),
  sort       int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists experiences_user_idx on public.experiences (user_id, sort);

alter table public.experiences enable row level security;
create policy "experiences: read own"   on public.experiences for select to authenticated using ((select auth.uid()) = user_id);
create policy "experiences: insert own" on public.experiences for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "experiences: update own" on public.experiences for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "experiences: delete own" on public.experiences for delete to authenticated using ((select auth.uid()) = user_id);

-- ─────────────────────────────────────────────────────────────── resumes (uploaded PDFs + what we extracted)

create table if not exists public.resumes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  storage_path text not null,                        -- "<user_id>/<uuid>.pdf" in the private "resumes" bucket
  file_name    text not null default '',
  size_bytes   int not null default 0,
  status       text not null default 'uploaded' check (status in ('uploaded', 'parsed', 'failed')),
  parsed       jsonb,                                -- structured extraction (see src/lib/resume.ts)
  error        text,
  created_at   timestamptz not null default now()
);
create index if not exists resumes_user_idx on public.resumes (user_id, created_at desc);

alter table public.resumes enable row level security;
create policy "resumes: read own"   on public.resumes for select to authenticated using ((select auth.uid()) = user_id);
create policy "resumes: delete own" on public.resumes for delete to authenticated using ((select auth.uid()) = user_id);
-- Inserts/updates come from the server (parse pipeline) with the secret key.

-- ─────────────────────────────────────────────────────────────── aptitude (adaptive diagnostic)

create table if not exists public.aptitude_attempts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  target_role  text not null default '',
  company_type text not null default 'any',
  level        text not null default 'fresher',
  status       text not null default 'in_progress' check (status in ('in_progress', 'completed', 'abandoned')),
  state        jsonb not null default '{}'::jsonb,  -- server-only engine state (abilities, asked items, current item)
  quant        smallint check (quant between 0 and 100),
  logical      smallint check (logical between 0 and 100),
  verbal       smallint check (verbal between 0 and 100),
  overall      smallint check (overall between 0 and 100),
  weak_topics  text[] not null default '{}',
  started_at   timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists aptitude_attempts_user_idx on public.aptitude_attempts (user_id, started_at desc);

create table if not exists public.aptitude_responses (
  id           bigint generated always as identity primary key,
  attempt_id   uuid not null references public.aptitude_attempts (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  question_id  text not null,
  section      text not null check (section in ('quant', 'logical', 'verbal')),
  topic        text not null default '',
  difficulty   smallint not null check (difficulty between 1 and 5),
  chosen       smallint,                           -- null = skipped / timed out
  correct      boolean not null,
  time_ms      int not null default 0,
  ability_after real,
  created_at   timestamptz not null default now(),
  unique (attempt_id, question_id)
);
create index if not exists aptitude_responses_attempt_idx on public.aptitude_responses (attempt_id);

alter table public.aptitude_attempts  enable row level security;
alter table public.aptitude_responses enable row level security;
create policy "attempts: read own"  on public.aptitude_attempts  for select to authenticated using ((select auth.uid()) = user_id);
create policy "responses: read own" on public.aptitude_responses for select to authenticated using ((select auth.uid()) = user_id);
-- No write policies: only the server scores answers.

-- Students must never see the engine state (it holds the current question id and timing). A column-level revoke is not
-- enough while the table-level grant exists, so revoke the table and grant back every column except "state".
revoke select on public.aptitude_attempts from authenticated, anon;
grant select (id, user_id, target_role, company_type, level, status, quant, logical, verbal, overall, weak_topics,
              started_at, completed_at) on public.aptitude_attempts to authenticated;

-- ─────────────────────────────────────────────────────────────── readiness (one row per student, drives interview difficulty)

create table if not exists public.readiness (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  quant           smallint,
  logical         smallint,
  verbal          smallint,
  aptitude        smallint,                        -- overall aptitude 0-100
  interview_avg   smallint,                        -- average of recent mock interview scores
  interview_level smallint not null default 2 check (interview_level between 1 and 3), -- 1 foundation, 2 standard, 3 stretch
  focus_areas     text[] not null default '{}',
  updated_at      timestamptz not null default now()
);

alter table public.readiness enable row level security;
create policy "readiness: read own" on public.readiness for select to authenticated using ((select auth.uid()) = user_id);

-- ─────────────────────────────────────────────────────────────── interviews (voice mock interviews + reports)

create table if not exists public.interviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  level       smallint not null default 2,
  profile     jsonb not null,                      -- snapshot of the profile used for this interview
  plan        jsonb,
  turns       jsonb not null,
  metrics     jsonb not null,
  report      jsonb not null,
  overall     smallint not null check (overall between 0 and 100),
  weak_areas  text[] not null default '{}',
  created_at  timestamptz not null default now()
);
create index if not exists interviews_user_idx on public.interviews (user_id, created_at desc);

alter table public.interviews enable row level security;
create policy "interviews: read own"   on public.interviews for select to authenticated using ((select auth.uid()) = user_id);
create policy "interviews: delete own" on public.interviews for delete to authenticated using ((select auth.uid()) = user_id);

-- ─────────────────────────────────────────────────────────────── storage: private resume PDFs

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];

-- Each student can only touch files inside a folder named after their own user id: resumes/<user_id>/<file>.pdf
create policy "resumes bucket: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "resumes bucket: read own" on storage.objects for select to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "resumes bucket: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
