import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AptitudeRunner from "@/components/AptitudeRunner";
import { review, routeTrack, type AttemptState } from "@/lib/aptitude";
import { percentiles } from "@/lib/attempt";
import { TRACK_NOTE, type AttemptRow, type ReadinessRow, type Stream } from "@/lib/db";
import { createAdminClient, createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Diagnostic" };

// The engine state column is not readable by students, so list attempts with explicit columns.
const ATTEMPT_COLS =
  "id, target_role, company_type, level, status, stage, track, quant, logical, verbal, sjt, domain, overall, weak_topics, started_at, completed_at, duration_s, deadline_at, ended_by";

export default async function AptitudePage({ searchParams }: PageProps<"/aptitude">) {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const [attempts, readiness, profile, pct, round] = await Promise.all([
    supabase.from("aptitude_attempts").select(ATTEMPT_COLS).eq("user_id", user.id).order("started_at", { ascending: false }).limit(20),
    supabase.from("readiness").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("profiles").select("target_role, company_type, experience_level, stream, branch").eq("id", user.id).maybeSingle(),
    percentiles(supabase),
    // Latest game round status (a missing table just means no round yet).
    supabase.from("game_rounds").select("status").eq("user_id", user.id).order("started_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const rows = (attempts.data as AttemptRow[] | null) ?? [];

  // A finished attempt's review (answers + explanations) is read server-side with the admin client, after the ownership check.
  const sp = await searchParams;
  const reviewId = typeof sp.review === "string" ? sp.review : null;
  let pastReview = null;
  if (reviewId && rows.some((r) => r.id === reviewId && r.status === "completed")) {
    const { data } = await createAdminClient().from("aptitude_attempts").select("state").eq("id", reviewId).eq("user_id", user.id).maybeSingle();
    if (data?.state) pastReview = { attempt: rows.find((r) => r.id === reviewId)!, items: review(data.state as AttemptState) };
  }

  const role = (profile.data?.target_role as string) || "";
  const track = routeTrack(role, ((profile.data?.stream as string) || "") as Stream | "", (profile.data?.branch as string) || "");
  const open = rows.find((r) => r.status === "in_progress");
  // Answers already locked in the open attempt (students can read their own responses).
  const locked = open
    ? ((await supabase.from("aptitude_responses").select("id", { count: "exact", head: true }).eq("attempt_id", open.id)).count ?? 0)
    : 0;

  return (
    <AptitudeRunner
      attempts={rows}
      readiness={(readiness.data as ReadinessRow | null) ?? null}
      target={{
        role,
        company: (profile.data?.company_type as string) || "any",
        level: (profile.data?.experience_level as string) || "fresher",
        track,
        trackNote: TRACK_NOTE[track],
      }}
      openStage={open ? (open.stage ?? "general") : null}
      openAttempt={open ? { stage: open.stage ?? "general", deadline: open.deadline_at, locked } : null}
      pastReview={pastReview}
      percentiles={pct}
      gameRound={(round.data?.status as "in_progress" | "completed" | undefined) ?? null}
    />
  );
}
