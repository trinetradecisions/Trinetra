"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { TRACK_LABEL, type ReviewData, type ReviewRow } from "@/lib/db";
import { Badge, Button, ButtonLink, Card, Notice, PageHeader } from "./ui";

const READINESS_TONE = { Ready: "ok", "Almost ready": "warn", "Needs work": "bad" } as const;
const PRIORITY_TONE = { high: "bad", medium: "warn", low: "muted" } as const;

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Dots({ value }: { value: number }) {
  return (
    <span className="inline-flex gap-1" role="img" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={`h-2 w-2 rounded-full ${i <= value ? (value >= 4 ? "bg-ok" : value === 3 ? "bg-warn" : "bg-bad") : "bg-ink/10"}`} />
      ))}
    </span>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-ok" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="10" cy="10" r="8.5" className="fill-ok-soft" stroke="none" />
      <path d="M6.5 10.2l2.3 2.3 4.7-4.9" />
    </svg>
  );
}

/** A tap-to-open line: the detail stays out of the way until the student wants it. */
function More({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="group mt-2">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-xs font-semibold text-brand [&::-webkit-details-marker]:hidden">
        {label}
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 transition group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M5 8l5 5 5-5" />
        </svg>
      </summary>
      <div className="mt-1.5 text-sm leading-relaxed text-muted">{children}</div>
    </details>
  );
}

/** How many "what to work on" items show before "Show more". */
const TOP_FIXES = 3;

