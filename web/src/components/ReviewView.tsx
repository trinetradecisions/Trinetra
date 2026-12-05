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

function Body({ d }: { d: ReviewData }) {
  return (
    <>
      <Card className="glass-strong space-y-3 rounded-[30px] p-6 sm:p-8">
        <Badge tone={READINESS_TONE[d.verdict.readiness]}>{d.verdict.readiness}</Badge>
        <h2 className="font-display text-xl leading-snug font-medium sm:text-2xl">{d.verdict.headline}</h2>
        <p className="max-w-3xl leading-relaxed text-ink/80">{d.verdict.summary}</p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.45fr]">
        <Card className="space-y-4">
          <h2 className="text-[15px] font-semibold">What you&apos;re good at</h2>
          {d.strengths.length ? (
            <ul className="space-y-4">
              {d.strengths.map((x) => (
                <li key={x.title} className="flex gap-3">
                  <Check />
                  <div>
                    <p className="font-medium">{x.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted">{x.evidence}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nothing stands out yet. Take the diagnostic and a mock interview so your strengths can show.</p>
          )}
        </Card>

        <Card className="space-y-4">
          <h2 className="text-[15px] font-semibold">What to work on</h2>
          <ol className="space-y-4">
            {d.improve.map((x) => (
              <li key={x.title} className="rounded-2xl border border-white/80 bg-white/55 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{x.title}</p>
                  <Badge tone={PRIORITY_TONE[x.priority]}>{x.priority} priority</Badge>
                  {x.time && <span className="ml-auto text-xs text-muted">{x.time}</span>}
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{x.why}</p>
                {x.remedies.length > 0 && (
                  <ul className="mt-3 space-y-1.5 text-sm leading-relaxed">
                    {x.remedies.map((t) => (
                      <li key={t} className="flex gap-2.5">
                        <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                        {t}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card className="space-y-4">
        <h2 className="text-[15px] font-semibold">Roles that suit you</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {d.roles.map((x) => (
            <div key={x.role} className={`rounded-2xl border p-4 ${x.is_target ? "border-brand/25 bg-white" : "border-white/80 bg-white/55"}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium leading-snug">{x.role}</p>
                <span className="font-display text-lg font-medium">{x.fit}</span>
              </div>
              <p className="mt-0.5 text-xs text-muted">{TRACK_LABEL[x.track]}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
                <div className="h-full rounded-full bg-brand" style={{ width: `${x.fit}%` }} />
              </div>
              {x.is_target && (
                <Badge tone="brand" className="mt-3">
                  Your target
                </Badge>
              )}
              <p className="mt-3 text-sm leading-relaxed">{x.why}</p>
              {x.gap && (
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  <span className="font-medium text-ink/80">Gap: </span>
                  {x.gap}
                </p>
              )}
            </div>
          ))}
        </div>
        <p className="text-xs text-muted">Fit is out of 100, from your scores and profile.</p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card className="space-y-2">
          <h2 className="text-[15px] font-semibold">Honest profile review</h2>
          <dl className="divide-y divide-ink/[0.07]">
            {d.profile_review.map((x) => (
              <div key={x.area} className="grid gap-1 py-3.5 sm:grid-cols-[170px_1fr] sm:gap-4">
                <dt className="flex items-center justify-between gap-3 font-medium sm:block">
                  {x.area}
                  <span className="sm:mt-1.5 sm:block">
                    <Dots value={x.rating} />
                  </span>
                </dt>
                <dd className="text-sm leading-relaxed text-muted">{x.comment}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-[15px] font-semibold">Your 4-week plan</h2>
          <ol className="space-y-4">
            {d.plan.map((w, i) => (
              <li key={w.week} className="flex gap-3">
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white ${i === 0 ? "bg-kumkum" : "bg-brand"}`}
                  aria-hidden
                >
                  {i + 1}
                </span>
                <div>
                  <p className="font-medium">
                    <span className="sr-only">{w.week}: </span>
                    {w.focus}
                  </p>
                  <ul className="mt-1 space-y-0.5 text-sm text-muted">
                    {w.tasks.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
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
        An honest read of your profile and results: what you are good at, what to fix, and the roles that suit you.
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
          Based on: {review.data.based_on.join(", ") || "your profile"}.{" "}
          {review.provider === "rules" ? "Written from your scores without the AI (it was busy); refresh later for a fuller review. " : ""}
          This is guidance, not a hiring decision.
        </p>
      )}
    </div>
  );
}
