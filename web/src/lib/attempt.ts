import "server-only";
import {
  GRACE_MS,
  byId,
  diagnosticScore,
  estimate,
  fillNotReached,
  finalResult,
  focusAreas,
  interviewLevel,
  notReachedCount,
  review,
  type AttemptState,
} from "./aptitude";
import type { CompanyType, Stage, Track } from "./db";
import type { createAdminClient, createClient } from "./supabase/server";

type Admin = ReturnType<typeof createAdminClient>;
type UserClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Attempt lifecycle shared by /api/aptitude/start, /answer and /sync: the strict timer, scoring one answer,
 * zero-repeat bookkeeping and finishing a stage (scores, readiness, review, percentiles).
 */

export interface AttemptRecord {
  id: string;
  state: AttemptState;
  target_role: string;
  company_type: string;
  track: string;
  /** Autosaved pick for the question on screen (separate column, so autosave never races the engine state). */
  draft?: Draft | null;
}
export interface Draft {
  q: string;
  c: number | null;
  at: number;
}
export const ATTEMPT_SELECT = "id, status, state, target_role, company_type, track, draft";

/** The autosaved pick, if it belongs to the question on screen. */
export const draftFor = (att: AttemptRecord) => (att.draft && att.draft.q === att.state.current?.id ? att.draft : null);

/** Past the hard stop (with a small allowance for network delay). Attempts from before the timer have no deadline. */
export const isExpired = (state: AttemptState, now = Date.now()) => state.deadline != null && now > state.deadline + GRACE_MS;

/** Remember that this student has been shown a question (zero-repeat). Never blocks the test if it fails. */
export async function markSeen(admin: Admin, userId: string, questionId: string, stage: Stage, attemptId: string) {
  const { error } = await admin.rpc("record_question_seen", { p_user: userId, p_question: questionId, p_stage: stage, p_attempt: attemptId });
  if (error) console.warn("record_question_seen:", error.message);
}

/** Questions this student has already seen, oldest first. */
export async function seenQuestions(admin: Admin, userId: string): Promise<string[]> {
  const { data, error } = await admin.from("user_question_history").select("question_id").eq("user_id", userId).order("last_seen_at", { ascending: true }).limit(2000);
  if (error) {
    console.warn("user_question_history:", error.message);
    return [];
  }
  return (data as { question_id: string }[]).map((r) => r.question_id);
}

/** Score the current question with `choice` (-1 = skipped / unanswered) and store the response. False if already recorded. */
export async function recordAnswer(admin: Admin, userId: string, att: AttemptRecord, choice: number): Promise<boolean> {
  const state = att.state;
  const it = state.current && byId(state.current.id);
  if (!it) return false;
  const correct = choice === it.answer;
  const timeMs = Math.min(Math.max(Date.now() - state.current!.askedAt, 0), 30 * 60_000);
  state.results.push({ id: it.id, section: it.section, correct, chosen: choice });
  const ability = estimate(state.prior, state.results.filter((r) => r.section === it.section));
  // The unique (attempt_id, question_id) key stops a double submit from being scored twice.
  const { error } = await admin.from("aptitude_responses").insert({
    attempt_id: att.id,
    user_id: userId,
    question_id: it.id,
    section: it.section,
    topic: it.topic,
    difficulty: it.difficulty,
    chosen: choice < 0 ? null : choice,
    correct,
    time_ms: timeMs,
    ability_after: Math.round(ability * 100) / 100,
  });
  if (error) {
    state.results.pop();
    return false;
  }
  state.current = null;
  return true;
}

/**
 * Time ran out: the question on screen is scored with the last autosaved pick (only if it was saved before the deadline),
 * every question not reached counts as unanswered, then the stage is finished.
 */
export async function expire(admin: Admin, supabase: UserClient, userId: string, att: AttemptRecord) {
  const state = att.state;
  if (state.current) {
    const d = draftFor(att);
    const savedInTime = d?.c != null && state.deadline != null && d.at <= state.deadline + GRACE_MS;
    await recordAnswer(admin, userId, att, savedInTime ? d!.c! : -1);
    state.current = null;
  }
  fillNotReached(state);
  return finish(admin, supabase, userId, att, "timeout");
}

/** Student percentiles (needs migration 4). Null when unavailable. */
export async function percentiles(supabase: UserClient) {
  const { data, error } = await supabase.rpc("my_percentiles");
  if (error) {
    console.warn("my_percentiles:", error.message);
    return null;
  }
  return data as Percentiles;
}
export interface Percentiles {
  general?: { n: number; overall: number | null; quant: number | null; logical: number | null; verbal: number | null; sjt: number | null };
  domain?: { n: number; track: string; overall: number | null };
}

/** Score the stage, save it, retune the interview level, and return what the result screen needs. */
export async function finish(admin: Admin, supabase: UserClient, userId: string, att: AttemptRecord, endedBy: "submitted" | "timeout") {
  const state = att.state;
  state.current = null;
  const track = (state.track ?? ((att.track as Track | "") || "software")) as Track;
  const result = finalResult(state, att.target_role, att.company_type as CompanyType, track);
  const { stage, ...scores } = result;
  const now = new Date().toISOString();
  await admin
    .from("aptitude_attempts")
    .update({ state, status: "completed", completed_at: now, last_sync_at: now, ended_by: endedBy, ...scores })
    .eq("id", att.id);

  // "*" so this still works before the game-round migration adds readiness.games.
  const { data: prev } = await admin.from("readiness").select("*").eq("user_id", userId).maybeSingle();
  const aptitude = stage === "general" ? result.overall : ((prev?.aptitude as number | null) ?? null);
  const domain = result.stage === "domain" ? result.domain : ((prev?.domain as number | null) ?? null);
  const diagnostic = diagnosticScore(aptitude, domain, (prev?.games as number | null) ?? null);
  const interviewAvg = (prev?.interview_avg as number | null) ?? null;
  const level = interviewLevel(diagnostic, interviewAvg);
  const focus = focusAreas(result, (prev?.focus_areas as string[] | null) ?? []);
  await admin.from("readiness").upsert({
    user_id: userId,
    ...(result.stage === "general"
      ? { quant: result.quant, logical: result.logical, verbal: result.verbal, sjt: result.sjt, aptitude: result.overall }
      : { domain: result.domain, track: result.track }),
    diagnostic,
    interview_level: level,
    focus_areas: focus,
    updated_at: now,
  });

  return {
    done: true as const,
    attemptId: att.id,
    endedBy,
    notReached: notReachedCount(state),
    result: { ...result, diagnostic, interview_level: level, focus_areas: focus },
    review: review(state),
    percentiles: await percentiles(supabase),
  };
}
