import { meter } from "@/lib/meter";
import { requireUser } from "@/lib/supabase/server";
import { warmupReply } from "@/lib/engine";
import { readPast, readProfile } from "@/lib/validate";

/** The interviewer's reply to the student's small talk ("How are you doing?"). */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  meter("interview-warmup", auth.user.id);
  const body = await req.json().catch(() => ({}));
  const answer = typeof body.answer === "string" ? body.answer.slice(0, 500) : "";
  const say = await warmupReply(readProfile(body.profile), readPast(body.past), answer);
  return Response.json({ say });
}
