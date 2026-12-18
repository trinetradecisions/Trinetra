import { overLimit } from "@/lib/limit";
import { prepInputs } from "@/lib/prep";
import { createAdminClient, requireUser } from "@/lib/supabase/server";
import { parkedVersions } from "@/lib/tracks";
import { buildWeeklyPlan, cleanAnswers, istToday } from "@/lib/weekly-plan";

/**
 * Build (or rebuild) the student's weekly plan from their questionnaire answers. Body: Answers.
 * Rules only (no AI), so it is instant and free. Returns { plan }.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const limited = overLimit(auth.user.id, "weekly-plan");
  if (limited) return limited;
  const raw = await req.json().catch(() => null);
  const inputs = await prepInputs(auth.supabase, auth.user.id);
  if (!inputs.available) return Response.json({ error: "Weekly plans are being set up and will open shortly." }, { status: 503 });
  const today = istToday();
  const answers = cleanAnswers(raw, inputs.concepts, today);
  if (!answers) return Response.json({ error: "Please pick a date between tomorrow and 6 months from now, and how much time you have." }, { status: 400 });
  const plan = buildWeeklyPlan({
    concepts: inputs.concepts,
    answers,
    today,
    resumeScore: inputs.resumeScore,
    testsTaken: inputs.testsTaken,
    forDream: !!inputs.job,
    target: inputs.target,
  });
  const admin = createAdminClient();
  const { error } = await admin.from("prep_plans").upsert({
    user_id: auth.user.id,
    answers,
    plan,
    interview_date: answers.interviewDate,
    dream_job_id: inputs.job?.id ?? null,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("[weekly-plan] save failed:", error.message);
    return Response.json({ error: "Could not save your plan. Please try again." }, { status: 500 });
  }
  // Ticks of older plan versions no longer count; clear them (but keep the ticks of the other target jobs' plans).
  let stale = admin.from("plan_progress").delete().eq("user_id", auth.user.id).like("step", "wk:%").not("step", "like", `wk:${plan.v}:%`);
  for (const v of await parkedVersions(admin, auth.user.id)) stale = stale.not("step", "like", `wk:${v}:%`);
  await stale;
  return Response.json({ plan });
}
