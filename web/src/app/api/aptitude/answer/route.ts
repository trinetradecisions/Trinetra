import {
  byId,
  diagnosticScore,
  estimate,
  finalResult,
  focusAreas,
  interviewLevel,
  pickNext,
  publicQuestion,
  review,
  type AttemptState,
} from "@/lib/aptitude";
import type { CompanyType, Track } from "@/lib/db";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Score one answer. Body: { attemptId, questionId, choice } (choice -1 = skipped / timed out).
 * The answer must be for the question the server asked last; time is measured on the server.
 * Returns the next question, or the final result + full review when the test is over (then readiness is updated).
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { user } = auth;
  const body = (await req.json().catch(() => ({}))) as { attemptId?: string; questionId?: string; choice?: number };
  const choice = Number.isInteger(body.choice) && body.choice! >= -1 && body.choice! <= 3 ? body.choice! : -1;
  if (typeof body.attemptId !== "string" || typeof body.questionId !== "string")
    return Response.json({ error: "Bad request." }, { status: 400 });

  const admin = createAdminClient();
  const { data: att } = await admin
    .from("aptitude_attempts")
    .select("id, status, state, target_role, company_type, track")
    .eq("id", body.attemptId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!att) return Response.json({ error: "Test not found." }, { status: 404 });
  if (att.status !== "in_progress") return Response.json({ error: "This test is already finished." }, { status: 409 });

  const state = att.state as AttemptState;
  const it = state.current && state.current.id === body.questionId ? byId(state.current.id) : undefined;
  if (!it) return Response.json({ error: "That question is no longer active. Reload the page to continue." }, { status: 409 });

  const correct = choice === it.answer;
  const timeMs = Math.min(Math.max(Date.now() - state.current!.askedAt, 0), 30 * 60_000);
  state.results.push({ id: it.id, section: it.section, correct, chosen: choice });
  const ability = estimate(state.prior, state.results.filter((r) => r.section === it.section));

  // The unique (attempt_id, question_id) key stops a double submit from being scored twice.
  const { error: rErr } = await admin.from("aptitude_responses").insert({
    attempt_id: att.id,
    user_id: user.id,
    question_id: it.id,
    section: it.section,
    topic: it.topic,
    difficulty: it.difficulty,
    chosen: choice < 0 ? null : choice,
    correct,
    time_ms: timeMs,
    ability_after: Math.round(ability * 100) / 100,
  });
  if (rErr) return Response.json({ error: "That answer was already recorded." }, { status: 409 });

  const next = pickNext(state);
  if (next) {
    state.current = { id: next.id, askedAt: Date.now() };
    await admin.from("aptitude_attempts").update({ state }).eq("id", att.id);
    return Response.json({ done: false, question: publicQuestion(next, state.results.length, state) });
  }

  // ── Finished: score, save, and retune the interview difficulty.
  state.current = null;
  const track = (state.track ?? ((att.track as Track | "") || "software")) as Track;
  const result = finalResult(state, att.target_role as string, att.company_type as CompanyType, track);
  const { stage, ...scores } = result;
  await admin
    .from("aptitude_attempts")
    .update({ state, status: "completed", completed_at: new Date().toISOString(), ...scores })
    .eq("id", att.id);

  const { data: prev } = await admin.from("readiness").select("aptitude, domain, interview_avg, focus_areas").eq("user_id", user.id).maybeSingle();
  const aptitude = stage === "general" ? result.overall : ((prev?.aptitude as number | null) ?? null);
  const domain = result.stage === "domain" ? result.domain : ((prev?.domain as number | null) ?? null);
  const diagnostic = diagnosticScore(aptitude, domain);
  const interviewAvg = (prev?.interview_avg as number | null) ?? null;
  const level = interviewLevel(diagnostic, interviewAvg);
  const focus = focusAreas(result, (prev?.focus_areas as string[] | null) ?? []);
  await admin.from("readiness").upsert({
    user_id: user.id,
    ...(result.stage === "general"
      ? { quant: result.quant, logical: result.logical, verbal: result.verbal, sjt: result.sjt, aptitude: result.overall }
      : { domain: result.domain, track: result.track }),
    diagnostic,
    interview_level: level,
    focus_areas: focus,
    updated_at: new Date().toISOString(),
  });

  return Response.json({
    done: true,
    attemptId: att.id,
    result: { ...result, diagnostic, interview_level: level, focus_areas: focus },
    review: review(state),
  });
}
