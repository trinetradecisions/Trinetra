import { requireUser } from "@/lib/supabase/server";

/** Download everything TRINETRA holds about the signed-in student, as JSON (their own session, so RLS applies). */
export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  const { supabase, user } = auth;
  const own = (table: string, col = "user_id") => supabase.from(table).select("*").eq(col, user.id);
  const tables: [string, PromiseLike<{ data: unknown }>][] = [
    ["profile", own("profiles", "id")],
    ["experiences", own("experiences")],
    ["readiness", own("readiness")],
    ["aptitude_attempts", supabase.from("aptitude_attempts").select("id, target_role, level, status, stage, track, quant, logical, verbal, sjt, domain, overall, weak_topics, started_at, completed_at").eq("user_id", user.id)],
    ["game_rounds", supabase.from("game_rounds").select("id, status, digit_lock, rule_shift, overall, ended_by, started_at, completed_at").eq("user_id", user.id)],
    ["interviews", own("interviews")],
    ["resumes", own("resumes")],
    ["resume_checks", own("resume_checks")],
    ["dream_jobs", own("dream_jobs")],
    ["prep_plans", own("prep_plans")],
    ["track_plans", own("track_plans")],
    ["plan_progress", own("plan_progress")],
    ["reviews", own("reviews")],
    ["payments", own("payments")],
    ["credit_grants", own("credit_grants")],
  ];
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), email: user.email };
  // A table that does not exist yet (migration not run) just comes back empty.
  for (const [name, q] of tables) out[name] = (await q).data ?? [];
  return new Response(JSON.stringify(out, null, 2), {
    headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="trinetra-my-data.json"', "cache-control": "no-store" },
  });
}
