import { meter } from "@/lib/meter";
import { interviewContext } from "@/lib/data";
import { overLimit } from "@/lib/limit";
import { spendInterview } from "@/lib/credits";
import { activeDreamJob, dreamJobText } from "@/lib/dream-job";
import { planInterview, tasterPlan } from "@/lib/engine";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Plan an interview from the signed-in student's stored profile, past interviews and readiness level.
 * Body { dream: true } plans it for their active dream job.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  meter("interview-start", auth.user.id);
  const limited = overLimit(auth.user.id, "interview-start");
  if (limited) return limited;
  // With payments on, each interview uses one credit (a quick restart after a dropped interview reuses it).
  const credit = await spendInterview(createAdminClient(), auth.user.id);
  if (!credit.ok) return Response.json({ error: "You have used all your voice interviews. Get more on the Plans page.", buy: true }, { status: 402 });
  const body = (await req.json().catch(() => ({}))) as { dream?: boolean };
  const [ctx, job] = await Promise.all([interviewContext(auth.supabase, auth.user.id), body.dream ? activeDreamJob(auth.supabase, auth.user.id) : null]);
  const { plan, provider } = await planInterview(ctx.profile, ctx.past, ctx.tune, job ? dreamJobText(job) : null);
  // The free taster: 3 of the planned questions (the opener, a project, one more), at most one follow-up.
  if (credit.taster) return Response.json({ plan: tasterPlan(plan), provider, level: ctx.tune.level, taster: true });
  return Response.json({ plan, provider, level: ctx.tune.level, taster: false });
}
