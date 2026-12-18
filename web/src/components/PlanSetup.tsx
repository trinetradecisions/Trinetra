"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { HOURS_PER_DAY, LEVEL_LABEL, addDays, fmtDay, type Answers, type Concept, type Level, type Worry } from "@/lib/weekly-plan";
import { Button, Card, Notice, PageHeader } from "./ui";

const WORRIES: { id: Worry; label: string; sub: string }[] = [
  { id: "aptitude", label: "The aptitude test", sub: "Maths, reasoning, English under time" },
  { id: "technical", label: "Technical or domain questions", sub: "The subjects and skills of the job" },
  { id: "coding", label: "Coding round", sub: "Writing code to solve problems" },
  { id: "hr", label: "HR and talking about myself", sub: "Confidence, projects, why this job" },
  { id: "none", label: "Nothing in particular", sub: "Balance everything" },
];

const hoursLabel = (h: number) => (h < 1 ? "30 min" : `${h} hour${h > 1 ? "s" : ""}`);

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`rounded-full border px-4 py-2 text-sm font-medium transition ${on ? "border-brand bg-brand text-white" : "border-line bg-white/70 text-ink hover:border-brand/40"}`}
    >
      {children}
    </button>
  );
}

/** Four short questions, one screen each, then the plan is built. */
export default function PlanSetup({
  concepts,
  target,
  fromDreamJob,
  previous,
  today,
  available,
}: {
  concepts: Concept[];
  target: { title: string; company: string } | null;
  fromDreamJob: boolean;
  previous: Answers | null;
  today: string;
  available: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const prevDate = previous?.interviewDate && previous.interviewDate > today ? previous.interviewDate : null;
  const [date, setDate] = useState<string | null>(prevDate);
  const [unsure, setUnsure] = useState(!!previous && !prevDate);
  const [hours, setHours] = useState<number>(previous?.hoursPerDay ?? 1);
  const [days, setDays] = useState<number>(previous?.daysPerWeek ?? 6);
  const [levels, setLevels] = useState<Record<string, Level>>(() => Object.fromEntries(concepts.map((c) => [c.id, previous?.levels[c.id] ?? 0])) as Record<string, Level>);
  const [worry, setWorry] = useState<Worry | null>(previous?.worry ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const role = target ? `${target.title}${target.company ? ` at ${target.company}` : ""}` : "your interviews";
  const unrated = concepts.filter((c) => !levels[c.id]).length;
  const steps = ["When", "Time", "Your level", "Worries"];
  const canNext = [!!date || unsure, true, unrated === 0, !!worry][step];

  const submit = async () => {
    setBusy(true);
    setError("");
    const body: Answers = { interviewDate: unsure ? null : date, hoursPerDay: hours, daysPerWeek: days, worry: worry ?? "none", levels };
    try {
      const r = await fetch("/api/plan/weekly", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again.");
      router.push("/plan");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network problem. Please try again.");
      setBusy(false);
    }
  };

  const quick = [
    { label: "In 2 weeks", d: addDays(today, 14) },
    { label: "In a month", d: addDays(today, 30) },
    { label: "In 2 months", d: addDays(today, 60) },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader eyebrow="Weekly plan" title={`Plan your preparation for ${role}`}>
        Four quick questions. Your answers and your TRINETRA results become a week-by-week plan up to your interview.
      </PageHeader>
      {!available && <Notice tone="warn">Weekly plans are being set up and will open shortly.</Notice>}
      {!fromDreamJob && (
        <Notice tone="brand">
          Tip: <Link href="/dream-job" className="font-semibold underline">add your dream job</Link> first, and the plan will cover the exact skills it asks for.
        </Notice>
      )}

      <ol className="flex gap-2" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s} className="flex-1">
            <span className={`block h-1.5 rounded-full ${i <= step ? "bg-brand" : "bg-ink/[0.08]"}`} />
            <span className={`mt-1.5 block text-xs ${i === step ? "font-medium text-ink" : "text-muted"}`}>{s}</span>
          </li>
        ))}
      </ol>

      <Card className="space-y-5">
        {step === 0 && (
          <>
            <div>
              <h2 className="text-lg font-semibold">When is your interview likely?</h2>
              <p className="mt-1 text-sm text-muted">The campus drive or the date the company gave you. A rough guess is fine.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {quick.map((q) => (
                <Chip key={q.label} on={!unsure && date === q.d} onClick={() => (setDate(q.d), setUnsure(false))}>
                  {q.label}
                </Chip>
              ))}
              <Chip on={unsure} onClick={() => (setUnsure(true), setDate(null))}>
                Not sure yet
              </Chip>
            </div>
            <label className="block text-sm">
              <span className="mb-1.5 block text-muted">Or pick the date</span>
              <input
                type="date"
                min={addDays(today, 1)}
                max={addDays(today, 180)}
                value={!unsure && date ? date : ""}
                onChange={(e) => (setDate(e.target.value || null), setUnsure(false))}
                className="rounded-xl border border-line bg-white/80 px-3 py-2"
              />
            </label>
            {unsure && <p className="text-sm text-muted">We will plan 6 weeks. Come back and set the date when you know it.</p>}
            {!unsure && date && <p className="text-sm text-muted">Interview on {fmtDay(date)}.</p>}
          </>
        )}

        {step === 1 && (
          <>
            <div>
              <h2 className="text-lg font-semibold">How much time can you give?</h2>
              <p className="mt-1 text-sm text-muted">Be honest: a plan you can keep beats a plan you abandon.</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Each study day</p>
              <div className="flex flex-wrap gap-2">
                {HOURS_PER_DAY.map((h) => (
                  <Chip key={h} on={hours === h} onClick={() => setHours(h)}>
                    {hoursLabel(h)}
                  </Chip>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Days a week</p>
              <div className="flex flex-wrap gap-2">
                {[3, 4, 5, 6, 7].map((d) => (
                  <Chip key={d} on={days === d} onClick={() => setDays(d)}>
                    {d} days
                  </Chip>
                ))}
              </div>
            </div>
            <p className="text-sm text-muted">That is about {Math.round(hours * days * 10) / 10} hours a week.</p>
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <h2 className="text-lg font-semibold">How well do you know each of these?</h2>
              <p className="mt-1 text-sm text-muted">
                {fromDreamJob ? "The skills come from your dream job. " : ""}Where you have a TRINETRA score, we combine it with your answer.
              </p>
            </div>
            <ul className="divide-y divide-line">
              {concepts.map((c) => (
                <li key={c.id} className="space-y-2 py-3.5">
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium first-letter:uppercase">{c.label}</span>
                    {c.measured != null && <span className="text-xs text-muted">Your score: {c.measured}</span>}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label={c.label}>
                    {([1, 2, 3, 4] as Level[]).map((l) => (
                      <button
                        key={l}
                        type="button"
                        role="radio"
                        aria-checked={levels[c.id] === l}
                        onClick={() => setLevels({ ...levels, [c.id]: l })}
                        className={`rounded-xl border px-2 py-2 text-xs font-medium transition ${levels[c.id] === l ? "border-brand bg-brand-soft text-brand" : "border-line bg-white/60 text-muted hover:border-brand/40"}`}
                      >
                        {LEVEL_LABEL[l]}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            {unrated > 0 && <p className="text-sm text-muted">{unrated} left to answer.</p>}
          </>
        )}

        {step === 3 && (
          <>
            <div>
              <h2 className="text-lg font-semibold">Which round worries you most?</h2>
              <p className="mt-1 text-sm text-muted">It gets a little more time in your plan.</p>
            </div>
            <div className="grid gap-2">
              {WORRIES.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  aria-pressed={worry === w.id}
                  onClick={() => setWorry(w.id)}
                  className={`rounded-2xl border px-4 py-3 text-left transition ${worry === w.id ? "border-brand bg-brand-soft" : "border-line bg-white/60 hover:border-brand/40"}`}
                >
                  <span className="block text-sm font-medium">{w.label}</span>
                  <span className="block text-xs text-muted">{w.sub}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex flex-wrap justify-between gap-3 border-t border-line pt-5">
          <Button type="button" variant="ghost" onClick={() => (step ? setStep(step - 1) : router.push("/plan"))}>
            {step ? "Back" : "Cancel"}
          </Button>
          {step < 3 ? (
            <Button type="button" disabled={!canNext} onClick={() => setStep(step + 1)}>
              Next
            </Button>
          ) : (
            <Button type="button" disabled={!canNext || busy || !available} onClick={() => void submit()}>
              {busy ? "Building your plan…" : previous ? "Rebuild my plan" : "Build my plan"}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