function Body({ d }: { d: ReviewData }) {
  const [allFixes, setAllFixes] = useState(false);
  const fixes = allFixes ? d.improve : d.improve.slice(0, TOP_FIXES);
  return (
    <>
      <Card className="glass-strong space-y-3 rounded-[30px] p-6 sm:p-8">
        <Badge tone={READINESS_TONE[d.verdict.readiness]}>{d.verdict.readiness}</Badge>
        <h2 className="max-w-3xl font-display text-lg leading-snug font-medium sm:text-2xl">{d.verdict.headline}</h2>
        {d.verdict.summary && <More label="Read the full verdict">{d.verdict.summary}</More>}
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.45fr]">
        <Card className="space-y-4">
          <h2 className="text-[15px] font-semibold">What you&apos;re good at</h2>
          {d.strengths.length ? (
            <ul className="space-y-3">
              {d.strengths.map((x) => (
                <li key={x.title} className="flex gap-3">
                  <Check />
                  <div className="min-w-0">
                    <p className="font-medium">{x.title}</p>
                    {x.evidence && <More label="Why">{x.evidence}</More>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Take the diagnostic and a mock interview so your strengths can show.</p>
          )}
        </Card>

        <Card className="space-y-4">
          <h2 className="text-[15px] font-semibold">What to work on</h2>
          <ol className="space-y-3">
            {fixes.map((x) => (
              <li key={x.title} className="rounded-2xl border border-white/80 bg-white/55 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{x.title}</p>
                  <Badge tone={PRIORITY_TONE[x.priority]}>{x.priority}</Badge>
                  {x.time && <span className="ml-auto text-xs text-muted">{x.time}</span>}
                </div>
                {(x.why || x.remedies.length > 0) && (
                  <More label={x.remedies.length ? `How to fix (${x.remedies.length} steps)` : "Why"}>
                    {x.why && <p>{x.why}</p>}
                    {x.remedies.length > 0 && (
                      <ul className="mt-2 space-y-1.5 text-ink">
                        {x.remedies.map((t) => (
                          <li key={t} className="flex gap-2.5">
                            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                            {t}
                          </li>
                        ))}
                      </ul>
                    )}
                  </More>
                )}
              </li>
            ))}
          </ol>
          {d.improve.length > TOP_FIXES && (
            <button type="button" onClick={() => setAllFixes((v) => !v)} className="min-h-8 text-xs font-semibold text-brand">
              {allFixes ? "Show fewer" : `Show ${d.improve.length - TOP_FIXES} more`}
            </button>
          )}
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[15px] font-semibold">Roles that suit you</h2>
          <span className="text-xs text-muted">fit out of 100</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {d.roles.map((x) => (
            <div key={x.role} className={`rounded-2xl border p-4 ${x.is_target ? "border-brand/25 bg-white" : "border-white/80 bg-white/55"}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium leading-snug">{x.role}</p>
                <span className="font-display text-lg font-medium">{x.fit}</span>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                {TRACK_LABEL[x.track]}
                {x.is_target && <span className="font-semibold text-brand"> · your target</span>}
              </p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
                <div className="h-full rounded-full bg-brand" style={{ width: `${x.fit}%` }} />
              </div>
              {(x.why || x.gap) && (
                <More label="Why this fit">
                  {x.why && <p className="text-ink/80">{x.why}</p>}
                  {x.gap && (
                    <p className="mt-1.5">
                      <span className="font-medium text-ink/80">Gap: </span>
                      {x.gap}
                    </p>
                  )}
                </More>
              )}
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card className="space-y-2">
          <h2 className="text-[15px] font-semibold">Profile ratings</h2>
          <p className="text-xs text-muted">Tap an area to read the comment.</p>
          <div className="divide-y divide-ink/[0.07]">
            {d.profile_review.map((x) => (
              <details key={x.area} className="group py-2.5">
                <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="font-medium">{x.area}</span>
                  <span className="flex items-center gap-3">
                    <Dots value={x.rating} />
                    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-muted transition group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                      <path d="M5 8l5 5 5-5" />
                    </svg>
                  </span>
                </summary>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{x.comment}</p>
              </details>
            ))}
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[15px] font-semibold">Your 4 weeks</h2>
            <Link href="/plan" className="text-xs font-semibold text-brand">
              Day-by-day plan
            </Link>
          </div>
          <ol className="space-y-3">
            {d.plan.map((w, i) => (
              <li key={w.week} className="flex gap-3">
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white ${i === 0 ? "bg-kumkum" : "bg-brand"}`}
                  aria-hidden
                >
                  {i + 1}
                </span>
                <div className="min-w-0 pt-1">
                  <p className="font-medium">
                    <span className="sr-only">{w.week}: </span>
                    {w.focus}
                  </p>
                  {w.tasks.length > 0 && (
                    <More label={`${w.tasks.length} ${w.tasks.length === 1 ? "task" : "tasks"}`}>
                      <ul className="space-y-0.5">
                        {w.tasks.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    </More>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </>
  );
}

function Loading() {
  return (
    <div className="space-y-6" aria-live="polite">
      <Card className="glass-strong space-y-3 rounded-[30px] p-6 sm:p-8">
        <p className="font-medium">Reading your profile, scores and interviews…</p>
        <p className="text-sm text-muted">This takes about 10 seconds.</p>
        <div className="h-2 w-full overflow-hidden rounded-full bg-ink/[0.06]">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-brand/60" />
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="h-48 animate-pulse" />
        <Card className="h-48 animate-pulse" />
      </div>
    </div>
  );
}

export default function ReviewView({
  initial,
  stale,
  hasTests,
  hasProfile,
}: {
  initial: ReviewRow | null;
  stale: boolean;
  hasTests: boolean;
  hasProfile: boolean;
}) {
  const [review, setReview] = useState<ReviewRow | null>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [isStale, setIsStale] = useState(stale);
  const started = useRef(false);

  const generate = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/review", { method: "POST" });
      const j = (await r.json()) as { review?: ReviewRow; error?: string };
      if (!r.ok || !j.review) throw new Error(j.error ?? "Could not build your review. Try again in a minute.");
      setReview(j.review);
      setIsStale(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);

  // First visit with a profile: build the review straight away.
  useEffect(() => {
    if (!initial && hasProfile && !started.current) {
      started.current = true;
      void generate();
    }
  }, [initial, hasProfile, generate]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Review"
        title="Your review"
        action={
          review && (
            <Button variant="secondary" onClick={() => void generate()} disabled={busy}>
              {busy ? "Refreshing…" : "Refresh review"}
            </Button>
          )
        }
      >
        What you are good at, what to fix first, and the roles that suit you.
        {review && <span className="block text-sm">Written {fmt(review.created_at)}.</span>}
      </PageHeader>

      {!hasProfile && (
        <Card className="space-y-3 text-center">
          <p className="font-medium">Fill in your profile first</p>
          <p className="text-sm text-muted">The review is built from your degree, projects, skills and target role.</p>
          <ButtonLink href="/profile">Complete my profile</ButtonLink>
        </Card>
      )}
      {hasProfile && !hasTests && (
        <Notice tone="brand">
          This review only covers your profile so far.{" "}
          <Link href="/aptitude" className="font-semibold underline">
            Take the diagnostic
          </Link>{" "}
          for scores, strengths and a sharper plan.
        </Notice>
      )}
      {isStale && review && !busy && (
        <Notice tone="warn">
          Your profile or scores have changed since this review.{" "}
          <button className="font-semibold underline" onClick={() => void generate()}>
            Refresh it
          </button>
        </Notice>
      )}
      {error && <Notice tone="bad">{error}</Notice>}

      {busy && !review ? <Loading /> : review ? <Body d={review.data} /> : null}

      {review && (
        <p className="text-xs leading-relaxed text-muted">
          {review.provider === "rules" ? "Written from your scores without the AI (it was busy): refresh later for a fuller review. " : ""}
          Guidance, not a hiring decision.
        </p>
      )}
    </div>
  );
}
