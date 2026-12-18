import "server-only";
import type { createAdminClient } from "./supabase/server";
import type { WeeklyPlan } from "./weekly-plan";

type Admin = ReturnType<typeof createAdminClient>;

/** How many target jobs a student can prepare for at once (each with its own plan). */
export const MAX_TARGETS = 3;

const trackOf = (jobId: string | null) => jobId ?? "general";

/**
 * Park the student's current weekly plan under its track (its job, or "general"). Returns false when the
 * track_plans table is not there yet (migration 10 not run): callers then leave the current plan alone, as before.
 */
export async function parkPlan(admin: Admin, userId: string): Promise<boolean> {
  const { data: cur, error } = await admin.from("prep_plans").select("answers, plan, interview_date, dream_job_id").eq("user_id", userId).maybeSingle();
  if (error) return false;
  const probe = await admin.from("track_plans").select("track", { head: true, count: "exact" }).eq("user_id", userId);
  if (probe.error) return false;
  if (!cur) return true;
  const { error: upErr } = await admin.from("track_plans").upsert({
    user_id: userId,
    track: trackOf((cur.dream_job_id as string | null) ?? null),
    answers: cur.answers,
    plan: cur.plan,
    interview_date: cur.interview_date,
    updated_at: new Date().toISOString(),
  });
  return !upErr;
}

/** Bring back the parked plan of a track as the current plan (or clear the current plan if that track has none). */
export async function restorePlan(admin: Admin, userId: string, jobId: string | null) {
  const { data } = await admin.from("track_plans").select("answers, plan, interview_date").eq("user_id", userId).eq("track", trackOf(jobId)).maybeSingle();
  if (!data) {
    await admin.from("prep_plans").delete().eq("user_id", userId);
    return;
  }
  await admin.from("prep_plans").upsert({
    user_id: userId,
    answers: data.answers,
    plan: data.plan,
    interview_date: data.interview_date,
    dream_job_id: jobId,
    updated_at: new Date().toISOString(),
  });
  await admin.from("track_plans").delete().eq("user_id", userId).eq("track", trackOf(jobId));
}

/** Make a saved job the active one, keeping each job's plan separate. */
export async function switchTo(admin: Admin, userId: string, jobId: string) {
  const parked = await parkPlan(admin, userId);
  await admin.from("dream_jobs").update({ is_active: false }).eq("user_id", userId).eq("is_active", true);
  await admin.from("dream_jobs").update({ is_active: true }).eq("id", jobId).eq("user_id", userId);
  if (parked) await restorePlan(admin, userId, jobId);
}

/** Plan versions parked for other tracks: their ticks must survive when the current plan is rebuilt. */
export async function parkedVersions(admin: Admin, userId: string): Promise<string[]> {
  const { data } = await admin.from("track_plans").select("plan").eq("user_id", userId);
  return ((data as { plan: WeeklyPlan }[] | null) ?? []).map((r) => r.plan?.v).filter((v): v is string => typeof v === "string");
}
