import { ROUND_SELECT, beginGame, viewFor, type RoundRecord } from "@/lib/game-round";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/** Starts the clock on the next game of the round. Body: { roundId }. Returns a RoundView. */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { roundId?: string };
  if (typeof body.roundId !== "string") return Response.json({ error: "Bad request." }, { status: 400 });
  const admin = createAdminClient();
  const { data } = await admin.from("game_rounds").select(ROUND_SELECT).eq("id", body.roundId).eq("user_id", auth.user.id).maybeSingle();
  if (!data) return Response.json({ error: "Round not found." }, { status: 404 });
  const round = data as RoundRecord;
  if (round.status === "in_progress" && beginGame(round.state)) {
    await admin.from("game_rounds").update({ state: round.state }).eq("id", round.id).eq("status", "in_progress");
  }
  return Response.json(await viewFor(admin, round));
}
