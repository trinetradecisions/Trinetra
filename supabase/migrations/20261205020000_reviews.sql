-- TRINETRA: saved personal reviews (run AFTER 20261205010000_multistream.sql). Safe to run more than once.
--
-- One row per student: the latest "Your review" (honest profile review, strengths, what to work on with remedies,
-- roles that suit them, a 4-week plan). Written only by the server after it checks who the student is;
-- students can read their own row. The app still works without this table (the review is just not cached).

create table if not exists public.reviews (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  basis      text not null default '',           -- fingerprint of the inputs, to tell when the review is out of date
  provider   text not null default 'rules',      -- 'gemini' or 'rules' (fallback when the AI is unavailable)
  created_at timestamptz not null default now()
);

alter table public.reviews enable row level security;

drop policy if exists "reviews: read own" on public.reviews;
create policy "reviews: read own" on public.reviews for select to authenticated using ((select auth.uid()) = user_id);
-- No write policies: only the server writes reviews.

notify pgrst, 'reload schema';
