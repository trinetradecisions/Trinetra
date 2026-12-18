"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Plan, PlanStep } from "@/lib/plan";
import { fmtDay, type Task } from "@/lib/weekly-plan";
import { Badge, Button, ButtonLink, Card, Notice, PageHeader } from "./ui";

const time = (m: number) => (m >= 120 ? `about ${Math.round(m / 60)} hours over a week` : m >= 60 ? "about an hour" : `${m} min`);

/** Today's step, as a large card. Also used on the home screen. */
export function TodayCard({ step, done, total }: { step: PlanStep | null; done: number; total: number }) {
  if (!step)
    return (
      <Card className="glass-strong space-y-2 rounded-[30px] p-6 sm:p-8">
        <p className="text-sm font-medium text-ok">Every step done</p>
        <h2 className="font-display text-2xl font-medium">You are interview ready.</h2>
        <p className="text-muted">Keep a mock interview going every week, and add a new dream job when you apply somewhere new.</p>
      </Card>
    );
  return (
    <Card data-tilt className="glass-strong grid gap-5 rounded-[30px] p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
      <div>
        <p className="text-sm font-medium text-brand">Today&apos;s step</p>
        <h2 data-depth="1" className="mt-1 font-display text-2xl font-medium sm:text-[28px]">{step.title}</h2>
        <p className="mt-2 max-w-xl leading-relaxed text-muted">{step.detail}</p>
        <p className="mt-3 text-xs text-muted">
          {time(step.minutes)} · {done} of {total} steps done
        </p>
      </div>
      <ButtonLink href={step.href} className="justify-self-start px-6 sm:justify-self-end">
        {step.cta}
      </ButtonLink>
    </Card>
  );
}

