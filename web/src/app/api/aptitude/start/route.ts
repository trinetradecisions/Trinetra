import { byId, pickNext, priorFor, publicQuestion, routeTrack, type AttemptState } from "@/lib/aptitude";
import type { ProfileRow, Stage } from "@/lib/db";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Start (or resume) a diagnostic stage. Body: { stage?: "general" | "domain", restart?: boolean }.
 *   general = stage 1 aptitude (quant, logical, verbal, situational judgement), for everyone.
 *   domain  = stage 2, routed by target role / stream / branch to one track (see routeTrack).
 * Returns the current question without its answer. All writes use the admin client after the user check:
 * students have no write access to attempts (see supabase/migrations).
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { user, supabase } = auth;
  const body = (await req.json().catch(() => ({}))) as { restart?: boolean; stage?: string };
  const stage: Stage = body.stage === "domain" ? "domain" : "general";
  const admin = createAdminClient();

  const { data: open } = await admin
    .from("aptitude_attempts")
    .select("id, state, stage")
    .eq("user_id", user.id)
    .eq("status", "in_progress")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (open && !body.restart && open.stage === stage) {
    const state = open.state as AttemptState;
    const it = state.current && byId(state.current.id);
    // Attempts made before the two-stage funnel have no state.stage: start those again.
    if (it && state.stage) {
      // Restart the clock on resume so time away does not count as thinking time.
      state.current = { id: it.id, askedAt: Date.now() };
      await admin.from("aptitude_attempts").update({ state }).eq("id", open.id);
      return Response.json({ attemptId: open.id, question: publicQuestion(it, state.results.length, state), resumed: true });
    }
  }
  if (open) await admin.from("aptitude_attempts").update({ status: "abandoned" }).eq("id", open.id);

  const { data: p } = await supabase
    .from("profiles")
    .select("target_role, company_type, experience_level, stream, branch")
    .eq("id", user.id)
    .maybeSingle();
  const profile = (p ?? {}) as Partial<ProfileRow>;
  const level = profile.experience_level ?? "fresher";
  const company = profile.company_type ?? "any";
  const track = routeTrack(profile.target_role ?? "", profile.stream ?? "", profile.branch ?? "");

  const state: AttemptState = { stage, track, prior: priorFor(level, company), results: [], current: null };
  const first = pickNext(state);
  if (!first) return Response.json({ error: "No questions available for this stage." }, { status: 500 });
  state.current = { id: first.id, askedAt: Date.now() };

  const { data, error } = await admin
    .from("aptitude_attempts")
    .insert({ user_id: user.id, target_role: profile.target_role ?? "", company_type: company, level, stage, track: stage === "domain" ? track : "", state })
    .select("id")
    .single();
  if (error || !data) {
    console.warn("aptitude start failed:", error?.message);
    return Response.json({ error: "Could not start the test. Please try again." }, { status: 500 });
  }
  return Response.json({ attemptId: data.id, question: publicQuestion(first, 0, state), resumed: false });
}
