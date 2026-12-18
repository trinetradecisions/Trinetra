import { createAdminClient, requireUser } from "@/lib/supabase/server";

/** Tick or untick a plan step the student does on their own (learning a skill, practising a topic). Body: { step, done }. */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { step?: unknown; done?: unknown };
  const step = typeof body.step === "string" ? body.step.slice(0, 120) : "";
  // Only hand-ticked steps can be set here; the rest tick themselves from results.
  if (!/^(skill|topic|wk):./.test(step)) return Response.json({ error: "Bad request." }, { status: 400 });
  const admin = createAdminClient();
  const { error } = body.done
    ? await admin.from("plan_progress").upsert({ user_id: auth.user.id, step })
    : await admin.from("plan_progress").delete().eq("user_id", auth.user.id).eq("step", step);
  if (error) {
    console.error("[plan] tick failed:", error.message);
    return Response.json({ error: "Could not save that. Please try again." }, { status: 503 });
  }
  return Response.json({ ok: true });
}
