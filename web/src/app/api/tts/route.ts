import { meter } from "@/lib/meter";
import { requireUser } from "@/lib/supabase/server";
import { streamSpeech } from "@/lib/llm";

/** Streams interviewer speech as raw PCM: signed 16-bit little-endian, 24 kHz, mono. Always the one server-side voice. */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  meter("voice", auth.user.id);
  const body = await req.json().catch(() => ({}));
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 600) : "";
  if (!text) return Response.json({ error: "no text" }, { status: 400 });
  try {
    const stream = await streamSpeech(text);
    return new Response(stream, {
      headers: { "content-type": "audio/L16; rate=24000; channels=1", "cache-control": "no-store" },
    });
  } catch (e) {
    console.warn("TTS failed:", (e as Error).message);
    return Response.json({ error: "tts unavailable" }, { status: 502 });
  }
}
