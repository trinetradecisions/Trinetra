import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge, ButtonLink, Card, PageHeader, RadarChart, ScoreRing, readinessAxes, scoreTone } from "@/components/ui";
import { loadStudent, recentInterviews } from "@/lib/data";
import { recencyAvg } from "@/lib/recency";
import { LEVEL_LABEL } from "@/lib/db";
import { createClient, getUser } from "@/lib/supabase/server";
import TrackSwitcher from "@/components/TrackSwitcher";
import { myPlan, myTracks } from "@/lib/my-plan";
import { TodayCard } from "@/components/PlanView";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Dashboard" };

const LEVEL_NOTE: Record<1 | 2 | 3, string> = {
  1: "Simple, concrete questions on your own work and basic concepts.",
  2: "A typical campus interview: projects in depth plus core concepts.",
  3: "Product-company style: trade-offs, edge cases and deeper fundamentals.",
};

/** Small trend line of interview scores (oldest → newest). */
function Trend({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 220;
  const h = 56;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / 100) * h}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full" preserveAspectRatio="none" role="img" aria-label={`Scores: ${values.join(", ")}`}>
      <polyline points={pts} fill="none" stroke="var(--brand)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default async function DashboardPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const [{ profile, readiness }, interviews, plan, check, tracks] = await Promise.all([
    loadStudent(supabase, user.id),
    recentInterviews(supabase, user.id, 8),
    myPlan(user.id),
    supabase.from("resume_checks").select("score").eq("user_id", user.id).maybeSingle(),
    myTracks(user.id),
  ]);
  const resumeScore = (check.data?.score as number | undefined) ?? null;
  const first = profile?.full_name?.split(" ")[0] || "there";
  const apt = readiness?.aptitude ?? null;
  const dom = readiness?.domain ?? null;
  const diag = readiness?.diagnostic ?? apt;
  // Live from the interview list so the weighting shows even before the next interview re-saves readiness.
  const iv = interviews.length ? recencyAvg(interviews.slice(0, 5).map((i) => i.overall)) : (readiness?.interview_avg ?? null);
  const overall = diag == null && iv == null ? null : diag == null ? iv : iv == null ? diag : Math.round(0.4 * diag + 0.6 * iv);
  const level = (readiness?.interview_level ?? 2) as 1 | 2 | 3;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Dashboard"
        title={`Hi ${first}`}
        action={<ButtonLink href="/plan" variant="secondary">See my plan</ButtonLink>}
      >
        {profile?.target_role ? `Preparing for ${profile.target_role}${profile.company_type !== "any" ? ` at ${profile.company_type} companies` : ""}.` : "Your placement readiness at a glance."}
      </PageHeader>

      {tracks.length > 0 && <TrackSwitcher tracks={tracks} />}

      <TodayCard step={plan.today} done={plan.done} total={plan.total} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Link href="/plan" data-tilt className="glass rounded-[22px] p-4 transition-colors hover:bg-white/70">
          <span className="text-xs text-muted">My plan</span>
          <span className="mt-1 block font-medium">
            {plan.done} of {plan.total} steps done
          </span>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
            <span className="block h-full rounded-full bg-brand" style={{ width: `${plan.total ? Math.round((plan.done / plan.total) * 100) : 0}%` }} />
          </span>
        </Link>
        <Link href="/dream-job" data-tilt className="glass rounded-[22px] p-4 transition-colors hover:bg-white/70">
          <span className="text-xs text-muted">Dream job</span>
          <span className="mt-1 block truncate font-medium">{plan.dream ? plan.dream.title : "Add the job you want"}</span>
          <span className="mt-0.5 block text-xs text-muted">
            {plan.gap ? `${plan.gap.skillMatch}% skill match${plan.dream?.company ? ` · ${plan.dream.company}` : ""}` : "Paste a job description to aim your plan at it"}
          </span>
        </Link>
        <Link href="/resume-check" data-tilt className="glass rounded-[22px] p-4 transition-colors hover:bg-white/70">
          <span className="text-xs text-muted">Resume</span>
          <span className="mt-1 block font-medium">{plan.gap?.checks.find((c) => c.label === "Resume check")?.value ?? resumeScore ?? "Not checked yet"}</span>
          <span className="mt-0.5 block text-xs text-muted">See what to fix, in order</span>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="flex flex-col items-center gap-3 text-center">
          <h2 className="self-start text-sm font-semibold">Placement readiness</h2>
          <ScoreRing value={overall} size={150} label="readiness" />
          <p className="text-xs text-muted">Aptitude and mock interviews combined. Interviews count more once you have done some.</p>
          <Link href="/review" className="mt-1 text-sm font-semibold text-brand hover:underline">
            Read your honest review
          </Link>
        </Card>

        <Card className="flex flex-col items-center gap-1">
          <div className="flex w-full items-center justify-between">
            <h2 className="text-[15px] font-semibold">Diagnostic profile</h2>
            <Link href="/aptitude" className="text-xs text-brand hover:underline">
              {apt == null ? "Take stage 1" : dom == null ? "Take stage 2" : "Retake"}
            </Link>
          </div>
          <RadarChart axes={readinessAxes(readiness && { ...readiness, interview_avg: iv })} size={300} />
          <p className="text-xs text-muted">The red dashed ring is 50, a typical campus pass level.</p>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Voice interview</h2>
            <Badge tone="violet">{LEVEL_LABEL[level]}</Badge>
          </div>
          <p className="text-sm text-muted">{LEVEL_NOTE[level]}</p>
          <div className="flex items-end justify-between">
            <div>
              <p className="font-display text-4xl font-medium">{iv ?? "–"}</p>
              <p className="text-xs text-muted">recent average, latest counts most</p>
            </div>
            <span className="text-xs text-muted">{interviews.length} done</span>
          </div>
          <Trend values={interviews.map((i) => i.overall).reverse()} />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card className="space-y-3">
          <h2 className="text-[15px] font-semibold">Focus areas</h2>
          {readiness?.focus_areas.length ? (
            <div className="flex flex-wrap gap-2">
              {readiness.focus_areas.map((f) => (
                <Badge key={f} tone="warn">
                  {f}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">Take the diagnostic or an interview and your weak spots will show up here.</p>
          )}
          {profile && (profile.skills.length > 0 || profile.domains.length > 0) && (
            <>
              <h3 className="pt-2 text-xs font-medium text-muted">Your skills</h3>
              <div className="flex flex-wrap gap-1.5">
                {profile.skills.slice(0, 14).map((s) => (
                  <Badge key={s}>{s}</Badge>
                ))}
              </div>
            </>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Recent interviews</h2>
            <Link href="/reports" className="text-xs text-brand hover:underline">
              All reports
            </Link>
          </div>
          {interviews.length === 0 ? (
            <p className="text-sm text-muted">No interviews yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {interviews.slice(0, 5).map((r) => (
                <li key={r.id}>
                  <Link href={`/reports/${r.id}`} className="flex items-center gap-3 py-3 text-sm hover:text-brand">
                    <Badge tone={scoreTone(r.overall)} className="w-11 justify-center font-mono">
                      {r.overall}
                    </Badge>
                    <span className="flex-1 truncate">
                      {new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                      {r.weak_areas.length > 0 && <span className="text-muted"> · {r.weak_areas.slice(0, 2).join(", ")}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
