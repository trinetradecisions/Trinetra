import { meter } from "@/lib/meter";
import { requireUser } from "@/lib/supabase/server";
import { overLimit } from "@/lib/limit";
import { nextTurn } from "@/lib/engine";
import { readNotes, readProfile, readTurn } from "@/lib/validate";

export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  meter("interview-turn", auth.user.id);
  const limited = overLimit(auth.user.id, "interview-turn");
  if (limited) return limited;
  const body = await req.json().catch(() => ({}));
  const recent = (Array.isArray(body.recent) ? (body.recent as unknown[]) : [])
    .slice(-3)
    .map((r) => {
      const x = (r ?? {}) as Record<string, unknown>;
      return { q: String(x.q ?? "").slice(0, 400), a: String(x.a ?? "").slice(0, 1500) };
    });
  const asked = (Array.isArray(body.asked) ? (body.asked as unknown[]) : []).slice(-14).map((q) => String(q ?? "").slice(0, 300));
  const nq = body.nextQuestion as { q?: unknown; topic?: unknown; source?: unknown } | null;
  const out = await nextTurn({
    profile: readProfile(body.profile),
    notes: readNotes(body.notes),
    turn: readTurn(body.turn),
    recent,
    asked,
    nextQuestion: nq && typeof nq.q === "string" ? { q: nq.q.slice(0, 400), topic: String(nq.topic ?? "").slice(0, 80), source: String(nq.source ?? "").slice(0, 160) } : null,
    followUpsThisQ: Math.max(0, Number(body.followUpsThisQ) || 0),
    followUpsTotal: Math.max(0, Number(body.followUpsTotal) || 0),
    skipped: body.skipped === true,
    level: body.level === 1 || body.level === 3 ? body.level : 2,
  });
  return Response.json(out);
}
