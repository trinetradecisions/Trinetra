import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PlanView from "@/components/PlanView";
import TrackSwitcher from "@/components/TrackSwitcher";
import { myPlan, myTracks } from "@/lib/my-plan";
import { getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "My plan" };

export default async function PlanPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  const [plan, tracks] = await Promise.all([myPlan(user.id), myTracks(user.id)]);
  return (
    <>
      {tracks.length > 1 && <TrackSwitcher tracks={tracks} />}
      <PlanView plan={plan} />
    </>
  );
}
