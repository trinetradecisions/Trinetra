"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Plan, PlanStep } from "@/lib/plan";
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
    <Card className="glass-strong grid gap-5 rounded-[30px] p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
      <div>
        <p className="text-sm font-medium text-brand">Today&apos;s step</p>
        <h2 className="mt-1 font-display text-2xl font-medium sm:text-[28px]">{step.title}</h2>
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

  const tick = async (s: PlanStep) => {
    setBusy(s.id);
    setError("");
    const r = await fetch("/api/plan/tick", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: s.id, done: !s.done }) }).catch(() => null);
    setBusy(null);
    if (!r?.ok) setError("Could not save that. Please try again in a minute.");
    else router.refresh();
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="My plan" title={plan.dream ? `Your road to ${plan.dream.title}` : "Your preparation plan"}>
        {plan.dream
          ? `Built from your results and the job description${plan.dream.company ? ` for ${plan.dream.company}` : ""}. It updates itself as you go.`
          : "Built from your results. It updates itself as you go. Add a dream job to aim it at one role."}
      </PageHeader>

      <TodayCard step={plan.today} done={plan.done} total={plan.total} />
      {error && <Notice tone="bad">{error}</Notice>}

      <div className="space-y-2">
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
