import { meter } from "@/lib/meter";
import { activeProvider } from "@/lib/llm";
import { MAX_RESUME_BYTES, checkPdf, parseResumePdf } from "@/lib/resume";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Resume upload + parse, one multipart request: form field "file" (PDF, max 5 MB).
 *   1. Check the user, size and PDF signature (before any AI sees the file).
 *   2. Store it in the PRIVATE "resumes" bucket at <user_id>/<uuid>.pdf using the student's own session,
 *      so the storage RLS policies still apply (nobody can write into another student's folder).
 *   3. Extract: pdf-parse text first, Gemini vision OCR for scanned PDFs (see lib/resume.ts).
 *   4. Save the result in `resumes` (server-only writes) and return it for the student to review.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  meter("resume-parse", auth.user.id);
  const { user, supabase } = auth;

  let file: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("file");
    file = f instanceof File ? f : null;
  } catch {
    return Response.json({ error: "Upload failed. Please choose the file again." }, { status: 400 });
  }
  if (!file) return Response.json({ error: "No file received." }, { status: 400 });
  if (file.size > MAX_RESUME_BYTES) return Response.json({ error: "Please upload a PDF under 5 MB." }, { status: 413 });
  const fileName = file.name.slice(0, 200);
  const bytes = new Uint8Array(await file.arrayBuffer());

  const problem = checkPdf(bytes);
  if (problem) return Response.json({ error: problem }, { status: 400 });
  if (activeProvider() === "offline") return Response.json({ error: "Resume reading needs the Gemini key." }, { status: 503 });

  const path = `${user.id}/${crypto.randomUUID()}.pdf`;
  const { error: upErr } = await supabase.storage.from("resumes").upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (upErr) {
    console.warn("resume upload failed:", upErr.message);
    return Response.json({ error: "Could not store the file. Please try again." }, { status: 502 });
  }

  const admin = createAdminClient();
  const t0 = Date.now();
  try {
    const { parsed, mode } = await parseResumePdf(bytes);
    console.info(`[resume] ${mode} parse in ${Date.now() - t0} ms, ${parsed.experiences.length} experiences`);
    const { data: row } = await admin
      .from("resumes")
      .insert({ user_id: user.id, storage_path: path, file_name: fileName, size_bytes: bytes.length, status: "parsed", parsed })
      .select("id")
      .single();
    return Response.json({ id: row?.id ?? null, parsed, mode });
  } catch (e) {
    console.warn("resume parse failed:", (e as Error).message);
    await admin
      .from("resumes")
      .insert({ user_id: user.id, storage_path: path, file_name: fileName, size_bytes: bytes.length, status: "failed", error: "AI could not read it" });
    return Response.json(
      { error: "We stored your resume but could not read it just now (the AI service is busy). Try again in a minute, or fill in your profile by hand." },
      { status: 502 },
    );
  }
}