function Progress({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-ink/[0.07]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Plan progress">
      <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function PlanView({ plan }: { plan: Plan }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [at, setAt] = useState("19:00");

  const setDone = async (id: string, done: boolean) => {
    setBusy(id);
    setError("");
    const r = await fetch("/api/plan/tick", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: id, done }) }).catch(() => null);
    setBusy(null);
    if (!r?.ok) setError("Could not save that. Please try again in a minute.");
    else router.refresh();
  };
  const tick = (s: PlanStep) => setDone(s.id, !s.done);

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="My plan" title={plan.dream ? `Your road to ${plan.dream.title}` : "Your preparation plan"}>
        {plan.dream
          ? `Built from your results and the job description${plan.dream.company ? ` for ${plan.dream.company}` : ""}. It updates itself as you go.`
          : "Built from your results. It updates itself as you go. Add a dream job to aim it at one role."}
      </PageHeader>

      <TodayCard step={plan.today} done={plan.done} total={plan.total} />
      {error && <Notice tone="bad">{error}</Notice>}

      <WeeklySection plan={plan} busy={busy} setDone={setDone} />

      <div className="space-y-2 pt-2">
        <h2 className="text-lg font-semibold">Milestones</h2>
        <div className="flex justify-between text-sm">
          <span className="font-medium">Progress</span>
          <span className="text-muted">
            {plan.done} of {plan.total}
          </span>
        </div>
        <Progress done={plan.done} total={plan.total} />
      </div>

      <ol className="space-y-6">
        {plan.stages.map((stage, si) => {
          const left = stage.steps.filter((s) => !s.done).length;
          return (
            <li key={stage.id}>
              <Card className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex gap-3">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-mono text-sm ${left === 0 ? "bg-ok text-white" : "bg-ink/[0.06] text-ink"}`}>
                      {left === 0 ? "✓" : si + 1}
                    </span>
                    <div>
                      <h2 className="text-[15px] font-semibold">{stage.title}</h2>
                      <p className="text-sm text-muted">{stage.blurb}</p>
                    </div>
                  </div>
                  <Badge tone={left === 0 ? "ok" : "muted"}>{left === 0 ? "Done" : `${left} to do`}</Badge>
                </div>
                {stage.steps.length === 0 ? (
                  <p className="pl-11 text-sm text-muted">Nothing here yet: take the tests above and this fills in.</p>
                ) : (
                  <ul className="divide-y divide-line sm:pl-11">
                    {stage.steps.map((s) => (
                      <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                        {s.manual ? (
                          <input
                            type="checkbox"
                            className="h-5 w-5 shrink-0 accent-[var(--ok)]"
                            checked={s.done}
                            disabled={busy === s.id}
                            onChange={() => void tick(s)}
                            aria-label={`Mark "${s.title}" as ${s.done ? "not done" : "done"}`}
                          />
                        ) : (
                          <span
                            className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] ${s.done ? "bg-ok text-white" : "border border-ink/25"}`}
                            aria-label={s.done ? "Done" : "Not done"}
                          >
                            {s.done ? "✓" : ""}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 basis-[calc(100%-2rem)] sm:basis-0">
                          <span className={`block text-sm font-medium ${s.done ? "text-muted line-through decoration-ink/30" : ""}`}>{s.title}</span>
                          <span className="block text-xs leading-relaxed text-muted">{s.detail}</span>
                        </span>
                        {!s.done && (
                          <ButtonLink href={s.href} variant={s === plan.today ? "primary" : "secondary"} className="ml-8 px-3.5 py-1.5 text-sm sm:ml-0">
                            {s.cta}
                          </ButtonLink>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </li>
          );
        })}
      </ol>

      <Card className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[15px] font-semibold">A daily reminder</h2>
          <p className="mt-1 max-w-lg text-sm text-muted">
            Add a 30-minute preparation slot to your phone&apos;s calendar for the next 4 weeks. It reminds you 10 minutes before and opens this plan.
          </p>
        </div>
        <form action="/api/plan/calendar" method="get" className="flex items-end gap-2">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted">Time</span>
            <input
              type="time"
              name="time"
              value={at}
              onChange={(e) => setAt(e.target.value)}
              className="rounded-xl border border-line bg-white/80 px-3 py-2 text-sm"
              required
            />
          </label>
          <Button type="submit" variant="secondary">
            Add to calendar
          </Button>
        </form>
      </Card>
    </div>
  );
}

const PACE: Record<string, { tone: "ok" | "warn" | "brand" | "muted"; text: string }> = {
  ahead: { tone: "ok", text: "Ahead of plan" },
  "on track": { tone: "ok", text: "On track" },
  behind: { tone: "warn", text: "Behind plan" },
  "not started": { tone: "muted", text: "Not started" },
  finished: { tone: "brand", text: "Plan finished" },
};

const mins = (m: number) => (m >= 60 ? `${Math.round((m / 60) * 2) / 2} h` : `${m} min`);

function Bar({ start, now, forecast, target }: { start: number; now: number; forecast: number; target: number }) {
  // Positions on a 0-100 track; target marked with a tick.
  return (
    <div className="relative h-2 w-full rounded-full bg-ink/[0.07]" aria-hidden>
      <div className="absolute inset-y-0 left-0 rounded-full bg-brand/25" style={{ width: `${forecast}%` }} />
      <div className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${Math.max(now, start)}%` }} />
      <div className="absolute -top-1 -bottom-1 w-0.5 rounded bg-ink/60" style={{ left: `${target}%` }} />
    </div>
  );
}

function TaskList({ tasks, v, ticked, busy, setDone }: { tasks: Task[]; v: string; ticked: Set<string>; busy: string | null; setDone: (id: string, done: boolean) => void }) {
  return (
    <ul className="divide-y divide-line">
      {tasks.map((t) => {
        const id = `wk:${v}:${t.id}`;
        const done = ticked.has(id);
        return (
          <li key={t.id} className="flex flex-wrap items-start gap-3 py-3">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--ok)]"
              checked={done}
              disabled={busy === id}
              onChange={() => setDone(id, !done)}
              aria-label={`Mark "${t.title}" as ${done ? "not done" : "done"}`}
            />
            <span className="min-w-0 flex-1 basis-[calc(100%-2rem)] sm:basis-0">
              <span className={`block text-sm font-medium ${done ? "text-muted line-through decoration-ink/30" : ""}`}>
                {t.title}
                {t.minutes > 0 && <span className="ml-2 text-xs font-normal text-muted">{mins(t.minutes)} this week</span>}
              </span>
              <span className="block text-xs leading-relaxed text-muted">{t.detail}</span>
            </span>
            {t.href && !done && (
              <ButtonLink href={t.href} variant="secondary" className="ml-8 px-3.5 py-1.5 text-sm sm:ml-0">
                Open
              </ButtonLink>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function WeeklySection({ plan, busy, setDone }: { plan: Plan; busy: string | null; setDone: (id: string, done: boolean) => void }) {
  const w = plan.weekly;
  if (!w)
    return (
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-[15px] font-semibold">Get a week-by-week plan</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Answer four quick questions (when your interview is, how much time you have, your level in each concept) and get a plan for every week up to
            the interview, with a readiness forecast.
          </p>
        </div>
        <ButtonLink href="/plan/setup">Build my weekly plan</ButtonLink>
      </Card>
    );
  const { plan: p, progress: g } = w;
  const ticked = new Set(w.ticked);
  const pace = PACE[g.pace];
  const notCovered = p.concepts.filter((c) => c.target - c.now >= 10 && c.minutes === 0);
  return (
    <section className="space-y-5" aria-label="Weekly plan">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="space-y-1">
          <p className="text-xs text-muted">Interview</p>
          <p className="font-display text-2xl font-medium">
            {g.daysLeft == null ? "Date not set" : g.daysLeft > 0 ? `${g.daysLeft} day${g.daysLeft > 1 ? "s" : ""} to go` : g.daysLeft === 0 ? "Today. Good luck!" : "Done"}
          </p>
          <p className="text-xs text-muted">{p.interviewDate ? fmtDay(p.interviewDate) : "Planned for 6 weeks"}</p>
        </Card>
        <Card className="space-y-1">
          <p className="text-xs text-muted">Readiness now</p>
          <p className="font-display text-2xl font-medium">{g.readinessLive}%</p>
          <p className="text-xs text-muted">
            Forecast at the interview: <span className="font-medium text-ink">{p.readinessProjected}%</span> if you follow the plan
          </p>
        </Card>
        <Card className="space-y-1">
          <p className="text-xs text-muted">Pace</p>
          <p className="pt-1">
            <Badge tone={pace.tone}>{pace.text}</Badge>
          </p>
          <p className="text-xs text-muted">
            {mins(g.doneMinutes)} of {mins(g.plannedMinutes)} done{g.pace === "behind" ? `; about ${mins(Math.max(0, g.expectedMinutes - g.doneMinutes))} to catch up` : ""}
          </p>
        </Card>
      </div>

      {p.tight && (
        <Notice tone="warn">
          Covering every gap needs about {p.hoursNeeded} hours a day. With {p.answers.hoursPerDay < 1 ? "30 minutes" : `${p.answers.hoursPerDay} hours`} a day, the plan does the most
          important ones first.
          {notCovered.length > 0 && ` Not covered in time: ${notCovered.map((c) => c.label).join(", ")}.`} More time or a later date would help.
        </Notice>
      )}

      {g.week ? (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-brand">
                Week {g.week.n} of {p.weeks.length} · {fmtDay(g.week.start)} to {fmtDay(g.week.end)}
              </p>
              <h2 className="mt-0.5 text-lg font-semibold first-letter:uppercase">{g.week.focus}</h2>
            </div>
            <ButtonLink href="/plan/setup" variant="ghost" className="text-brand">
              Change answers
            </ButtonLink>
          </div>
          <TaskList tasks={g.week.tasks} v={p.v} ticked={ticked} busy={busy} setDone={setDone} />
        </Card>
      ) : (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm">Your plan has ended. Build a new one for your next interview.</p>
          <ButtonLink href="/plan/setup">Build a new plan</ButtonLink>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <Card className="space-y-4">
          <div>
            <h2 className="text-[15px] font-semibold">Readiness by concept</h2>
            <p className="mt-1 text-xs text-muted">Dark: where you are now. Light: where the plan should take you. Line: the level to aim for.</p>
          </div>
          <ul className="space-y-3.5">
            {g.concepts.map((c) => (
              <li key={c.id} className="space-y-1.5">
                <p className="flex justify-between gap-3 text-sm">
                  <span className="first-letter:uppercase">{c.label}</span>
                  <span className="text-xs text-muted">
                    {c.live} → {c.projected} / {c.target}
                  </span>
                </p>
                <Bar start={c.now} now={c.live} forecast={c.projected} target={c.target} />
              </li>
            ))}
          </ul>
        </Card>
        <Card className="space-y-3">
          <h2 className="text-[15px] font-semibold">All weeks</h2>
          <ol className="space-y-2">
            {p.weeks.map((wk) => {
              const total = wk.tasks.length;
              const done = wk.tasks.filter((t) => ticked.has(`wk:${p.v}:${t.id}`)).length;
              const current = g.week?.n === wk.n;
              return (
                <li key={wk.n}>
                  <details className={`rounded-2xl border px-4 py-3 ${current ? "border-brand/30 bg-white" : "border-white/80 bg-white/45"}`} open={current}>
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">
                      <span>
                        <span className="font-medium">Week {wk.n}</span>
                        <span className="text-muted"> · {fmtDay(wk.start)} · </span>
                        <span className="first-letter:uppercase">{wk.focus}</span>
                      </span>
                      <span className="text-xs text-muted">
                        {done}/{total}
                      </span>
                    </summary>
                    {!current && <TaskList tasks={wk.tasks} v={p.v} ticked={ticked} busy={busy} setDone={setDone} />}
                    {current && <p className="pt-2 text-xs text-muted">This week: tasks are above.</p>}
                  </details>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </section>
  );
}
