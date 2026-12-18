"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicQuestion, ReviewItem } from "@/lib/aptitude";
import type { Percentiles } from "@/lib/attempt";
import { useFocusMode } from "@/lib/use-focus-mode";
import { useWakeLock } from "@/lib/use-wake-lock";
import { LEVEL_LABEL, SECTION_LABEL, TRACK_LABEL, type AttemptRow, type ReadinessRow, type Stage, type Track } from "@/lib/db";
import { Badge, Button, ButtonLink, Card, Meter, Notice, PageHeader, RadarChart, ScoreRing, readinessAxes, scoreTone } from "./ui";

interface Result {
  stage: Stage;
  quant?: number;
  logical?: number;
  verbal?: number;
  sjt?: number;
  domain?: number;
  track?: Track;
  overall: number;
  weak_topics: string[];
  diagnostic?: number | null;
  interview_level: 1 | 2 | 3;
  focus_areas: string[];
}

interface Props {
  attempts: AttemptRow[];
  readiness: ReadinessRow | null;
  target: { role: string; company: string; level: string; track: Track; trackNote: string };
  /** The stage of the attempt left in progress, if any. */
  openStage: Stage | null;
  /** The attempt left in progress: its hard deadline and how many answers are already locked. */
  openAttempt: { stage: Stage; deadline: string | null; locked: number } | null;
  pastReview: { attempt: AttemptRow; items: ReviewItem[] } | null;
  percentiles: Percentiles | null;
  /** Status of the student's latest game round, if any. */
  gameRound: "in_progress" | "completed" | null;
}

type Started = { attemptId: string; question: PublicQuestion; resumed: boolean; locked: number; draft: number | null; deadline: string; serverNow: number };
type Finished = { done: true; attemptId: string; endedBy: "submitted" | "timeout"; notReached: number; result: Result; review: ReviewItem[]; percentiles: Percentiles | null };
type Answered = { done: false; question: PublicQuestion } | Finished;

/** The server's deadline in this browser's clock (corrects for a wrong system clock). */
const localDeadline = (deadline: string, serverNow: number) => Date.parse(deadline) - (serverNow - Date.now());

const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

