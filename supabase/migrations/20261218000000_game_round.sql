-- TRINETRA: the game round of the diagnostic (run AFTER 20261206000000_admin_timer_history.sql). Safe to run more than once.
--
-- One row per game round (Digit Lock + Rule Shift, 5 minutes each). The server generates the puzzles and checks every
-- answer; the puzzles, answers and timing live in "state", which students cannot read. Students can read the scores.
-- readiness.games holds the latest round score; it counts 20% of the diagnostic (45% general, 35% domain, 20% games).

create table if not exists public.game_rounds (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  status       text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  state        jsonb not null default '{}'::jsonb,   -- server-only: puzzles, answers, levels, deadlines
  digit_lock   smallint,                           -- 0-100
  rule_shift   smallint,                           -- 0-100
  overall      smallint,                           -- average of the two games
  ended_by     text,                               -- 'completed' or 'timeout'
  started_at   timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists game_rounds_user on public.game_rounds (user_id, started_at desc);

alter table public.game_rounds enable row level security;

drop policy if exists "game_rounds: read own" on public.game_rounds;
create policy "game_rounds: read own" on public.game_rounds for select to authenticated using ((select auth.uid()) = user_id);
-- No write policies: only the server writes rounds.

-- "state" holds the answers: revoke the table and grant back every other column.
revoke select on public.game_rounds from authenticated, anon;
grant select (id, user_id, status, digit_lock, rule_shift, overall, ended_by, started_at, completed_at)
  on public.game_rounds to authenticated;

-- Admins (ops console) can read every round, like the other assessment tables.
drop policy if exists "game_rounds: admin read" on public.game_rounds;
create policy "game_rounds: admin read" on public.game_rounds for select to authenticated using ((select public.is_admin()));

alter table public.readiness add column if not exists games smallint;  -- latest game round score, 0-100

notify pgrst, 'reload schema';
