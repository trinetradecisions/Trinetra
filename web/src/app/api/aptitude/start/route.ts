import { DURATION_S, byId, pickNext, priorFor, publicQuestion, routeTrack, toShown, type AttemptState } from "@/lib/aptitude";
import { ATTEMPT_SELECT, draftFor, expire, markSeen, seenQuestions, type AttemptRecord } from "@/lib/attempt";
import type { ProfileRow, Stage } from "@/lib/db";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Start (or resume) a diagnostic stage. Body: { stage?: "general" | "domain", restart?: boolean }.
 *   general = stage 1 aptitude (quant, logical, verbal, situational judgement), for everyone.
 *   domain  = stage 2, routed by target role / stream / branch to one track (see routeTrack).
 * Strict timer: each stage has a hard deadline that keeps running while the tab is closed. Resuming returns the same
 * question, the autosaved pick and the exact time left; resuming after the deadline finishes the stage instead.
 * Zero-repeat: questions the student saw in earlier attempts are left out (see pickNext).
 * Returns the current question without its answer. All writes use the admin client after the user check.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { user, supabase } = auth;
  const body = (await req.json().catch(() => ({}))) as { restart?: boolean; stage?: string };
  const stage: Stage = body.stage === "domain" ? "domain" : "general";
  const admin = createAdminClient();

  const { data: open } = await admin
    .from("aptitude_attempts")
    .select(`${ATTEMPT_SELECT}, stage`)
    .eq("user_id", user.id)
    .eq("status", "in_progress")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (open && !body.restart && open.stage === stage) {
    const att = open as AttemptRecord;
    const state = att.state;
    const it = state.current && byId(state.current.id);
    // Attempts made before the two-stage funnel (no state.stage) or before the strict timer (no deadline) start again.
    if (it && state.stage && state.deadline) {
      if (Date.now() > state.deadline) return Response.json(await expire(admin, supabase, user.id, att));
      await admin.from("aptitude_attempts").update({ last_sync_at: new Date().toISOString() }).eq("id", att.id);
      return Response.json({
        attemptId: att.id,
        question: publicQuestion(it, state.results.length, state),
        resumed: true,
        locked: state.results.length,
        draft: (() => {
          const c = draftFor(att)?.c;
          return c == null ? null : toShown(state, it, c);
        })(),
        deadline: new Date(state.deadline).toISOString(),
        serverNow: Date.now(),
      });
    }
  }
  if (open) await admin.from("aptitude_attempts").update({ status: "abandoned", ended_by: "abandoned" }).eq("id", open.id);

  const [{ data: p }, seen] = await Promise.all([
    supabase.from("profiles").select("target_role, company_type, experience_level, stream, branch").eq("id", user.id).maybeSingle(),
    seenQuestions(admin, user.id),
  ]);
  const profile = (p ?? {}) as Partial<ProfileRow>;
  const level = profile.experience_level ?? "fresher";
  const company = profile.company_type ?? "any";
  const track = routeTrack(profile.target_role ?? "", profile.stream ?? "", profile.branch ?? "");

  const startedAt = Date.now();
  const deadline = startedAt + DURATION_S[stage] * 1000;
  const state: AttemptState = { stage, track, prior: priorFor(level, company), results: [], current: null, deadline, seen, shuffle: crypto.randomUUID() };
  const first = pickNext(state);
  if (!first) return Response.json({ error: "No questions available for this stage." }, { status: 500 });
  state.current = { id: first.id, askedAt: startedAt };

  const { data, error } = await admin
    .from("aptitude_attempts")
    .insert({
      user_id: user.id,
      target_role: profile.target_role ?? "",
      company_type: company,
      level,
      stage,
      track: stage === "domain" ? track : "",
      state,
      started_at: new Date(startedAt).toISOString(),
      duration_s: DURATION_S[stage],
      deadline_at: new Date(deadline).toISOString(),
      last_sync_at: new Date(startedAt).toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) {
    console.warn("aptitude start failed:", error?.message);
    return Response.json({ error: "Could not start the test. Please try again." }, { status: 500 });
  }
  await markSeen(admin, user.id, first.id, stage, data.id);
  return Response.json({
    attemptId: data.id,
    question: publicQuestion(first, 0, state),
    resumed: false,
    locked: 0,
    draft: null,
    deadline: new Date(deadline).toISOString(),
    serverNow: Date.now(),
  });
}
