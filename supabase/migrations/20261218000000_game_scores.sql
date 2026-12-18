-- TRINETRA: practice game scores (run AFTER 20261206000000_admin_timer_history.sql). Safe to run more than once.
--
-- One row per finished run of a practice game (Digit Lock, Rule Shift, more later) on /aptitude/games.
-- Written only by the server after it checks who the student is; students can read their own rows.
-- The games still work without this table (scores are just not saved).

create table if not exists public.game_scores (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  game        text not null check (game in ('digit-lock', 'rule-shift')),
  points      int  not null check (points >= 0),
  correct     int  not null check (correct >= 0),
  attempted   int  not null check (attempted >= correct),
  max_level   int  not null check (max_level between 1 and 6),
  avg_ms      int  not null default 0,               -- average time per correct answer
  duration_s  int  not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists game_scores_user_game on public.game_scores (user_id, game, created_at desc);

alter table public.game_scores enable row level security;

drop policy if exists "game_scores: read own" on public.game_scores;
create policy "game_scores: read own" on public.game_scores for select to authenticated using ((select auth.uid()) = user_id);
-- No write policies: only the server writes scores.

notify pgrst, 'reload schema';
