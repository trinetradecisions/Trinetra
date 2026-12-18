import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Games, { type GameStats } from "@/components/Games";
import type { GameId } from "@/lib/games";
import { createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Practice games" };

export default async function GamesPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  // Students read their own scores (RLS). If the table is not there yet, the games still run without saving.
  const { data, error } = await supabase
    .from("game_scores")
    .select("game, points")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(500);

  const stats: Record<GameId, GameStats> = {
    "digit-lock": { best: null, last: null, plays: 0 },
    "rule-shift": { best: null, last: null, plays: 0 },
  };
  for (const row of (data as { game: GameId; points: number }[] | null) ?? []) {
    const s = stats[row.game];
    if (!s) continue;
    if (s.last == null) s.last = row.points;
    s.best = Math.max(s.best ?? 0, row.points);
    s.plays++;
  }

  return <Games stats={stats} saving={!error} />;
}
