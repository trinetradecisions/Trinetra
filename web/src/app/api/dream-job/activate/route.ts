import { createAdminClient, requireUser } from "@/lib/supabase/server";
import { switchTo } from "@/lib/tracks";

/** Switch to another of the student's target jobs. Each job keeps its own plan (lib/tracks.ts). Body: { id }. */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { id?: string };
  if (typeof body.id !== "string") return Response.json({ error: "Bad request." }, { status: 400 });
  const admin = createAdminClient();
  const { data } = await admin.from("dream_jobs").select("id, is_active").eq("id", body.id).eq("user_id", auth.user.id).maybeSingle();
  if (!data) return Response.json({ error: "Job not found." }, { status: 404 });
  if (!data.is_active) await switchTo(admin, auth.user.id, body.id);
  return Response.json({ ok: true });
}
