-- TRINETRA: free-plan limits (run AFTER 20261223000000_target_tracks.sql). Safe to run more than once.
--
-- Free students get 1 resume check and 1 target job (a job description read and turned into a plan), for good.
-- Students with a paid pack or pass (credit_grants) are not limited. Removing a job does not give the free use back.
--
-- feature_uses  how many times each student has used a limited feature (counted only when it succeeds).
-- Written only by the server; students read their own rows.

create table if not exists public.feature_uses (
  user_id    uuid not null references auth.users (id) on delete cascade,
  feature    text not null check (feature in ('resume-check', 'target-job')),
  uses       integer not null default 0 check (uses >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, feature)
);

alter table public.feature_uses enable row level security;
drop policy if exists "feature_uses: read own" on public.feature_uses;
create policy "feature_uses: read own" on public.feature_uses for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "feature_uses: admin read" on public.feature_uses;
create policy "feature_uses: admin read" on public.feature_uses for select to authenticated using ((select public.is_admin()));

-- Count one use (atomic).
create or replace function public.count_feature_use(p_user uuid, p_feature text)
returns integer
language sql
security definer
set search_path = ''
as $$
  insert into public.feature_uses as f (user_id, feature, uses) values (p_user, p_feature, 1)
  on conflict (user_id, feature) do update set uses = f.uses + 1, updated_at = now()
  returning uses;
$$;
revoke all on function public.count_feature_use(uuid, text) from public, anon, authenticated;
grant execute on function public.count_feature_use(uuid, text) to service_role;

-- Existing students: what they have already used counts (run once; re-runs never lower a count).
insert into public.feature_uses (user_id, feature, uses)
select user_id, 'resume-check', 1 from public.resume_checks
on conflict (user_id, feature) do update set uses = greatest(public.feature_uses.uses, excluded.uses);
insert into public.feature_uses (user_id, feature, uses)
select user_id, 'target-job', count(*)::integer from public.dream_jobs group by user_id
on conflict (user_id, feature) do update set uses = greatest(public.feature_uses.uses, excluded.uses);

notify pgrst, 'reload schema';
