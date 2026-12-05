import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge, ButtonLink, Card, PageHeader, RadarChart, ScoreRing, readinessAxes, scoreTone } from "@/components/ui";
import { loadStudent, profileCompleteness, recentInterviews } from "@/lib/data";
import { routeTrack } from "@/lib/aptitude";
import { LEVEL_LABEL, TRACK_LABEL } from "@/lib/db";
import { createClient, getUser } from "@/lib/supabase/server";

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
  const [{ profile, experiences, readiness }, interviews] = await Promise.all([loadStudent(supabase, user.id), recentInterviews(supabase, user.id, 8)]);
  const done = profileCompleteness(profile, experiences);
  const first = profile?.full_name?.split(" ")[0] || "there";
  const apt = readiness?.aptitude ?? null;
  const dom = readiness?.domain ?? null;
  const diag = readiness?.diagnostic ?? apt;
  const iv = readiness?.interview_avg ?? null;
  const overall = diag == null && iv == null ? null : diag == null ? iv : iv == null ? diag : Math.round(0.4 * diag + 0.6 * iv);
  const track = readiness?.track || routeTrack(profile?.target_role ?? "", profile?.stream ?? "", profile?.branch ?? "");
  const level = (readiness?.interview_level ?? 2) as 1 | 2 | 3;

  const steps = [
    { label: "Build your profile", sub: done.percent === 100 ? "Complete" : `${done.percent}% · add ${done.missing.slice(0, 2).join(", ")}`, ok: done.percent >= 80, href: "/profile" },
    { label: "Stage 1 · General aptitude", sub: apt == null ? "20 adaptive questions, about 15 minutes" : `Scored ${apt}`, ok: apt != null, href: "/aptitude" },
    { label: `Stage 2 · ${TRACK_LABEL[track]}`, sub: dom == null ? "8 questions routed to your target role" : `Scored ${dom}`, ok: dom != null, href: "/aptitude" },
    { label: "Stage 3 · Voice interview", sub: interviews.length ? `${interviews.length} done` : "15 minutes with Emma", ok: interviews.length > 0, href: "/interview" },
  ];
  const nextStep = steps.find((s) => !s.ok);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Dashboard"
        title={`Hi ${first}`}
        action={<ButtonLink href={nextStep?.href ?? "/interview"}>{nextStep ? nextStep.label : "Start a voice interview"}</ButtonLink>}
      >
        {profile?.target_role ? `Preparing for ${profile.target_role}${profile.company_type !== "any" ? ` at ${profile.company_type} companies` : ""}.` : "Your placement readiness at a glance."}
      </PageHeader>

      {nextStep && (
        <Card>
          <h2 className="text-[15px] font-semibold">Get started</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.label}>
                <Link
                  href={s.href}
                  className={`flex h-full items-start gap-3 rounded-2xl border p-4 transition ${s === nextStep ? "border-brand/25 bg-white shadow-[0_12px_28px_-18px_rgba(51,64,196,0.55)]" : "border-white/80 bg-white/45 hover:bg-white/75"}`}
                >
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full font-mono text-xs ${s.ok ? "bg-ok text-white" : s === nextStep ? "bg-brand text-white" : "bg-ink/[0.06] text-muted"}`}
                  >
                    {s.ok ? "✓" : i + 1}
                  </span>
                  <span>
                    <span className="block text-sm font-medium">{s.label}</span>
                    <span className="mt-0.5 block text-xs text-muted">{s.sub}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      )}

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
          <RadarChart axes={readinessAxes(readiness)} size={300} />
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
              <p className="text-xs text-muted">average of recent interviews</p>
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