/** Floating countdown: always visible, warns at 2 minutes, urgent in the last 30 seconds. */
function Countdown({ secs, saved }: { secs: number; saved: "saved" | "saving" | "offline" | "" }) {
  const tone = secs <= 30 ? "text-bad" : secs <= 120 ? "text-warn" : "text-ink";
  return (
    <div className="fixed top-[calc(76px+env(safe-area-inset-top))] right-3 z-30 lg:top-6 lg:right-8" role="timer" aria-label={`${clock(secs)} left`}>
      <div className={`glass-strong flex items-center gap-2.5 rounded-full py-2 pr-4 pl-3 ${secs <= 30 ? "ring-2 ring-bad/40 motion-safe:animate-pulse" : ""}`}>
        <svg viewBox="0 0 24 24" className={`h-4 w-4 ${tone}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2.5 2M9 2h6" />
        </svg>
        <span className={`font-display text-lg font-medium tabular-nums ${tone}`}>{clock(secs)}</span>
        <span className="hidden text-[11px] text-muted sm:inline">
          {saved === "saving" ? "Saving…" : saved === "offline" ? "Offline, retrying" : saved === "saved" ? "Saved" : ""}
        </span>
      </div>
      {/* Spoken only at milestones, so screen readers are not flooded every second. */}
      <span className="sr-only" aria-live="assertive">
        {secs === 300 ? "5 minutes left" : secs === 60 ? "1 minute left" : secs === 0 ? "Time is up" : ""}
      </span>
    </div>
  );
}

/** Live countdown for the resume banner (the clock keeps running while away). */
function useRemaining(deadline: string | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!deadline) return;
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [deadline]);
  if (!deadline || now == null) return null;
  return Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
}

const LETTERS = ["A", "B", "C", "D"];
const STAGE_INFO: Record<Stage, { n: number; title: string; questions: number; minutes: string }> = {
  general: { n: 1, title: "General aptitude", questions: 20, minutes: "25" },
  domain: { n: 2, title: "Domain assessment", questions: 8, minutes: "12" },
};
const fmtDate = (s: string) => new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data as T;
}

function resultFromAttempt(a: AttemptRow, r: ReadinessRow | null): Result {
  return {
    stage: a.stage ?? "general",
    quant: a.quant ?? undefined,
    logical: a.logical ?? undefined,
    verbal: a.verbal ?? undefined,
    sjt: a.sjt ?? undefined,
    domain: a.domain ?? undefined,
    track: a.track || undefined,
    overall: a.overall ?? 0,
    weak_topics: a.weak_topics,
    diagnostic: r?.diagnostic ?? null,
    interview_level: r?.interview_level ?? 2,
    focus_areas: r?.focus_areas ?? [],
  };
}

export default function AptitudeRunner({ attempts, readiness, target, openStage, openAttempt, pastReview, percentiles, gameRound }: Props) {
  const router = useRouter();
  const [phase, setPhase] = useState<"intro" | "test" | "result">(pastReview ? "result" : "intro");
  // A timed test: keep the phone screen on.
  useWakeLock(phase === "test");
  useFocusMode(phase === "test");
  const [attemptId, setAttemptId] = useState("");
  const [q, setQ] = useState<PublicQuestion | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const [busy, setBusy] = useState<Stage | "answer" | null>(null);
  const [error, setError] = useState("");
  const [secs, setSecs] = useState(0);
  const [result, setResult] = useState<Result | null>(pastReview ? resultFromAttempt(pastReview.attempt, readiness) : null);
  const [items, setItems] = useState<ReviewItem[]>(pastReview?.items ?? []);
  const [ending, setEnding] = useState<{ endedBy: "submitted" | "timeout"; notReached: number } | null>(null);
  const [pct, setPct] = useState<Percentiles | null>(pastReview ? null : percentiles);
  /** Deadline in this browser's clock (server deadline corrected for clock skew). */
  const [deadline, setDeadline] = useState<number | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [saved, setSaved] = useState<"saved" | "saving" | "offline" | "">("");
  const [resumed, setResumed] = useState(0);
  const live = useRef({ attemptId: "", questionId: "", choice: null as number | null });
  useEffect(() => {
    live.current = { attemptId, questionId: q?.id ?? "", choice };
  }, [attemptId, q, choice]);

  const showQuestion = (next: PublicQuestion, draft: number | null = null) => {
    setQ(next);
    setChoice(draft);
    setSecs(0);
    window.scrollTo({ top: 0 });
  };

  const showResult = useCallback(
    (r: Finished) => {
      setResult(r.result);
      setItems(r.review ?? []);
      setEnding({ endedBy: r.endedBy, notReached: r.notReached });
      setPct(r.percentiles);
      setDeadline(null);
      setPhase("result");
      window.scrollTo({ top: 0 });
      router.refresh();
    },
    [router],
  );

  async function start(stage: Stage, restart: boolean) {
    if (restart && !window.confirm("Start this stage again? Your current attempt ends and its questions will not come back.")) return;
    setBusy(stage);
    setError("");
    try {
      const r = await post<Started | Finished>("/api/aptitude/start", { stage, restart });
      if ("done" in r) {
        showResult(r); // the deadline passed while away: the stage was finished with what was saved
        return;
      }
      setAttemptId(r.attemptId);
      setDeadline(localDeadline(r.deadline, r.serverNow));
      setResumed(r.resumed ? r.locked : 0);
      setSaved("");
      showQuestion(r.question, r.draft);
      setPhase("test");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /** Autosave the pick on screen. keepalive lets it finish while the tab closes. */
  const sync = useCallback(
    async (beacon = false) => {
      const { attemptId: id, questionId, choice: c } = live.current;
      if (!id || !questionId) return;
      const payload = JSON.stringify({ attemptId: id, questionId, choice: c });
      if (beacon) {
        navigator.sendBeacon?.("/api/aptitude/sync", new Blob([payload], { type: "application/json" }));
        return;
      }
      setSaved("saving");
      try {
        const res = await fetch("/api/aptitude/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true });
        const data = (await res.json()) as { ok?: boolean; remaining?: number | null } | Finished;
        if ("done" in data && data.done) showResult(data);
        else setSaved("saved");
      } catch {
        setSaved("offline");
      }
    },
    [showResult],
  );

  const submit = useCallback(
    async (picked: number) => {
      if (!q || busy) return;
      setBusy("answer");
      setError("");
      try {
        const r = await post<Answered>("/api/aptitude/answer", { attemptId, questionId: q.id, choice: picked });
        if (r.done) showResult(r);
        else {
          setResumed(0);
          showQuestion(r.question);
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(null);
      }
    },
    [q, busy, attemptId, showResult],
  );

  // Clocks: time on this question (for pacing) and the stage countdown (the server enforces the real deadline).
  useEffect(() => {
    if (phase !== "test") return;
    const tick = () => {
      setSecs((x) => x + 1);
      if (deadline != null) setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    };
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [phase, deadline]);

  // Hard stop: at zero the pick on screen is submitted (or left unanswered) and the stage ends.
  useEffect(() => {
    if (phase === "test" && left === 0 && !busy) void submit(live.current.choice ?? -1);
  }, [phase, left, busy, submit]);

  // Autosave every 15 seconds, when the pick changes, and when the tab is hidden or closed.
  useEffect(() => {
    if (phase !== "test") return;
    const t = setInterval(() => void sync(), 15_000);
    const onHide = () => document.visibilityState === "hidden" && sync(true);
    const onLeave = () => sync(true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
    };
  }, [phase, sync]);
  useEffect(() => {
    if (phase !== "test" || choice == null) return;
    const t = setTimeout(() => void sync(), 400);
    return () => clearTimeout(t);
  }, [phase, choice, sync]);

  // Keyboard: 1-4 or A-D picks, Enter submits.
  useEffect(() => {
    if (phase !== "test") return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const i = "1234".indexOf(k) >= 0 ? "1234".indexOf(k) : "abcd".indexOf(k);
      if (i >= 0 && k.length === 1) setChoice(i);
      else if (e.key === "Enter" && choice != null) submit(choice);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, choice, submit]);

  const generalDone = attempts.some((a) => a.status === "completed" && (a.stage ?? "general") === "general");
  const domainDone = attempts.some((a) => a.status === "completed" && a.stage === "domain");

  // ───────────────────────────── Test
  if (phase === "test" && q) {
    const info = STAGE_INFO[q.stage];
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-2">
            <Badge tone="muted">Stage {info.n}</Badge>
            <Badge tone="brand">{q.sectionLabel}</Badge>
            <span className="truncate text-xs text-muted">{q.topic}</span>
          </div>
          <span className="text-xs text-muted tabular-nums" aria-label="Time on this question">
            this question {clock(secs)}
          </span>
        </div>
        {left != null && <Countdown secs={left} saved={saved} />}
        {resumed > 0 && (
          <Notice tone="brand">
            Welcome back. Your {resumed} earlier {resumed === 1 ? "answer is" : "answers are"} saved and locked, and the clock kept running while you were away.
          </Notice>
        )}

        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${q.sections.length}, minmax(0, 1fr))` }} aria-label={`Question ${q.number} of ${q.total}`}>
          {q.sections.map((s, si) => {
            const doneInSection = Math.min(Math.max(q.number - 1 - si * q.perSection, 0), q.perSection);
            return (
              <div key={s}>
                <div className="h-1.5 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(doneInSection / q.perSection) * 100}%` }} />
                </div>
                <p className={`mt-1.5 truncate text-xs ${s === q.section ? "text-ink" : "text-muted"}`}>{s === "domain" ? q.sectionLabel : SECTION_LABEL[s]}</p>
              </div>
            );
          })}
        </div>

        <Card className="space-y-6">
          <p className="text-xs font-medium text-muted">
            Question {q.number} of {q.total}
          </p>
          {q.case && (
            <blockquote className="rounded-2xl border-l-2 border-brand bg-card-2/70 px-4 py-3 text-sm leading-relaxed text-ink/90">
              <span className="mb-1 block text-[11px] font-semibold text-brand">{q.section === "sjt" ? "Situation" : "Case"}</span>
              {q.case}
            </blockquote>
          )}
          <h2 className="text-lg leading-relaxed font-medium sm:text-xl">{q.q}</h2>
          <div className={`grid gap-3 ${q.options.some((o) => o.length > 48) ? "" : "sm:grid-cols-2"}`} role="radiogroup">
            {q.options.map((opt, i) => (
              <button
                key={i}
                role="radio"
                aria-checked={choice === i}
                onClick={() => setChoice(i)}
                className={`flex min-h-12 items-center gap-3 rounded-2xl border px-4 py-3 text-left text-[15px] transition sm:text-sm ${
                  choice === i ? "border-brand bg-brand-soft text-ink" : "border-line bg-white/50 hover:border-brand/50"
                }`}
              >
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg font-mono text-xs ${choice === i ? "bg-brand text-brand-ink" : "bg-card-2 text-muted"}`}
                >
                  {LETTERS[i]}
                </span>
                {opt}
              </button>
            ))}
          </div>
          {error && <Notice tone="bad">{error}</Notice>}
          {/* Phones: the answer bar stays at the bottom of the screen, within thumb reach. */}
          <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex items-center justify-between gap-3 rounded-b-[inherit] border-t border-line bg-white/90 px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mx-0 sm:mb-0 sm:rounded-none sm:bg-transparent sm:px-0 sm:pt-5 sm:pb-0 sm:backdrop-blur-none">
            <Button variant="ghost" onClick={() => submit(-1)} disabled={!!busy}>
              Skip
            </Button>
            <Button className="flex-1 sm:flex-none" onClick={() => choice != null && submit(choice)} disabled={!!busy || choice == null}>
              {busy ? "Checking…" : q.number === q.total ? "Finish" : "Next question"}
            </Button>
          </div>
        </Card>
        <p className="text-center text-xs text-muted">
          {q.section === "sjt"
            ? "Pick what you would actually do: the response that solves the problem and keeps trust."
            : "The test adapts to you: questions get harder or easier based on your answers."}{" "}
          <span className="hidden sm:inline">Keys 1–4 pick, Enter submits. </span>Your pick saves automatically; answered questions are locked.
        </p>
      </div>
    );
  }

  // ───────────────────────────── Result (just finished, or a past attempt)
  if (phase === "result" && result) {
    const wrong = items.filter((x) => !x.correct);
    const general = result.stage === "general";
    const showNextStage = general && !domainDone && !pastReview;
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow={pastReview ? `${STAGE_INFO[result.stage].title} · ${fmtDate(pastReview.attempt.started_at)}` : `Stage ${STAGE_INFO[result.stage].n} complete`}
          title={general ? "Your general aptitude" : `Your ${TRACK_LABEL[result.track ?? target.track]} readiness`}
          action={
            <div className="flex flex-wrap gap-2">
              <ButtonLink href="/aptitude" variant="secondary" onClick={() => setPhase("intro")}>
                All stages
              </ButtonLink>
              <ButtonLink href="/review" variant="secondary">
                See your full review
              </ButtonLink>
              {showNextStage ? (
                <Button onClick={() => start("domain", false)} disabled={!!busy}>
                  {busy === "domain" ? "Starting…" : "Continue to stage 2"}
                </Button>
              ) : (
                <ButtonLink href="/interview">Start voice interview</ButtonLink>
              )}
            </div>
          }
        >
          Scores are on a 0–100 scale, where about 50 is a typical campus-test pass level for your target.
        </PageHeader>

        {error && <Notice tone="bad">{error}</Notice>}
        {ending?.endedBy === "timeout" && (
          <Notice tone="warn">
            Time ran out, so the stage was submitted for you.
            {ending.notReached > 0 &&
              ` ${ending.notReached} ${ending.notReached === 1 ? "question was" : "questions were"} not reached and count as unanswered.`}
          </Notice>
        )}
        {showNextStage && (
          <Card className="flex flex-col gap-3 border-brand/40 bg-brand-soft/40 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-brand">Stage 2, routed for you</p>
              <p className="mt-1 font-medium">{TRACK_LABEL[target.track]}</p>
              <p className="text-sm text-muted">{target.trackNote} 8 adaptive questions, about 8 minutes.</p>
            </div>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
          <Card className="flex flex-col items-center justify-center gap-2 lg:w-64">
            <ScoreRing value={result.overall} size={150} label={general ? "aptitude" : "domain"} />
            <Badge tone={scoreTone(result.overall)}>
              {result.overall >= 70 ? "Placement ready" : result.overall >= 45 ? "Getting there" : "Needs practice"}
            </Badge>
          </Card>
          <Card className="space-y-5">
            {general ? (
              <>
                <Meter label="Quantitative" value={result.quant ?? null} />
                <Meter label="Logical reasoning" value={result.logical ?? null} />
                <Meter label="Verbal ability" value={result.verbal ?? null} />
                <Meter label="Situational judgement" value={result.sjt ?? null} />
              </>
            ) : (
              <Meter label={TRACK_LABEL[result.track ?? target.track]} value={result.domain ?? result.overall} />
            )}
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4 text-sm">
              {result.diagnostic != null && (
                <>
                  <span className="text-muted">Diagnostic score</span>
                  <Badge tone={scoreTone(result.diagnostic)}>{result.diagnostic}</Badge>
                  <span className="text-line">·</span>
                </>
              )}
              <span className="text-muted">Voice interview level</span>
              <Badge tone="violet">{LEVEL_LABEL[result.interview_level]}</Badge>
            </div>
            {(() => {
              const p = general ? pct?.general : pct?.domain;
              if (!p || p.overall == null || p.n < 2) return null;
              return (
                <p className="text-sm">
                  You scored higher than <span className="font-semibold">{p.overall}%</span> of the {p.n} TRINETRA students who took this
                  {general ? " stage" : " track"}.
                </p>
              );
            })()}
            {result.weak_topics.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted">Practise:</span>
                {result.weak_topics.map((t) => (
                  <Badge key={t} tone="warn">
                    {t}
                  </Badge>
                ))}
              </div>
            )}
          </Card>
        </div>

        {items.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">
              Answers and explanations{" "}
              <span className="text-sm font-normal text-muted">
                {items.length - wrong.length} of {items.length} correct
              </span>
            </h2>
            {items.map((it, n) => (
              <details key={it.id} className="group rounded-2xl border border-line bg-card/80 open:bg-card" open={!it.correct && n < 40}>
                <summary className="flex cursor-pointer list-none items-start gap-3 p-4">
                  <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${it.correct ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>
                    {it.correct ? "✓" : "✗"}
                  </span>
                  <span className="flex-1 text-sm">
                    <span className="text-xs text-muted">
                      {it.section === "domain" ? TRACK_LABEL[result.track ?? target.track] : SECTION_LABEL[it.section]} · {it.topic}
                    </span>
                    {it.case && <span className="mt-1 block text-muted">{it.case}</span>}
                    <span className="mt-1 block">{it.q}</span>
                  </span>
                </summary>
                <div className="space-y-2 px-4 pb-4 pl-13 text-sm">
                  <p>
                    <span className="text-muted">Best answer: </span>
                    <span className="text-ok">
                      {LETTERS[it.answer]}. {it.options[it.answer]}
                    </span>
                  </p>
                  <p>
                    <span className="text-muted">Your answer: </span>
                    <span className={it.correct ? "text-ok" : "text-bad"}>{it.chosen < 0 ? "Not answered" : `${LETTERS[it.chosen]}. ${it.options[it.chosen]}`}</span>
                  </p>
                  <p className="text-muted">{it.explain}</p>
                </div>
              </details>
            ))}
          </section>
        )}
      </div>
    );
  }

  // ───────────────────────────── Intro: the diagnostic funnel
  const done = attempts.filter((a) => a.status === "completed");
  const stageButton = (stage: Stage) => {
    const isOpen = openStage === stage;
    const taken = stage === "general" ? generalDone : domainDone;
    if (isOpen)
      return (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => start(stage, false)} disabled={!!busy}>
            {busy === stage ? "Loading…" : "Resume"}
          </Button>
          <Button variant="secondary" onClick={() => start(stage, true)} disabled={!!busy}>
            Start over
          </Button>
        </div>
      );
    return (
      <Button variant={taken ? "secondary" : "primary"} onClick={() => start(stage, false)} disabled={!!busy || (stage === "domain" && !generalDone)}>
        {busy === stage ? "Starting…" : taken ? "Retake" : "Start"}
      </Button>
    );
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Diagnostic" title="Find your level in three stages">
        Everyone takes the same general aptitude stage. You are then routed to a domain assessment for your target role. Both scores set the
        difficulty of your voice interviews.
      </PageHeader>

      <div className="text-sm text-muted">
        Routed for{" "}
        <span className="text-ink">
          {target.role || "your profile"} · {target.company === "any" ? "any company" : `${target.company} companies`} · {target.level}
        </span>
        .{" "}
        <a href="/profile" className="text-brand hover:underline">
          Change in profile
        </a>
      </div>

      {error && <Notice tone="bad">{error}</Notice>}

      {openAttempt && <ResumeBanner open={openAttempt} busy={!!busy} onResume={() => start(openAttempt.stage, false)} />}

      <ol className="grid gap-4 lg:grid-cols-3">
        {/* Stage 1 */}
        <li>
          <Card className="flex h-full flex-col gap-4">
            <div className="flex items-center justify-between">
              <Badge tone={generalDone ? "ok" : "brand"}>Stage 1</Badge>
              <span className="font-mono text-xs text-muted">20 Q · 25 min</span>
            </div>
            <div>
              <h2 className="text-lg font-semibold">General aptitude</h2>
              <p className="mt-1 text-sm text-muted">Quantitative, logical, verbal and situational judgement (workplace scenarios, CAR/STAR style).</p>
            </div>
            <div className="mt-auto flex items-end justify-between gap-3">
              {stageButton("general")}
              <span className="text-right">
                <span className="block font-mono text-2xl font-semibold">{readiness?.aptitude ?? "–"}</span>
                {pct?.general?.overall != null && (pct.general.n ?? 0) > 1 && <span className="text-xs text-muted">top {Math.max(1, 100 - pct.general.overall)}%</span>}
              </span>
            </div>
          </Card>
        </li>
        {/* Stage 2 */}
        <li>
          <Card className={`flex h-full flex-col gap-4 ${generalDone ? "" : "opacity-80"}`}>
            <div className="flex items-center justify-between">
              <Badge tone={domainDone ? "ok" : generalDone ? "brand" : "muted"}>Stage 2</Badge>
              <span className="font-mono text-xs text-muted">8 Q · 12 min</span>
            </div>
            <div>
              <h2 className="text-lg font-semibold">{TRACK_LABEL[target.track]}</h2>
              <p className="mt-1 text-sm text-muted">{target.trackNote}</p>
            </div>
            <div className="mt-auto flex items-end justify-between gap-3">
              {generalDone || openStage === "domain" ? stageButton("domain") : <span className="text-xs text-muted">Unlocks after stage 1</span>}
              <span className="text-right">
                <span className="block font-mono text-2xl font-semibold">{readiness?.domain ?? "–"}</span>
                {pct?.domain?.overall != null && (pct.domain.n ?? 0) > 1 && <span className="text-xs text-muted">top {Math.max(1, 100 - pct.domain.overall)}%</span>}
              </span>
            </div>
          </Card>
        </li>
        {/* Stage 3 */}
        <li>
          <Card className="flex h-full flex-col gap-4">
            <div className="flex items-center justify-between">
              <Badge tone="violet">Stage 3</Badge>
              <span className="font-mono text-xs text-muted">~15 min</span>
            </div>
            <div>
              <h2 className="text-lg font-semibold">Voice mock interview</h2>
              <p className="mt-1 text-sm text-muted">Emma interviews you on your own resume and role. Your diagnostic sets how hard she pushes.</p>
            </div>
            <div className="mt-auto flex items-end justify-between gap-3">
              <ButtonLink href="/interview" variant={generalDone ? "primary" : "secondary"}>
                Open interview room
              </ButtonLink>
              <Badge tone="violet">{LEVEL_LABEL[readiness?.interview_level ?? 2]}</Badge>
            </div>
          </Card>
        </li>
      </ol>

      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Game round</h2>
            <span className="font-mono text-xs text-muted">2 games · 10 min</span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Capgemini, Cognizant, P&amp;G and others now screen freshers with short puzzle games. Two games, Digit Lock and Rule Shift, worth 20% of
            your diagnostic score.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <span className="text-right">
            <span className="block font-mono text-2xl font-semibold">{readiness?.games ?? "–"}</span>
          </span>
          <ButtonLink href="/aptitude/games" variant={gameRound === "in_progress" || (generalDone && readiness?.games == null) ? "primary" : "secondary"}>
            {gameRound === "in_progress" ? "Resume game round" : readiness?.games != null ? "See result or retake" : "Start game round"}
          </ButtonLink>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card className="flex flex-col items-center gap-2">
          <h2 className="self-start text-sm font-semibold">Readiness profile</h2>
          <RadarChart axes={readinessAxes(readiness)} size={320} />
          <p className="text-xs text-muted">The red dashed ring is 50, a typical campus pass level.</p>
        </Card>
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold">How it works</h2>
          <ul className="space-y-2 text-sm text-muted">
            <li>• Each stage adapts as you go, so a short test still finds your level.</li>
            <li>• The clock is strict: 25 minutes for stage 1, 12 for stage 2, and it keeps running if you close the tab. Your answers save as you go, so you can resume.</li>
            <li>• You never get a question you have already seen, so retakes are a fresh test.</li>
            <li>• No negative marking. Skip if you are unsure; questions left when time runs out count as unanswered.</li>
            <li>• Keep a pen and paper handy for the numbers.</li>
            <li>• Once you finish, you see the correct answer and an explanation for every question.</li>
            <li>
              • Diagnostic score = 45% general + 35% domain + 20% game round (55% general + 45% domain until you play the game round). Below 45 starts interviews at Foundation, above 70 at Stretch. After a few interviews, your
              interview scores count more.
            </li>
          </ul>
          <div className="flex items-center justify-between border-t border-line pt-4 text-sm">
            <span className="text-muted">Diagnostic score</span>
            <Badge tone={scoreTone(readiness?.diagnostic)}>{readiness?.diagnostic ?? "–"}</Badge>
          </div>
        </Card>
      </div>

      {done.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Past attempts</h2>
          <Card className="divide-y divide-line p-0 sm:p-0">
            {done.map((a) => (
              <a key={a.id} href={`/aptitude?review=${a.id}`} className="flex items-center justify-between gap-4 px-5 py-4 text-sm hover:bg-white/60">
                <span className="min-w-0">
                  <span className="mr-2 text-xs text-muted">{(a.stage ?? "general") === "general" ? "Stage 1" : "Stage 2"}</span>
                  {fmtDate(a.started_at)}
                  <span className="ml-2 text-xs text-muted">
                    {(a.stage ?? "general") === "general"
                      ? `Q ${a.quant ?? "–"} · L ${a.logical ?? "–"} · V ${a.verbal ?? "–"}${a.sjt != null ? ` · SJ ${a.sjt}` : ""}`
                      : a.track
                        ? TRACK_LABEL[a.track]
                        : ""}
                  </span>
                </span>
                <Badge tone={scoreTone(a.overall)}>{a.overall}</Badge>
              </a>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}

function ResumeBanner({ open, busy, onResume }: { open: { stage: Stage; deadline: string | null; locked: number }; busy: boolean; onResume: () => void }) {
  const left = useRemaining(open.deadline);
  const info = STAGE_INFO[open.stage];
  const over = left === 0;
  return (
    <Card className="glass-strong flex flex-col gap-4 border-kumkum/25 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <p className="font-medium">{over ? `Time ran out on stage ${info.n}` : `Resume your stage ${info.n} diagnostic`}</p>
        <p className="text-sm text-muted">
          {over
            ? "Your saved answers will be scored now."
            : `${open.locked} ${open.locked === 1 ? "answer is" : "answers are"} saved and locked. The clock kept running while you were away.`}
        </p>
      </div>
      <div className="flex items-center gap-4">
        {left != null && !over && (
          <span className="font-display text-2xl font-medium text-kumkum tabular-nums" aria-label={`${clock(left)} left`}>
            {clock(left)}
          </span>
        )}
        <Button onClick={onResume} disabled={busy}>
          {busy ? "Loading…" : over ? "See my result" : "Resume diagnostic"}
        </Button>
      </div>
    </Card>
  );
}
