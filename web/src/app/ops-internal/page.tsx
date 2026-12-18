import AutoRefresh from "@/components/admin/AutoRefresh";
import { DailyBars, tint } from "@/components/admin/charts";
import CostCard from "@/components/admin/CostCard";
import { Badge, Card, Notice } from "@/components/ui";
import { FLAG_LABEL, bankCoverage, bankRows, getAdmin, loadAnalytics, type ItemFlag } from "@/lib/admin";

const RANGES = [7, 30, 90] as const;
const BANDS = ["0", "10", "20", "30", "40", "50", "60", "70", "80", "90"];
const FLAG_TONE: Record<ItemFlag, "ok" | "warn" | "bad" | "muted"> = { good: "ok", few: "muted", easy: "warn", hard: "warn", weak: "warn", key: "bad" };
const STAGE_NAME = { general: "Stage 1 · general aptitude", domain: "Stage 2 · domain" } as const;

function Tile({ label, value, note }: { label: string; value: number | string; note?: string }) {
  return (
    <div className="glass rounded-[22px] p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-medium tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

function Th({ children, right }: { children?: React.ReactNode; right?: boolean }) {
  return <th className={`px-3 py-2 text-xs font-medium text-muted ${right ? "text-right" : "text-left"}`}>{children}</th>;
}
function Td({ children, right, className = "" }: { children?: React.ReactNode; right?: boolean; className?: string }) {
  return <td className={`px-3 py-2 tabular-nums ${right ? "text-right" : ""} ${className}`}>{children}</td>;
}

export default async function OpsConsole({ searchParams }: PageProps<"/ops-internal">) {
  const admin = await getAdmin();
  if (!admin) return null; // the layout already returned 404
  const sp = await searchParams;
  const days = RANGES.includes(Number(sp.days) as (typeof RANGES)[number]) ? Number(sp.days) : 30;
  const flagFilter = typeof sp.flag === "string" && sp.flag in FLAG_LABEL ? (sp.flag as ItemFlag) : null;
  const { data: a, error } = await loadAnalytics(admin.supabase, days);

  if (!a)
    return (
      <Notice tone="bad">
        Analytics are unavailable: {error}. Run <code>supabase/migrations/20261206000000_admin_timer_history.sql</code> in the Supabase SQL Editor, then
        sign out and in again so your admin role is in the session.
      </Notice>
    );

  const t = a.totals;
  const items = bankRows(a);
  const flagCounts = items.reduce<Record<string, number>>((m, r) => ({ ...m, [r.flag]: (m[r.flag] ?? 0) + 1 }), {});
  const shownItems = (flagFilter ? items.filter((r) => r.flag === flagFilter) : items).sort(
    (x, y) => Number(x.flag === "good" || x.flag === "few") - Number(y.flag === "good" || y.flag === "few") || y.answered - x.answered,
  );
  const coverage = bankCoverage();
  const csv = (table: string) => `/api/ops/analytics?days=${days}&format=csv&table=${table}`;
  const q = (extra: Record<string, string | number | null>) => {
    const p = new URLSearchParams({ days: String(days) });
    for (const [k, v] of Object.entries(extra)) if (v != null) p.set(k, String(v));
    return `?${p}`;
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">Ops console</h1>
          <div className="mt-2">
            <AutoRefresh at={a.generated_at} />
          </div>
        </div>
        <nav className="glass flex rounded-full p-1 text-sm" aria-label="Date range">
          {RANGES.map((r) => (
            <a
              key={r}
              href={q({ days: r, flag: flagFilter })}
              aria-current={r === days ? "page" : undefined}
              className={`rounded-full px-4 py-1.5 font-medium ${r === days ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink"}`}
            >
              {r} days
            </a>
          ))}
        </nav>
      </div>

      {/* ── Live and totals */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7" aria-label="Key numbers">
        <div className="glass-strong rounded-[22px] p-4">
          <p className="flex items-center gap-2 text-sm text-muted">
            <span className="h-2 w-2 rounded-full bg-kumkum motion-safe:animate-pulse" aria-hidden />
            Taking a test now
          </p>
          <p className="mt-1 font-display text-3xl font-medium text-kumkum tabular-nums">{t.active_now}</p>
          <p className="mt-1 text-xs text-muted">synced in the last 15 min</p>
        </div>
        <Tile label="Students" value={t.students} note={`${t.signups_today} today · ${t.signups_7d} this week`} />
        <Tile label="Active today" value={t.dau} />
        <Tile label="Active, 7 days" value={t.wau} />
        <Tile label="Active, 30 days" value={t.mau} note={t.mau ? `Stickiness ${Math.round((100 * t.dau) / t.mau)}% (today ÷ 30 days)` : undefined} />
        <Tile label="Voice interviews" value={t.interviews} />
        <Tile label="Reviews written" value={t.reviews} />
      </section>

      {/* ── What the AI services cost (cost meter) */}
      <CostCard supabase={admin.supabase} days={days} />

      {/* ── Daily trends: one measure per chart (no dual axes) */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Last {days} days</h2>
          <a href={csv("daily")} className="text-sm font-medium text-brand hover:underline">
            Download CSV
          </a>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <DailyBars title="Sign-ups" data={a.daily.map((x) => ({ d: x.d, v: x.signups }))} />
          <DailyBars title="Active students" data={a.daily.map((x) => ({ d: x.d, v: x.active }))} total={`${t.mau}`} />
          <DailyBars title="Tests started" data={a.daily.map((x) => ({ d: x.d, v: x.started }))} />
          <DailyBars title="Tests completed" data={a.daily.map((x) => ({ d: x.d, v: x.completed }))} />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        {/* ── Completion funnel */}
        <Card className="space-y-3">
          <h2 className="text-[15px] font-semibold">Assessment completion</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line">
                  <Th>Stage</Th>
                  <Th right>Started</Th>
                  <Th right>Completed</Th>
                  <Th right>Timed out</Th>
                  <Th right>Abandoned</Th>
                  <Th right>Now</Th>
                  <Th>Completion</Th>
                </tr>
              </thead>
              <tbody>
                {a.funnel.map((f) => (
                  <tr key={f.stage} className="border-b border-line/60 last:border-0">
                    <Td>{STAGE_NAME[f.stage]}</Td>
                    <Td right>{f.started}</Td>
                    <Td right>{f.completed}</Td>
                    <Td right>{f.timeout}</Td>
                    <Td right>{f.abandoned}</Td>
                    <Td right>{f.in_progress}</Td>
                    <Td>
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 w-20 overflow-hidden rounded-full bg-ink/[0.07]">
                          <span className="block h-full rounded-full bg-brand" style={{ width: `${f.completion_rate ?? 0}%` }} />
                        </span>
                        {f.completion_rate == null ? "–" : `${f.completion_rate}%`}
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">Completion = completed ÷ (started − still in progress). Timed-out attempts count as completed.</p>
        </Card>

        {/* ── Retention cohorts */}
        <Card className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[15px] font-semibold">Weekly retention</h2>
            <a href={csv("cohorts")} className="text-sm font-medium text-brand hover:underline">
              CSV
            </a>
          </div>
          {a.cohorts.length === 0 ? (
            <p className="text-sm text-muted">No sign-ups in the last 9 weeks.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line">
                    <Th>Sign-up week</Th>
                    <Th right>Students</Th>
                    {["Week 1", "Week 2", "Week 3", "Week 4"].map((w) => (
                      <Th key={w} right>
                        {w}
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {a.cohorts.map((c) => (
                    <tr key={c.week}>
                      <Td>{new Date(`${c.week}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</Td>
                      <Td right>{c.size}</Td>
                      {[c.w1, c.w2, c.w3, c.w4].map((v, i) => (
                        <td key={i} className="p-0.5">
                          <span
                            className={`block rounded-md px-2 py-1.5 text-right tabular-nums ${v >= 55 ? "text-white" : ""}`}
                            style={{ backgroundColor: tint(v / 100) }}
                          >
                            {v}%
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-muted">Share of each week&apos;s sign-ups who did anything (test, answer, interview) in the weeks after.</p>
        </Card>
      </div>

      {/* ── Percentile heatmap */}
      <Card className="space-y-3">
        <h2 className="text-[15px] font-semibold">Score distribution by section</h2>
        {a.heatmap.length === 0 ? (
          <p className="text-sm text-muted">No completed tests yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line">
                  <Th>Section</Th>
                  <Th right>Students</Th>
                  {BANDS.map((b) => (
                    <Th key={b} right>
                      {b}+
                    </Th>
                  ))}
                  <Th right>Median</Th>
                  <Th right>90th pct</Th>
                </tr>
              </thead>
              <tbody>
                {a.heatmap.map((h) => {
                  const rowMax = Math.max(1, ...h.bands);
                  return (
                    <tr key={h.section}>
                      <Td className="whitespace-nowrap">{h.section}</Td>
                      <Td right>{h.n}</Td>
                      {h.bands.map((n, i) => (
                        <td key={i} className="p-0.5">
                          <span
                            title={`${h.section}, score ${BANDS[i]}–${i === 9 ? 100 : Number(BANDS[i]) + 9}: ${n} students (${Math.round((100 * n) / h.n)}%)`}
                            className={`block rounded-md px-2 py-1.5 text-right tabular-nums ${n / rowMax >= 0.6 ? "text-white" : n ? "" : "text-muted/60"}`}
                            style={{ backgroundColor: n ? tint(n / rowMax) : "rgba(255,255,255,.45)" }}
                          >
                            {n}
                          </span>
                        </td>
                      ))}
                      <Td right>{Math.round(h.p50)}</Td>
                      <Td right>{Math.round(h.p90)}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted">Latest completed attempt per student. Darker = more students in that score band (shaded within each row). 50 is a typical campus pass.</p>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-[15px] font-semibold">Streams</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line">
                <Th>Stream</Th>
                <Th right>Students</Th>
                <Th right>Tested</Th>
                <Th right>Avg diagnostic</Th>
              </tr>
            </thead>
            <tbody>
              {a.streams.map((s) => (
                <tr key={s.stream} className="border-b border-line/60 last:border-0">
                  <Td className="capitalize">{s.stream}</Td>
                  <Td right>{s.students}</Td>
                  <Td right>{s.tested}</Td>
                  <Td right>{s.avg_diagnostic ?? "–"}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card className="space-y-3">
          <h2 className="text-[15px] font-semibold">Top colleges</h2>
          {a.colleges.length === 0 ? (
            <p className="text-sm text-muted">No colleges entered yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line">
                  <Th>College</Th>
                  <Th right>Students</Th>
                  <Th right>Avg diagnostic</Th>
                </tr>
              </thead>
              <tbody>
                {a.colleges.map((c) => (
                  <tr key={c.college} className="border-b border-line/60 last:border-0">
                    <Td>{c.college}</Td>
                    <Td right>{c.students}</Td>
                    <Td right>{c.avg_diagnostic ?? "–"}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      {/* ── Question bank */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-lg font-semibold">Question bank · {items.length} questions</h2>
          <a href={csv("items")} className="text-sm font-medium text-brand hover:underline">
            Download item statistics (CSV)
          </a>
        </div>

        <Card className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line">
                <Th>Section</Th>
                {["Easy (1)", "2", "Medium (3)", "4", "Hard (5)"].map((d) => (
                  <Th key={d} right>
                    {d}
                  </Th>
                ))}
                <Th right>Total</Th>
              </tr>
            </thead>
            <tbody>
              {coverage.map((c) => (
                <tr key={c.group} className="border-b border-line/60 last:border-0">
                  <Td>{c.group}</Td>
                  {c.byDifficulty.map((n, i) => (
                    <Td key={i} right className={n < 3 ? "text-warn" : ""}>
                      {n}
                    </Td>
                  ))}
                  <Td right className="font-semibold">
                    {c.total}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <div className="flex flex-wrap gap-2 text-sm" aria-label="Filter questions">
          <a href={q({ flag: null })} className={`rounded-full px-3 py-1 ${!flagFilter ? "bg-ink text-white" : "glass text-muted hover:text-ink"}`}>
            All {items.length}
          </a>
          {(Object.keys(FLAG_LABEL) as ItemFlag[]).map((f) => (
            <a key={f} href={q({ flag: f })} className={`rounded-full px-3 py-1 ${flagFilter === f ? "bg-ink text-white" : "glass text-muted hover:text-ink"}`}>
              {FLAG_LABEL[f]} {flagCounts[f] ?? 0}
            </a>
          ))}
        </div>

        <Card className="p-0 sm:p-0">
          <div className="max-h-[640px] overflow-auto rounded-[26px]">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="sticky top-0 z-10 bg-white/90 backdrop-blur">
                <tr className="border-b border-line">
                  <Th>Question</Th>
                  <Th>Section · topic</Th>
                  <Th right>Level</Th>
                  <Th right>Shown</Th>
                  <Th right>Answered</Th>
                  <Th right>Pass rate</Th>
                  <Th right>Avg time</Th>
                  <Th right>Discrimination</Th>
                  <Th right>Point-biserial</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {shownItems.map((r) => (
                  <tr key={r.id} className="border-b border-line/60 align-top last:border-0">
                    <Td className="max-w-[340px]">
                      <span className="mr-2 text-xs text-muted">{r.id}</span>
                      <span className="line-clamp-2">{r.q}</span>
                    </Td>
                    <Td className="text-muted">
                      {r.group} · {r.topic}
                    </Td>
                    <Td right>{r.difficulty}</Td>
                    <Td right>{r.shown}</Td>
                    <Td right>{r.answered}</Td>
                    <Td right>{r.pass_rate == null ? "–" : `${r.pass_rate}%`}</Td>
                    <Td right>{r.avg_time_s == null ? "–" : `${r.avg_time_s}s`}</Td>
                    <Td right>{r.discrimination ?? "–"}</Td>
                    <Td right>{r.point_biserial ?? "–"}</Td>
                    <Td>
                      <Badge tone={FLAG_TONE[r.flag]}>{FLAG_LABEL[r.flag]}</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <p className="text-xs text-muted">
          Pass rate = share answering correctly (healthy 15–90%). Discrimination = pass rate in the top 27% of test-takers minus the bottom 27% (≥ 0.2 is
          good; below 0 usually means a wrong answer key). Point-biserial = correlation between getting this item right and the stage score.
        </p>
      </section>
    </div>
  );
}
