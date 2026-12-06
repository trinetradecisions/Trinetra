"use client";

import Link from "next/link";
import { useState } from "react";
import { LANG_LABEL } from "@/lib/code";
import { LEVEL_LABEL } from "@/lib/db";
import type { SavedInterview } from "@/lib/types";
import { Badge, ButtonLink, ScoreRing } from "./ui";
import { INTERVIEWER } from "@/lib/greeting";

function tone(score10: number) {
  if (score10 >= 7.5) return "text-brand";
  if (score10 >= 5.5) return "text-warn";
  return "text-bad";
}

function Bar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className={`font-mono font-semibold ${tone(value)}`}>{value.toFixed(1)}/10</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-brand" style={{ width: `${value * 10}%` }} />
      </div>
    </div>
  );
}

/** One interview report. Shown at /reports/[id] (and inline if saving failed). */
export default function ReportView({ data, level }: { data: SavedInterview; level?: number }) {
  const { report, turns, metrics, profile } = data;
  const [open, setOpen] = useState<number | null>(0);
  const title = `Mock interview${profile.name ? ` · ${profile.name}` : ""}`;
  const del = turns.map((t) => t.delivery).filter((d): d is NonNullable<typeof d> => !!d);
  const heardFillers = del.reduce((a, d) => a + d.fillers, 0);
  const restarts = del.reduce((a, d) => a + d.restarts, 0);
  const pauses = del.reduce((a, d) => a + d.long_pauses, 0);
  const gaps = turns.map((t) => t.gapMs).filter((g): g is number => typeof g === "number");
  const avgGap = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;
  const voiced = metrics.filter((m) => m.wpm);
  const avgWpm = voiced.length ? Math.round(voiced.reduce((a, m) => a + (m.wpm ?? 0), 0) / voiced.length) : null;
  const fillerTotal = metrics.reduce((a, m) => a + m.fillerCount, 0);
  const fillerTop = Object.entries(
    metrics.reduce<Record<string, number>>((acc, m) => {
      for (const [k, v] of Object.entries(m.fillers)) acc[k] = (acc[k] ?? 0) + v;
      return acc;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const verdictStyle =
    report.verdict === "Ready" ? "bg-ok-soft text-ok" : report.verdict === "Almost ready" ? "bg-warn-soft text-warn" : "bg-bad-soft text-bad";

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="no-print flex items-center justify-between text-sm">
        <Link className="text-muted underline-offset-2 hover:text-ink hover:underline" href="/reports">
          ← All reports
        </Link>
        <button className="text-muted underline-offset-2 hover:underline" onClick={() => window.print()}>
          Save as PDF
        </button>
      </div>

      <header className="mt-4 rounded-2xl border border-line bg-card/80 p-6">
        <p className="text-sm text-muted">
          {title} · {new Date(data.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
          {level === 1 || level === 2 || level === 3 ? (
            <Badge tone="violet" className="ml-2">
              {LEVEL_LABEL[level]}
            </Badge>
          ) : null}
        </p>
        <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row sm:items-start">
          <ScoreRing value={report.overall} size={130} />
          <div className="flex-1 space-y-3">
            <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${verdictStyle}`}>{report.verdict}</span>
            <p className="leading-relaxed">{report.summary}</p>
          </div>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <Bar label="Content" value={report.content} />
          <Bar label="Structure" value={report.structure} />
          <Bar label="Communication" value={report.communication} />
        </div>
        <div className="mt-6 grid gap-3 text-sm sm:grid-cols-4">
          <div className="rounded-2xl bg-card-2 p-3">
            <p className="text-muted">Speaking pace</p>
            <p className="mt-1 font-semibold">
              {avgWpm ? `${avgWpm} wpm ${avgWpm < 100 ? "(slow)" : avgWpm > 170 ? "(too fast)" : "(good)"}` : "Not measured"}
            </p>
          </div>
          <div className="rounded-2xl bg-card-2 p-3">
            <p className="text-muted">Fillers</p>
            <p className="mt-1 font-semibold">
              {del.length ? heardFillers : fillerTotal}
              {!del.length && fillerTop.length ? ` · ${fillerTop.map(([k]) => `"${k}"`).join(", ")}` : ""}
            </p>
          </div>
          <div className="rounded-2xl bg-card-2 p-3">
            <p className="text-muted">Restarts</p>
            <p className="mt-1 font-semibold">{del.length ? restarts : "n/a"}</p>
          </div>
          <div className="rounded-2xl bg-card-2 p-3">
            <p className="text-muted">Long pauses</p>
            <p className="mt-1 font-semibold">{del.length ? pauses : "n/a"}</p>
          </div>
        </div>
        {report.delivery_summary && <p className="mt-4 text-sm leading-relaxed">{report.delivery_summary}</p>}
        {report.weak_areas?.length > 0 && (
          <p className="mt-3 text-sm">
            <span className="text-muted">Next time {INTERVIEWER} will revisit: </span>
            {report.weak_areas.join(", ")}
          </p>
        )}
      </header>

      {report.top_fixes.length > 0 && (
        <section className="mt-6 rounded-2xl border border-line bg-card/80 p-6">
          <h2 className="text-lg font-semibold">Fix these before your next interview</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            {report.top_fixes.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ol>
        </section>
      )}

      <section className="mt-6 space-y-3">
        <h2 className="text-lg font-semibold">Question by question</h2>
        {turns.map((t, i) => {
          const s = report.turns[i];
          const avg = s ? (s.content + s.structure + s.communication) / 3 : 0;
          const isOpen = open === i;
          return (
            <article key={i} className="rounded-2xl border border-line bg-card/80">
              <button className="flex w-full items-start gap-4 p-5 text-left" onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen}>
                <span className={`mt-0.5 font-mono text-lg font-bold ${tone(avg)}`}>{avg.toFixed(1)}</span>
                <span className="flex-1">
                  <span className="block text-xs text-muted">
                    {t.isFollowUp ? "Follow-up" : t.topic}
                    {!t.isFollowUp && t.source ? ` · from ${t.source}` : ""}
                  </span>
                  <span className="block font-medium">{t.question}</span>
                </span>
                <span className="text-muted" aria-hidden>{isOpen ? "−" : "+"}</span>
              </button>
              {isOpen && s && (
                <div className="space-y-4 border-t border-line px-5 pt-4 pb-5 text-[15px] leading-relaxed">
                  <div>
                    <p className="text-xs font-semibold text-muted">What you said</p>
                    <p className="mt-1 rounded-lg bg-card-2 p-3 italic">{t.answer || "(skipped)"}</p>
                    <p className="mt-1 text-xs text-muted">
                      {metrics[i]?.words ?? 0} words{metrics[i]?.wpm ? ` · ${metrics[i].wpm} wpm` : ""}
                      {metrics[i]?.fillerCount ? ` · ${metrics[i].fillerCount} filler words` : ""} · content {s.content}, structure {s.structure}, communication {s.communication}
                    </p>
                  </div>
                  {t.code && (
                    <div className="text-sm">
                      <p className="text-xs font-semibold text-muted">Your code ({LANG_LABEL[t.code.language] ?? t.code.language})</p>
                      <pre className="mt-1 max-h-72 overflow-auto rounded-lg bg-card-2 p-3 font-mono text-[12px] leading-relaxed">{t.code.source}</pre>
                      {t.code.run ? (
                        <p className="mt-1 text-muted">
                          {t.code.run.ok ? "Ran without errors" : "Ran with an error"}
                          {t.code.run.output ? `, output: ${t.code.run.output.slice(0, 200)}` : ""}
                          {!t.code.run.ok && t.code.run.error ? ` (${t.code.run.error.split("\n").filter(Boolean).pop()?.slice(0, 160)})` : ""}
                        </p>
                      ) : (
                        <p className="mt-1 text-muted">Not run before submitting.</p>
                      )}
                    </div>
                  )}
                  {t.delivery && (
                    <div className="text-sm">
                      <p className="text-xs font-semibold text-muted">Exactly how it sounded</p>
                      <p className="mt-1 rounded-lg bg-card-2 p-3 font-mono text-[13px]">{t.delivery.verbatim}</p>
                      <p className="mt-1 text-muted">
                        {t.delivery.fillers} fillers · {t.delivery.restarts} restarts · {t.delivery.long_pauses} long pauses
                        {t.delivery.unclear_words.length ? ` · unclear: ${t.delivery.unclear_words.join(", ")}` : ""}
                      </p>
                      {t.delivery.note && <p className="mt-1">{t.delivery.note}</p>}
                    </div>
                  )}
                  {s.good && (
                    <p>
                      <span className="font-semibold text-ok">What worked: </span>
                      {s.good}
                    </p>
                  )}
                  {s.missing && (
                    <p>
                      <span className="font-semibold text-warn">What to fix: </span>
                      {s.missing}
                    </p>
                  )}
                  {s.model_answer && (
                    <div className="rounded-2xl border border-brand/30 bg-brand-soft p-4">
                      <p className="text-xs font-semibold text-brand">A strong answer could sound like</p>
                      <p className="mt-1">{s.model_answer}</p>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>

      <div className="no-print mt-8 flex flex-wrap gap-3">
        <ButtonLink href="/interview">Practise again</ButtonLink>
        <ButtonLink href="/dashboard" variant="secondary">
          Dashboard
        </ButtonLink>
      </div>
      <p className="mt-6 text-xs text-muted">
        Scored by {report.provider === "gemini" ? "AI (Gemini)" : "offline estimate"}.
        {avgGap !== null ? ` Average interviewer response time: ${(avgGap / 1000).toFixed(1)} s.` : ""} Practice tool: scores are guidance, not a
        hiring decision.
      </p>
    </div>
  );
}
