import { CODE_LANGS, MAX_CODE, MAX_STDIN, RUNS_IN_BROWSER, type CodeLang } from "@/lib/code";
import { runRemote } from "@/lib/code-server";
import { requireUser } from "@/lib/supabase/server";

// Retries against a slow free runner can take a while.
export const maxDuration = 60;

/** A few runs a minute per student per server instance: stops runaway loops from hammering the free runner. */
const recent = new Map<string, number[]>();
const LIMIT = 8;

/**
 * Run C, C++ or Java for the interview code panel: { language, source, stdin } → RunResult.
 * Python and JavaScript run in the browser, so they are refused here.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;

  const body = (await req.json().catch(() => null)) as { language?: string; source?: string; stdin?: string } | null;
  const language = body?.language as CodeLang;
  if (!CODE_LANGS.includes(language) || RUNS_IN_BROWSER[language]) return Response.json({ error: "Unsupported language." }, { status: 400 });
  const source = typeof body?.source === "string" ? body.source : "";
  const stdin = typeof body?.stdin === "string" ? body.stdin : "";
  if (!source.trim()) return Response.json({ error: "Write some code first." }, { status: 400 });
  if (source.length > MAX_CODE || stdin.length > MAX_STDIN) return Response.json({ error: "The code or input is too long." }, { status: 413 });

  const now = Date.now();
  const mine = (recent.get(auth.user.id) ?? []).filter((t) => now - t < 60_000);
  if (mine.length >= LIMIT) return Response.json({ error: "That's a lot of runs in a minute. Wait a few seconds and try again." }, { status: 429 });
  mine.push(now);
  recent.set(auth.user.id, mine);

  const result = await runRemote(language as "c" | "cpp" | "java", source, stdin);
  console.info(`[code] ${language} ${result.unavailable ? "unavailable" : result.ok ? "ok" : "error"} in ${result.ms} ms`);
  return Response.json({ result });
}
