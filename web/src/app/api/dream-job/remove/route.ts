import { createAdminClient, requireUser } from "@/lib/supabase/server";
import { restorePlan } from "@/lib/tracks";

/**
 * Remove one of the student's target jobs and its plan. If it was the active one, the newest remaining job becomes
 * active with its own plan brought back. Body: { id }.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { id?: string };
  if (typeof body.id !== "string") return Response.json({ error: "Bad request." }, { status: 400 });
  const uid = auth.user.id;
  const admin = createAdminClient();
  const { data: job } = await admin.from("dream_jobs").select("id, is_active").eq("id", body.id).eq("user_id", uid).maybeSingle();
  if (!job) return Response.json({ ok: true });
  // Its parked plan (ignored if the tracks table is not there yet).
  await admin.from("track_plans").delete().eq("user_id", uid).eq("track", body.id);
  if (job.is_active) await admin.from("prep_plans").delete().eq("user_id", uid);
  const { error } = await admin.from("dream_jobs").delete().eq("id", body.id).eq("user_id", uid);
  if (error) return Response.json({ error: "Could not remove this job. Please try again." }, { status: 500 });
  if (job.is_active) {
    const { data: next } = await admin.from("dream_jobs").select("id").eq("user_id", uid).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (next) {
      await admin.from("dream_jobs").update({ is_active: true }).eq("id", next.id as string).eq("user_id", uid);
      const probe = await admin.from("track_plans").select("track", { head: true, count: "exact" }).eq("user_id", uid);
      if (!probe.error) await restorePlan(admin, uid, next.id as string);
    }
  }
  return Response.json({ ok: true });
}
