import { meter } from "@/lib/meter";
import { DAILY_LIMIT, DREAM_SELECT, MAX_JD, MIN_JD, analyseJd, normaliseJd } from "@/lib/dream-job";
import { allowance, countUse, limitReached } from "@/lib/free-limits";
import { overLimit } from "@/lib/limit";
import { MAX_RESUME_BYTES, checkPdf, extractPdfText } from "@/lib/resume";
import { createAdminClient, requireUser } from "@/lib/supabase/server";
import { MAX_TARGETS, parkPlan } from "@/lib/tracks";

/**
 * Add a dream job. Multipart form: jd (pasted text) or file (a PDF of the JD), plus optional title and company.
 * The JD is read once (reused if another student pasted the same JD recently), saved, and made the active dream job.
 * A student prepares for at most MAX_TARGETS jobs; the plan of the job they leave is parked (lib/tracks.ts).
 * Returns { job }.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  meter("dream-job", auth.user.id);
  const limited = overLimit(auth.user.id, "dream-job");
  if (limited) return limited;
  const { user } = auth;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "The request could not be read. Please try again." }, { status: 400 });
  }
  const title = String(form.get("title") ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  const company = String(form.get("company") ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  let jd = String(form.get("jd") ?? "");
  const f = form.get("file");
  if (f instanceof File && f.size > 0) {
    if (f.size > MAX_RESUME_BYTES) return Response.json({ error: "Please upload a PDF under 5 MB." }, { status: 413 });
    const bytes = new Uint8Array(await f.arrayBuffer());
    const problem = checkPdf(bytes);
    if (problem) return Response.json({ error: problem.replace("a resume", "a job description") }, { status: 400 });
    try {
      jd = (await extractPdfText(bytes)).text;
    } catch {
      return Response.json({ error: "We could not read text from this PDF. Copy the job description and paste it instead." }, { status: 400 });
    }
  }
  jd = normaliseJd(jd);
  if (jd.length < MIN_JD)
    return Response.json({ error: "Please paste the full job description: the duties and requirements, not just the title." }, { status: 400 });
  if (jd.length > MAX_JD) jd = jd.slice(0, MAX_JD);

  const admin = createAdminClient();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const { count, error: countErr } = await admin
    .from("dream_jobs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", today.toISOString());
  if (countErr) {
    console.error("[dream-job] table missing?", countErr.message);
    return Response.json({ error: "Dream jobs are being set up and will open shortly." }, { status: 503 });
  }
  if ((count ?? 0) >= DAILY_LIMIT)
    return Response.json({ error: `You have added ${DAILY_LIMIT} job descriptions today. Please come back tomorrow.` }, { status: 429 });
  const allowed = await allowance(admin, user, "target-job");
  if (!allowed.unlimited && allowed.left <= 0) return limitReached("target-job");
  const { count: targets } = await admin.from("dream_jobs").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if ((targets ?? 0) >= MAX_TARGETS)
    return Response.json(
      { error: `You are preparing for ${MAX_TARGETS} jobs already. Remove one on the Dream job page to add another.`, full: true },
      { status: 409 },
    );

  const t0 = Date.now();
  const { analysis, provider, hash, reused } = await analyseJd(admin, jd, title, company);
  console.info(`[dream-job] ${reused ? "reused" : provider} reading in ${Date.now() - t0} ms`);

  // The new job starts its own track: park the current plan under its job first (it comes back on switching back).
  const parked = await parkPlan(admin, user.id);
  // One active dream job: switch the old one off first (a unique index enforces it).
  await admin.from("dream_jobs").update({ is_active: false }).eq("user_id", user.id).eq("is_active", true);
  const { data, error } = await admin
    .from("dream_jobs")
    .insert({ user_id: user.id, title: analysis.title, company: analysis.company, jd_text: jd, jd_hash: hash, analysis, provider, is_active: true })
    .select(DREAM_SELECT)
    .single();
  if (error || !data) {
    console.error("[dream-job] insert failed:", error?.message);
    return Response.json({ error: "Could not save this job. Please try again." }, { status: 500 });
  }

  // A free use is spent only by a full AI reading (a "rules" reading asks the student to add the job again later).
  if (provider !== "rules") await countUse(admin, user.id, "target-job");
  // A fresh track: the student builds this job's plan from the questionnaire.
  if (parked) await admin.from("prep_plans").delete().eq("user_id", user.id);

  return Response.json({ job: data });
}
