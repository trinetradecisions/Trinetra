-- MockPanel: multi-stream diagnostic funnel (run AFTER 20261205000000_init.sql).
-- Safe to run more than once: every change checks whether it already exists.
--
--   * profiles: stream (engineering / business / commerce / arts / science / other), degree, earlier degrees, wider branch.
--   * Stage 1 general aptitude gains a Situational Judgement (SJT) section.
--   * Stage 2 domain assessment: one adaptive section on the student's role track
--     (software, core engineering, business, finance, people & communication).
--   * readiness stores SJT, domain and the combined diagnostic score that sets the interview level.
-- RLS is unchanged: students still read only their own rows and never write scores.

-- ─────────────────────────────────────────────────────────────── profiles

alter table public.profiles add column if not exists stream text not null default '';
alter table public.profiles add column if not exists degree text not null default '';
-- Earlier / other degrees (e.g. the B.Tech before an MBA): [{degree, branch, college, year, score}], newest first.
-- The top-level degree / branch / college / grad_year / cgpa columns hold the current or highest degree.
alter table public.profiles add column if not exists education jsonb not null default '[]'::jsonb;

alter table public.profiles drop constraint if exists profiles_stream_check;
alter table public.profiles add constraint profiles_stream_check
  check (stream in ('', 'engineering', 'business', 'commerce', 'arts', 'science', 'other'));
alter table public.profiles drop constraint if exists profiles_degree_check;
alter table public.profiles add constraint profiles_degree_check check (char_length(degree) <= 60);
alter table public.profiles drop constraint if exists profiles_education_check;
alter table public.profiles add constraint profiles_education_check
  check (jsonb_typeof(education) = 'array' and jsonb_array_length(education) <= 6);
-- Specialisations outside engineering are longer ("Accounting & Finance", "Journalism & Mass Communication").
alter table public.profiles drop constraint if exists profiles_branch_check;
alter table public.profiles add constraint profiles_branch_check check (char_length(branch) <= 60);

-- ─────────────────────────────────────────────────────────────── aptitude attempts: stages and tracks

alter table public.aptitude_attempts add column if not exists stage text not null default 'general';
alter table public.aptitude_attempts add column if not exists track text not null default '';
alter table public.aptitude_attempts add column if not exists sjt smallint;
alter table public.aptitude_attempts add column if not exists domain smallint;

alter table public.aptitude_attempts drop constraint if exists aptitude_attempts_stage_check;
alter table public.aptitude_attempts add constraint aptitude_attempts_stage_check check (stage in ('general', 'domain'));
alter table public.aptitude_attempts drop constraint if exists aptitude_attempts_track_check;
alter table public.aptitude_attempts add constraint aptitude_attempts_track_check
  check (track in ('', 'software', 'core', 'business', 'finance', 'people'));
alter table public.aptitude_attempts drop constraint if exists aptitude_attempts_sjt_check;
alter table public.aptitude_attempts add constraint aptitude_attempts_sjt_check check (sjt between 0 and 100);
alter table public.aptitude_attempts drop constraint if exists aptitude_attempts_domain_check;
alter table public.aptitude_attempts add constraint aptitude_attempts_domain_check check (domain between 0 and 100);

create index if not exists aptitude_attempts_stage_idx on public.aptitude_attempts (user_id, stage, started_at desc);

-- The engine "state" column stays hidden from students: re-grant every other column, including the new ones.
revoke select on public.aptitude_attempts from authenticated, anon;
grant select (id, user_id, target_role, company_type, level, status, stage, track, quant, logical, verbal, sjt, domain,
              overall, weak_topics, started_at, completed_at) on public.aptitude_attempts to authenticated;

-- Responses can now belong to the SJT and domain sections.
alter table public.aptitude_responses drop constraint if exists aptitude_responses_section_check;
alter table public.aptitude_responses add constraint aptitude_responses_section_check
  check (section in ('quant', 'logical', 'verbal', 'sjt', 'domain'));

-- ─────────────────────────────────────────────────────────────── readiness

alter table public.readiness add column if not exists sjt smallint;
alter table public.readiness add column if not exists domain smallint;
alter table public.readiness add column if not exists track text not null default '';
alter table public.readiness add column if not exists diagnostic smallint; -- stage 1 + stage 2 combined, 0-100

-- Make the API see the new columns straight away.
notify pgrst, 'reload schema';
