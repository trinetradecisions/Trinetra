import { byId, toBank } from "@/lib/aptitude";
import { ATTEMPT_SELECT, expire, isExpired, type AttemptRecord } from "@/lib/attempt";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Autosave. Body: { attemptId, questionId, choice } (choice null = nothing picked yet).
 * The runner calls it every 15 seconds, when the pick changes, and when the tab is hidden or closed (sendBeacon).
 * Saves the pick for the question on screen (restored on resume; scored if time runs out) and the sync time.
 * Returns { ok, remaining } (seconds left), or the finished stage if the deadline has passed.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { user, supabase } = auth;
  const body = (await req.json().catch(() => ({}))) as { attemptId?: string; questionId?: string; choice?: number | null };
  if (typeof body.attemptId !== "string" || typeof body.questionId !== "string") return Response.json({ error: "Bad request." }, { status: 400 });
  const choice = Number.isInteger(body.choice) && body.choice! >= 0 && body.choice! <= 3 ? body.choice! : null;

  const admin = createAdminClient();
  const { data } = await admin
    .from("aptitude_attempts")
    .select(ATTEMPT_SELECT)
    .eq("id", body.attemptId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data) return Response.json({ error: "Test not found." }, { status: 404 });
  if (data.status !== "in_progress") return Response.json({ ok: false, finished: true });
  const att = data as AttemptRecord;
  const state = att.state;

  if (isExpired(state)) return Response.json(await expire(admin, supabase, user.id, att));
  // Only the question on screen can be saved; answered questions are locked.
  if (state.current?.id !== body.questionId) return Response.json({ ok: false, stale: true });

  // The draft is kept as a bank index (the client sends the position it showed), so a time-up scores it correctly.
  const it = byId(body.questionId);
  const bank = choice == null || !it ? null : toBank(state, it, choice);
  // Only the draft column is written: the engine state is never touched here.
  await admin
    .from("aptitude_attempts")
    .update({ draft: { q: body.questionId, c: bank, at: Date.now() }, last_sync_at: new Date().toISOString() })
    .eq("id", att.id)
    .eq("status", "in_progress");
  return Response.json({ ok: true, remaining: state.deadline ? Math.max(0, Math.round((state.deadline - Date.now()) / 1000)) : null });
}
