import "server-only";
import { routeTrack } from "./aptitude";
import { FALLBACK_KEYWORDS } from "./ats-rules";
import { loadStudent } from "./data";
import type { DreamJob } from "./dream-job";
import type { createClient } from "./supabase/server";
import { conceptsFor, type Concept, type WeeklyPlan } from "./weekly-plan";

type Supa = Awaited<ReturnType<typeof createClient>>;

/** Everything the weekly-plan questionnaire and builder need, read with the student's own session. */
export async function prepInputs(supabase: Supa, userId: string) {
  const [student, dream, check, saved] = await Promise.all([
    loadStudent(supabase, userId),
    supabase.from("dream_jobs").select("id, title, company, jd_text, analysis, provider, is_active, created_at").eq("user_id", userId).eq("is_active", true).maybeSingle(),
    supabase.from("resume_checks").select("score").eq("user_id", userId).maybeSingle(),
    supabase.from("prep_plans").select("plan, answers").eq("user_id", userId).maybeSingle(),
  ]);
  const { profile, readiness: r } = student;
  const job = (dream.data as DreamJob | null) ?? null;
  const track = job
    ? routeTrack(job.analysis.title, profile?.stream ?? "", profile?.branch ?? "")
    : r?.track || routeTrack(profile?.target_role ?? "", profile?.stream ?? "", profile?.branch ?? "");
  const skills = job?.analysis.must.length ? job.analysis.must : profile?.skills.length ? profile.skills : (FALLBACK_KEYWORDS[track] ?? FALLBACK_KEYWORDS.software).must;
  const concepts: Concept[] = conceptsFor({
    skills,
    learn: job?.analysis.learn,
    fromDreamJob: !!job?.analysis.must.length,
    software: track === "software",
    quant: r?.quant ?? null,
    logical: r?.logical ?? null,
    verbal: r?.verbal ?? null,
    interviewAvg: r?.interview_avg ?? null,
  });
  return {
    concepts,
    job,
    resumeScore: (check.data?.score as number | undefined) ?? null,
    testsTaken: { aptitude: r?.aptitude != null, domain: r?.domain != null, games: r?.games != null },
    target: job ? { title: job.analysis.title, company: job.analysis.company } : profile?.target_role ? { title: profile.target_role, company: "" } : null,
    /** Latest measured scores by concept id, for live readiness. */
    measured: { "apt:quant": r?.quant ?? null, "apt:logical": r?.logical ?? null, "apt:verbal": r?.verbal ?? null, "iv:speaking": r?.interview_avg ?? null } as Record<string, number | null>,
    saved: (saved.data?.plan as WeeklyPlan | undefined) ?? null,
    available: !saved.error,
  };
}
