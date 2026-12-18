import { ROUND_SELECT, answer, finishRound, viewFor, type RoundRecord } from "@/lib/game-round";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Checks one answer and deals the next puzzle. Body: { roundId, n, answer } where n is the puzzle number on screen and
 * answer is the digits for Digit Lock or the card index for Rule Shift. With no answer it just reports the current
 * screen (used when the browser's clock runs out). Returns { correct (null if not counted), view }.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { roundId?: string; n?: number; answer?: unknown };
  if (typeof body.roundId !== "string") return Response.json({ error: "Bad request." }, { status: 400 });
  const admin = createAdminClient();
  const { data } = await admin.from("game_rounds").select(ROUND_SELECT).eq("id", body.roundId).eq("user_id", auth.user.id).maybeSingle();
  if (!data) return Response.json({ error: "Round not found." }, { status: 404 });
  const round = data as RoundRecord;
  if (round.status !== "in_progress" || body.answer === undefined || !Number.isInteger(body.n)) {
    return Response.json({ correct: null, view: await viewFor(admin, round) });
  }

  const res = answer(round.state, body.n!, body.answer);
  if (res && round.state.games.every((g) => g.done)) {
    return Response.json({ correct: res.correct, view: await finishRound(admin, round, "completed") });
  }
  if (res) await admin.from("game_rounds").update({ state: round.state }).eq("id", round.id).eq("status", "in_progress");
  return Response.json({ correct: res?.correct ?? null, view: await viewFor(admin, round) });
}
