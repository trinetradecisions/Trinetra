import { byId, fillNotReached, pickNext, publicQuestion, toBank } from "@/lib/aptitude";
import { ATTEMPT_SELECT, expire, finish, isExpired, markSeen, recordAnswer, type AttemptRecord } from "@/lib/attempt";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Score one answer. Body: { attemptId, questionId, choice } (choice -1 = skipped).
 * The answer must be for the question the server asked last; time is measured on the server; answered questions are locked.
 * Strict timer: an answer that arrives after the deadline (plus a few seconds for the network) is not scored; the stage
 * is finished with the last autosaved pick instead (see expire).
 * Returns the next question, or the final result + full review (correct answers and explanations) when the stage is over.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { user, supabase } = auth;
  const body = (await req.json().catch(() => ({}))) as { attemptId?: string; questionId?: string; choice?: number };
  const choice = Number.isInteger(body.choice) && body.choice! >= -1 && body.choice! <= 3 ? body.choice! : -1;
  if (typeof body.attemptId !== "string" || typeof body.questionId !== "string")
    return Response.json({ error: "Bad request." }, { status: 400 });

  const admin = createAdminClient();
  const { data } = await admin
    .from("aptitude_attempts")
    .select(ATTEMPT_SELECT)
    .eq("id", body.attemptId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data) return Response.json({ error: "Test not found." }, { status: 404 });
  if (data.status !== "in_progress") return Response.json({ error: "This test is already finished." }, { status: 409 });
  const att = data as AttemptRecord & { status: string };
  const state = att.state;

  if (isExpired(state)) return Response.json(await expire(admin, supabase, user.id, att));

  if (!state.current || state.current.id !== body.questionId)
    return Response.json({ error: "That question is no longer active. Reload the page to continue." }, { status: 409 });
  // The client sends the position it showed; score and store the bank index.
  const it = byId(state.current.id);
  if (!it) return Response.json({ error: "That question is no longer active. Reload the page to continue." }, { status: 409 });
  if (!(await recordAnswer(admin, user.id, att, toBank(state, it, choice)))) return Response.json({ error: "That answer was already recorded." }, { status: 409 });

  // Arrived just after the deadline (inside the network allowance): this answer counts, then the stage ends.
  if (state.deadline != null && Date.now() > state.deadline) {
    fillNotReached(state);
    return Response.json(await finish(admin, supabase, user.id, att, "timeout"));
  }

  const next = pickNext(state);
  if (next) {
    state.current = { id: next.id, askedAt: Date.now() };
    await admin.from("aptitude_attempts").update({ state, last_sync_at: new Date().toISOString() }).eq("id", att.id);
    await markSeen(admin, user.id, next.id, state.stage ?? "general", att.id);
    return Response.json({ done: false, question: publicQuestion(next, state.results.length, state) });
  }
  return Response.json(await finish(admin, supabase, user.id, att, "submitted"));
}
