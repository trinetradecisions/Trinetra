import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Delete the signed-in student's account for good. Body: { confirm: "DELETE" }.
 * Removes their resume files, then the auth user: every table that references it cascades away, except payments,
 * which keep the record (user_id becomes null) for tax purposes.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const body = (await req.json().catch(() => ({}))) as { confirm?: string };
  if (body.confirm !== "DELETE") return Response.json({ error: 'Type DELETE to confirm.' }, { status: 400 });
  const admin = createAdminClient();
  const uid = auth.user.id;

  const { data: files } = await admin.storage.from("resumes").list(uid, { limit: 1000 });
  if (files?.length) {
    const { error } = await admin.storage.from("resumes").remove(files.map((f) => `${uid}/${f.name}`));
    if (error) console.error("[account] could not remove resume files:", error.message);
  }
  const { error } = await admin.auth.admin.deleteUser(uid);
  if (error) {
    console.error("[account] delete failed:", error.message);
    return Response.json({ error: "Could not delete your account. Please try again or contact us." }, { status: 500 });
  }
  await auth.supabase.auth.signOut().catch(() => {});
  console.info("[account] an account was deleted");
  return Response.json({ ok: true });
}
