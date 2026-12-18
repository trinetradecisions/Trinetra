import { interviewContext } from "@/lib/data";
import { overLimit } from "@/lib/limit";
import { activeDreamJob, dreamJobText } from "@/lib/dream-job";
import { planInterview } from "@/lib/engine";
import { requireUser } from "@/lib/supabase/server";

/**
 * Plan an interview from the signed-in student's stored profile, past interviews and readiness level.
 * Body { dream: true } plans it for their active dream job.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const limited = overLimit(auth.user.id, "interview-start");
  if (limited) return limited;
  const body = (await req.json().catch(() => ({}))) as { dream?: boolean };
  const [ctx, job] = await Promise.all([interviewContext(auth.supabase, auth.user.id), body.dream ? activeDreamJob(auth.supabase, auth.user.id) : null]);
  const { plan, provider } = await planInterview(ctx.profile, ctx.past, ctx.tune, job ? dreamJobText(job) : null);
  return Response.json({ plan, provider, level: ctx.tune.level });
}
