import { meter } from "@/lib/meter";
import { MAX_JD, MAX_ROLES, runAts } from "@/lib/ats";
import { allowance, countUse, limitReached } from "@/lib/free-limits";
import { overLimit } from "@/lib/limit";
import { reviewInput } from "@/lib/data";
import { activeDreamJob } from "@/lib/dream-job";
import { MAX_RESUME_BYTES, checkPdf, extractPdfText } from "@/lib/resume";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * ATS resume check. Multipart form:
 *   roles  JSON array of up to 3 target roles (optional)
 *   jd     a pasted job description (optional, max 8,000 characters)
 *   dream  "1" to check against the active dream job's JD instead (read on the server)
 *   file   a PDF to check (optional). It is read in memory and NOT stored. Without it, the latest uploaded resume is used.
 * The result (without the resume's text) is saved as the student's latest check, for the plan and the dream job page.
 * Free students get FREE_LIMITS["resume-check"] checks (lib/free-limits.ts); a paid pack or pass removes the limit.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  meter("resume-check", auth.user.id);
  const limited = overLimit(auth.user.id, "ats");
  if (limited) return limited;
  const { user, supabase } = auth;
  const admin0 = createAdminClient();
  const allowed = await allowance(admin0, user, "resume-check");
  if (!allowed.unlimited && allowed.left <= 0) return limitReached("resume-check");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "The request could not be read. Please try again." }, { status: 400 });
  }
  let roles: string[] = [];
  try {
    const r = JSON.parse(String(form.get("roles") ?? "[]"));
    roles = Array.isArray(r) ? r.filter((x): x is string => typeof x === "string").slice(0, MAX_ROLES) : [];
  } catch {
    roles = [];
  }
  let jd = String(form.get("jd") ?? "");
  let jdLabel = "";
  let dreamId: string | null = null;
  if (form.get("dream") === "1") {
    const job = await activeDreamJob(supabase, user.id);
    if (!job) return Response.json({ error: "You have no active dream job. Add one on the Dream job page." }, { status: 400 });
    jd = job.jd_text;
    jdLabel = job.title;
    dreamId = job.id;
  }
  if (jd.length > MAX_JD) return Response.json({ error: `Please shorten the job description to ${MAX_JD.toLocaleString("en-IN")} characters.` }, { status: 400 });

  let bytes: Uint8Array;
  let source: { kind: "saved" | "upload"; name: string };
  const f = form.get("file");
  if (f instanceof File && f.size > 0) {
    if (f.size > MAX_RESUME_BYTES) return Response.json({ error: "Please upload a PDF under 5 MB." }, { status: 413 });
    bytes = new Uint8Array(await f.arrayBuffer());
    source = { kind: "upload", name: f.name.slice(0, 120) };
  } else {
    const { data: row } = await supabase
      .from("resumes")
      .select("storage_path, file_name")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!row) return Response.json({ error: "No resume found. Upload a PDF here, or add one on your profile." }, { status: 400 });
    // The student's own session downloads it, so the storage policies (own folder only) still apply.
    const { data: blob, error } = await supabase.storage.from("resumes").download(row.storage_path as string);
    if (error || !blob) return Response.json({ error: "Could not open your saved resume. Please upload it again." }, { status: 502 });
    bytes = new Uint8Array(await blob.arrayBuffer());
    source = { kind: "saved", name: row.file_name as string };
  }
  const problem = checkPdf(bytes);
  if (problem) return Response.json({ error: problem }, { status: 400 });

  let text = "";
  let pages = 1;
  try {
    ({ text, pages } = await extractPdfText(bytes));
  } catch (e) {
    console.warn("[ats] pdf-parse failed:", (e as Error).message);
  }

  const input = await reviewInput(supabase, user.id).catch(() => null);
  const t0 = Date.now();
  const result = await runAts({ text, pages: pages || 1, roles, jd, jdLabel, input, source });
  console.info(`[ats] ${result.provider} check in ${Date.now() - t0} ms, score ${result.score}`);

  // A free check is spent only by a full AI check (the offline one, when the AI is busy, is not counted).
  if (result.provider === "gemini") await countUse(admin0, user.id, "resume-check");
  // Save it (minus the plain-text preview of the resume). A missing table only means it is not saved yet.
  const { error: saveErr } = await admin0
    .from("resume_checks")
    .upsert({ user_id: user.id, result: { ...result, read: { ...result.read, preview: "" } }, score: result.score, dream_job_id: dreamId, checked_at: result.checkedAt });
  if (saveErr) console.warn("[ats] could not save the check:", saveErr.message);
  return Response.json({ result });
}
