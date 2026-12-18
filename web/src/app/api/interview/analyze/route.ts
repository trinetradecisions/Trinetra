import { meter } from "@/lib/meter";
import { requireUser } from "@/lib/supabase/server";
import { analyzeAnswerAudio } from "@/lib/engine";

const MAX_B64 = 8_000_000; // about 6 MB of audio

export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  meter("interview-audio", auth.user.id);
  const body = await req.json().catch(() => ({}));
  const audio = typeof body.audio === "string" ? body.audio : "";
  const mime = typeof body.mime === "string" ? body.mime.split(";")[0] : "";
  if (!audio || audio.length > MAX_B64 || !/^audio\/[a-z0-9.+-]+$/i.test(mime)) {
    return Response.json({ error: "bad audio" }, { status: 400 });
  }
  const delivery = await analyzeAnswerAudio(audio, mime, String(body.question ?? "").slice(0, 400));
  return Response.json({ delivery });
}
