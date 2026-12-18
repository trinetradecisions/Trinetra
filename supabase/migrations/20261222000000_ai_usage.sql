-- TRINETRA: cost meter (run AFTER 20261221000000_payments.sql). Safe to run more than once.
-- ai_usage_daily: what the AI services cost, summed per day (India time), student and feature, written by the server
-- after each request (lib/meter.ts). Only admins can read it; the ops console shows cost per interview from it.
-- Rows of a deleted student go with the account.

create table if not exists public.ai_usage_daily (
  day           date not null default (now() at time zone 'Asia/Kolkata')::date,
  user_id       uuid not null references auth.users (id) on delete cascade,
  feature       text not null,
  requests      integer not null default 0,
  gemini_calls  integer not null default 0,
  input_tokens  bigint not null default 0,
  audio_tokens  bigint not null default 0,
  output_tokens bigint not null default 0,
  voice_chars   bigint not null default 0,
  cost_inr      numeric(12, 4) not null default 0,
  primary key (day, user_id, feature)
);
create index if not exists ai_usage_daily_day on public.ai_usage_daily (day);

alter table public.ai_usage_daily enable row level security;
drop policy if exists "ai_usage_daily: admin read" on public.ai_usage_daily;
create policy "ai_usage_daily: admin read" on public.ai_usage_daily for select to authenticated using ((select public.is_admin()));

-- Add one request's usage. Requests with no student (rare) are skipped.
create or replace function public.add_ai_usage(p_user uuid, p_feature text, p_calls integer, p_input bigint, p_audio bigint,
                                               p_output bigint, p_chars bigint, p_cost numeric)
returns void
language sql security definer set search_path = public as $$
  insert into ai_usage_daily (user_id, feature, requests, gemini_calls, input_tokens, audio_tokens, output_tokens, voice_chars, cost_inr)
  select p_user, left(p_feature, 40), 1, p_calls, p_input, p_audio, p_output, p_chars, p_cost
  where p_user is not null
  on conflict (day, user_id, feature) do update set
    requests      = ai_usage_daily.requests + 1,
    gemini_calls  = ai_usage_daily.gemini_calls + excluded.gemini_calls,
    input_tokens  = ai_usage_daily.input_tokens + excluded.input_tokens,
    audio_tokens  = ai_usage_daily.audio_tokens + excluded.audio_tokens,
    output_tokens = ai_usage_daily.output_tokens + excluded.output_tokens,
    voice_chars   = ai_usage_daily.voice_chars + excluded.voice_chars,
    cost_inr      = ai_usage_daily.cost_inr + excluded.cost_inr;
$$;
revoke all on function public.add_ai_usage(uuid, text, integer, bigint, bigint, bigint, bigint, numeric) from public, anon, authenticated;

-- Totals per feature for the last p_days days, plus one row with feature = null for everything. Runs with the caller's
-- rights, so only admins see anything.
create or replace function public.ai_usage_summary(p_days integer)
returns table (feature text, requests bigint, students bigint, gemini_calls bigint, input_tokens bigint, audio_tokens bigint,
               output_tokens bigint, voice_chars bigint, cost_inr numeric)
language sql stable security invoker set search_path = public as $$
  select feature, sum(requests)::bigint, count(distinct user_id)::bigint, sum(gemini_calls)::bigint, sum(input_tokens)::bigint,
         sum(audio_tokens)::bigint, sum(output_tokens)::bigint, sum(voice_chars)::bigint, sum(cost_inr)
  from ai_usage_daily
  where day > (now() at time zone 'Asia/Kolkata')::date - p_days
  group by grouping sets ((feature), ());
$$;

notify pgrst, 'reload schema';
