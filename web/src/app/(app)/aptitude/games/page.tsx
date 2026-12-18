import type { Metadata } from "next";
import { redirect } from "next/navigation";
import GameRound from "@/components/GameRound";
import { latestRound, viewFor, type RoundView } from "@/lib/game-round";
import { createAdminClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Game round" };

/** The game round of the diagnostic: resumes an open round or shows the latest result. */
export default async function GameRoundPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  const admin = createAdminClient();
  // The round's state (answers) is read only on the server, after the session check, as on the aptitude page.
  const probe = await admin.from("game_rounds").select("id", { head: true, count: "exact" }).eq("user_id", user.id);
  const available = !probe.error;
  let view: RoundView = { status: "none" };
  if (available) {
    const round = await latestRound(admin, user.id);
    if (round) view = await viewFor(admin, round);
  }
  return <GameRound initial={view} available={available} />;
}
