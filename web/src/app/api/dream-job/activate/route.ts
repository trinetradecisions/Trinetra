import { createAdminClient, requireUser } from "@/lib/supabase/server";

/** Make one of the student's saved dream jobs the active one. Body: { id }. */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { id?: string };
  if (typeof body.id !== "string") return Response.json({ error: "Bad request." }, { status: 400 });
  const admin = createAdminClient();
  const { data } = await admin.from("dream_jobs").select("id").eq("id", body.id).eq("user_id", auth.user.id).maybeSingle();
  if (!data) return Response.json({ error: "Job not found." }, { status: 404 });
  await admin.from("dream_jobs").update({ is_active: false }).eq("user_id", auth.user.id).eq("is_active", true);
  await admin.from("dream_jobs").update({ is_active: true }).eq("id", body.id).eq("user_id", auth.user.id);
  return Response.json({ ok: true });
}
