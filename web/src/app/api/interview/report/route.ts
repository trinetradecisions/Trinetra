import { meter } from "@/lib/meter";
import { completeInterview } from "@/lib/credits";
import { interviewContext } from "@/lib/data";
import { overLimit } from "@/lib/limit";
import { buildReport } from "@/lib/engine";
import { interviewLevel } from "@/lib/aptitude";
import { recencyAvg } from "@/lib/recency";
import { computeMetrics } from "@/lib/metrics";
import { createAdminClient, requireUser } from "@/lib/supabase/server";
import { readTurn } from "@/lib/validate";

/**
 * Score a finished interview, save it to the student's history and retune their interview level.
 * Body: { turns, plan? }. The profile is read from the database, not the browser.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  meter("interview-report", auth.user.id);
  const limited = overLimit(auth.user.id, "interview-report");
  if (limited) return limited;
  const { user, supabase } = auth;
  const body = await req.json().catch(() => ({}));
  const turns = (Array.isArray(body.turns) ? (body.turns as unknown[]) : []).slice(0, 25).map(readTurn);
  if (!turns.length) return Response.json({ error: "no answers" }, { status: 400 });

  const ctx = await interviewContext(supabase, user.id);
  const metrics = turns.map((t) => computeMetrics(t.answer, t.durationSec, t.answeredBy === "voice"));
  const report = await buildReport(ctx.profile, turns, metrics);

  const admin = createAdminClient();
  await completeInterview(admin, user.id);
  const plan = Array.isArray(body.plan) ? (body.plan as unknown[]).slice(0, 12) : null;
  const { data, error } = await admin
    .from("interviews")
    .insert({
      user_id: user.id,
      level: ctx.tune.level,
      profile: ctx.profile,
      plan,
      turns,
      metrics,
      report,
      overall: Math.max(0, Math.min(100, Math.round(report.overall))),
      weak_areas: report.weak_areas ?? [],
    })
    .select("id")
    .single();
  if (error || !data) {
    console.warn("Saving interview failed:", error?.message);
    return Response.json({ id: null, report, metrics, error: "Your report is ready, but it could not be saved." });
  }

  // Recency-weighted average of the last 5 interviews (newest counts most) drives the next interview's difficulty (with the aptitude score).
  const { data: recent } = await admin.from("interviews").select("overall").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5);
  const scores = (recent ?? []).map((r) => r.overall as number);
  const avg = recencyAvg(scores);
  const apt = ctx.readiness?.aptitude ?? null;
  await admin.from("readiness").upsert({
    user_id: user.id,
    interview_avg: avg,
    interview_level: interviewLevel(apt, avg),
    focus_areas: [...new Set([...(report.weak_areas ?? []), ...(ctx.readiness?.focus_areas ?? [])])].slice(0, 6),
    updated_at: new Date().toISOString(),
  });

  return Response.json({ id: data.id, report, metrics });
}
