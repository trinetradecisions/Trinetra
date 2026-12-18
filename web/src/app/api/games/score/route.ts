import { validResult } from "@/lib/games";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Saves one finished practice-game run. Body: GameResult (see lib/games.ts).
 * Practice scores only: the shape and bounds are checked, then the row is written for the signed-in student.
 * Returns { ok: true }, or { ok: false } when the game_scores table is not there yet (the game still works).
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const r = validResult(await req.json().catch(() => null));
  if (!r) return Response.json({ error: "Bad request." }, { status: 400 });

  const { error } = await createAdminClient().from("game_scores").insert({
    user_id: auth.user.id,
    game: r.game,
    points: r.points,
    correct: r.correct,
    attempted: r.attempted,
    max_level: r.maxLevel,
    avg_ms: r.avgMs,
    duration_s: r.durationS,
  });
  if (error) {
    console.error("game score not saved:", error.message);
    return Response.json({ ok: false });
  }
  return Response.json({ ok: true });
}
