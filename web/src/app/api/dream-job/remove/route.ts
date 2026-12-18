import { createAdminClient, requireUser } from "@/lib/supabase/server";

/** Delete one of the student's saved dream jobs. Body: { id }. */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { id?: string };
  if (typeof body.id !== "string") return Response.json({ error: "Bad request." }, { status: 400 });
  const { error } = await createAdminClient().from("dream_jobs").delete().eq("id", body.id).eq("user_id", auth.user.id);
  if (error) return Response.json({ error: "Could not remove this job. Please try again." }, { status: 500 });
  return Response.json({ ok: true });
}
