import { interviewContext } from "@/lib/data";
import { planInterview } from "@/lib/engine";
import { requireUser } from "@/lib/supabase/server";

/** Plan an interview from the signed-in student's stored profile, past interviews and readiness level. */
export async function POST() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const ctx = await interviewContext(auth.supabase, auth.user.id);
  const { plan, provider } = await planInterview(ctx.profile, ctx.past, ctx.tune);
  return Response.json({ plan, provider, level: ctx.tune.level });
}
