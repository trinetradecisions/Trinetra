import { ROUND_SELECT, latestRound, newState, viewFor, type RoundRecord } from "@/lib/game-round";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Opens the game round: resumes the student's open round, or starts a new one (instructions for the first game).
 * Returns a RoundView (see lib/game-round.ts).
 */
export async function POST() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const admin = createAdminClient();
  const open = await latestRound(admin, auth.user.id);
  if (open?.status === "in_progress") return Response.json(await viewFor(admin, open));

  const { data, error } = await admin.from("game_rounds").insert({ user_id: auth.user.id, state: newState() }).select(ROUND_SELECT).single();
  if (error || !data) {
    console.error("game round not created:", error?.message);
    return Response.json({ error: "The game round is not available yet. Please try again later." }, { status: 503 });
  }
  return Response.json(await viewFor(admin, data as RoundRecord));
}
