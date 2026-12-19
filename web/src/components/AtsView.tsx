"use client";

import { useRef, useState, type FormEvent } from "react";
import type { AtsResult } from "@/lib/ats";
import type { AtsIssue, KeywordResult } from "@/lib/ats-rules";
import { FreeLimitNote, type Allow } from "./FreeLimit";
import { Badge, Button, ButtonLink, Card, Field, Input, Meter, Notice, PageHeader, ScoreRing, Textarea } from "./ui";

const MAX_ROLES = 3;
const MAX_JD = 8000;
const BAND_TONE = { Strong: "ok", Fair: "warn", Weak: "bad" } as const;
const LEVEL = {
  critical: { tone: "bad", label: "Fix first" },
  warn: { tone: "warn", label: "Should fix" },
  tip: { tone: "muted", label: "Tip" },
} as const;

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Chips({ items, tone }: { items: string[]; tone: "ok" | "bad" | "muted" | "warn" }) {
  if (!items.length) return <p className="text-sm text-muted">None</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((k) => (
        <li key={k}>
          <Badge tone={tone}>{k}</Badge>
        </li>
      ))}
    </ul>
  );
}

function KeywordCard({ k }: { k: KeywordResult }) {
  return (
    <div className="rounded-2xl border border-white/80 bg-white/55 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium leading-snug">{k.label}</p>
          <p className="text-xs text-muted">
            {k.matched.length} of {k.must.length} must-haves, {k.niceMatched.length} of {k.nice.length} extras
          </p>
        </div>
        <span className="font-display text-xl font-medium">{k.score}</span>
      </div>
      <div className="mt-4 space-y-3">
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted">Missing must-haves</p>
          <Chips items={k.missing} tone="bad" />
        </div>
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted">Found</p>
          <Chips items={[...k.matched, ...k.niceMatched]} tone="ok" />
        </div>
        {k.niceMissing.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted">Extras that would help</p>
            <Chips items={k.niceMissing} tone="muted" />
          </div>
        )}
      </div>
    </div>
  );
}

function IssueList({ issues }: { issues: AtsIssue[] }) {
  if (!issues.length) return <p className="text-sm text-muted">Nothing to fix. Your resume reads cleanly.</p>;
  return (
    <ul className="space-y-3">
      {issues.map((x) => (
        <li key={x.id} className="rounded-2xl border border-white/80 bg-white/55 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={LEVEL[x.level].tone}>{LEVEL[x.level].label}</Badge>
            <p className="font-medium">{x.title}</p>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">{x.fix}</p>
        </li>
      ))}
    </ul>
  );
}

/**
 * The resume teller: the few changes that matter most, in the order to make them.
 * Built from the check itself (no extra AI call), so it never suggests anything the check did not find.
 */
function fixOrder(r: AtsResult): { title: string; detail: string }[] {
  const steps: { title: string; detail: string }[] = [];
  const unreadable = r.issues.find((i) => i.id === "unreadable");
  if (unreadable) return [{ title: unreadable.title, detail: unreadable.fix }];
  for (const i of r.issues.filter((x) => x.level === "critical" && x.id !== "keywords").slice(0, 2)) steps.push({ title: i.title, detail: i.fix });
  const k = r.keywords[0];
  if (k && k.missing.length)
    steps.push({
      title: `Show the skills "${k.label}" asks for`,
      detail: `Of ${k.missing.slice(0, 5).join(", ")}: add the ones you really have to Skills and to a project bullet that shows you using them. Learn the rest before you claim them.`,
    });
  if (r.rewrites.length)
    steps.push({ title: `Rewrite ${r.rewrites.length === 1 ? "your weakest bullet point" : `your ${r.rewrites.length} weakest bullet points`}`, detail: "Use the suggestions below. Fill in [brackets] with real numbers only, or leave that part out." });
  if (r.summaryLine && !r.read.sections.some((s) => /summary|objective|profile/i.test(s)))
    steps.push({ title: "Add a two-line summary at the top", detail: "A draft from your own resume is below." });
  for (const i of r.issues.filter((x) => x.level === "warn" && x.id !== "keywords")) {
    if (steps.length >= 5) break;
    steps.push({ title: i.title, detail: i.fix });
  }
  if (r.defend.length && steps.length < 6)
    steps.push({ title: "Be ready to back up your claims", detail: `Practise explaining: ${r.defend.map((d) => d.claim).slice(0, 2).join("; ")}.` });
  return steps.slice(0, 6);
}

function FixOrder({ r }: { r: AtsResult }) {
  const steps = fixOrder(r);
  if (!steps.length) return null;
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-[15px] font-semibold">Your resume, fixed in order</h2>
        <p className="mt-1 text-sm text-muted">Do these one by one, then check again. Never add anything you have not done: interviewers ask about every line.</p>
      </div>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand font-mono text-xs text-white">{i + 1}</span>
            <span>
              <span className="block font-medium">{s.title}</span>
              <span className="mt-0.5 block text-sm leading-relaxed text-muted">{s.detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Result({ r }: { r: AtsResult }) {
  const unreadable = r.issues.some((i) => i.id === "unreadable");
  return (
    <div className="space-y-6">
      <Card className="glass-strong grid gap-6 rounded-[30px] p-6 sm:grid-cols-[auto_1fr] sm:items-center sm:p-8">
        <div className="justify-self-center">
          <ScoreRing value={r.score} size={136} label="ATS score" />
        </div>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={BAND_TONE[r.band]}>{r.band}</Badge>
            <span className="text-xs text-muted">
              {r.source.kind === "upload" ? "Checked the uploaded file (not saved)" : "Checked your saved resume"}: {r.source.name}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Meter label="Readable by an ATS" value={r.parts.parse} />
            <Meter label="Sections and contact" value={r.parts.sections} />
            <Meter label="Content quality" value={r.parts.content} />
            <Meter label={`Keywords: ${r.keywords[0]?.label ?? "role"}`} value={unreadable ? 0 : r.parts.keywords} />
          </div>
        </div>
      </Card>

      <FixOrder r={r} />

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <Card className="space-y-4">
          <h2 className="text-[15px] font-semibold">Everything the check found</h2>
          <IssueList issues={r.issues} />
        </Card>

        <div className="space-y-6">
          {r.keywords.length > 0 && (
            <Card className="space-y-4">
              <h2 className="text-[15px] font-semibold">Keyword match</h2>
              {r.keywords.map((k) => (
                <KeywordCard key={k.label} k={k} />
              ))}
              <p className="text-xs leading-relaxed text-muted">Only add keywords you can back up in an interview.</p>
            </Card>
          )}
        </div>
      </div>

      {(r.rewrites.length > 0 || r.summaryLine) && (
        <Card className="space-y-4">
          <h2 className="text-[15px] font-semibold">Stronger bullet points</h2>
          <p className="text-sm text-muted">Fill in any [brackets] with your real numbers, or leave that part out. Keep only what is true: you will be asked about it.</p>
          <ul className="space-y-3">
            {r.rewrites.map((w) => (
              <li key={w.original} className="grid gap-3 rounded-2xl border border-white/80 bg-white/55 p-4 md:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-muted">Now</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink/70">{w.original}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-ok">Better</p>
                  <p className="mt-1 text-sm leading-relaxed font-medium">{w.improved}</p>
                  <p className="mt-1.5 text-xs text-muted">{w.why}</p>
                </div>
              </li>
            ))}
          </ul>
          {r.summaryLine && (
            <div className="rounded-2xl border border-brand/20 bg-white p-4">
              <p className="text-xs font-medium text-brand">A summary for the top of your resume</p>
              <p className="mt-1 text-sm leading-relaxed">{r.summaryLine}</p>
            </div>
          )}
        </Card>
      )}

      {(r.defend.length > 0 || r.probes.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          {r.defend.length > 0 && (
            <Card className="space-y-4">
              <div>
                <h2 className="text-[15px] font-semibold">Claims to back up</h2>
                <p className="mt-1 text-sm text-muted">Your resume says these, but your TRINETRA results show a gap. Strengthen them before an interviewer asks.</p>
              </div>
              <ul className="space-y-3">
                {r.defend.map((d) => (
                  <li key={d.claim} className="border-l-2 border-warn pl-3">
                    <p className="font-medium">{d.claim}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted">{d.why}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {r.probes.length > 0 && (
            <Card className="space-y-4">
              <div>
                <h2 className="text-[15px] font-semibold">What an interviewer will ask</h2>
                <p className="mt-1 text-sm text-muted">Questions this resume invites. Practise them with Emma.</p>
              </div>
              <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
                {r.probes.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ol>
              <ButtonLink href="/interview" variant="secondary">
                Practise in a mock interview
              </ButtonLink>
            </Card>
          )}
        </div>
      )}

      <Card className="space-y-3">
        <details>
          <summary className="cursor-pointer text-[15px] font-semibold">What the ATS read from your PDF</summary>
          <div className="mt-4 space-y-4 text-sm">
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Pages, words</dt>
                <dd>
                  {r.read.pages}, {r.read.words}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Bullet points</dt>
                <dd>{r.read.bullets}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Email</dt>
                <dd className="truncate">{r.read.email ?? "not found"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Phone</dt>
                <dd>{r.read.phone ?? "not found"}</dd>
              </div>
              <div className="flex justify-between gap-3 sm:col-span-2">
                <dt className="text-muted">Sections found</dt>
                <dd className="text-right">{r.read.sections.join(", ") || "none"}</dd>
              </div>
              {r.read.links.length > 0 && (
                <div className="flex justify-between gap-3 sm:col-span-2">
                  <dt className="text-muted">Links</dt>
                  <dd className="truncate text-right">{r.read.links.join(", ")}</dd>
                </div>
              )}
            </dl>
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted">The start of your resume as plain text. If this looks jumbled, an ATS sees it jumbled too.</p>
              <pre className="max-h-72 overflow-auto rounded-2xl bg-white/70 p-4 font-sans text-xs leading-relaxed whitespace-pre-wrap">{r.read.preview || "(Not kept with saved checks. Check again to see it.)"}</pre>
            </div>
          </div>
        </details>
      </Card>

      <p className="text-xs leading-relaxed text-muted">
        Every company&apos;s ATS is set up differently, so treat this score as a guide, not a guarantee.
        {r.provider === "offline" ? " The AI was busy, so keywords come from a standard list for your track and rewrites are skipped. Try again in a minute for role-specific keywords." : ""}
      </p>
    </div>
  );
}

export default function AtsView({
  targetRole,
  saved,
  dream,
  useDream: useDreamFirst,
  last,
  allow: allow0,
}: {
  targetRole: string;
  saved: { name: string; at: string } | null;
  dream: { title: string; company: string } | null;
  useDream: boolean;
  last: AtsResult | null;
  /** Free-plan resume checks left. */
  allow: Allow;
}) {
  const [allow, setAllow] = useState<Allow>(allow0);
  const [roles, setRoles] = useState<string[]>(targetRole ? [targetRole] : [""]);
  const [jd, setJd] = useState("");
  const [forDream, setForDream] = useState(!!dream && useDreamFirst);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AtsResult | null>(last);
  const fileRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const usedUp = !allow.unlimited && allow.left <= 0;
  const canRun = !!(saved || file) && !busy && !usedUp;

  async function run(e: FormEvent) {
    e.preventDefault();
    if (!canRun) return;
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      fd.set("roles", JSON.stringify(roles.map((r) => r.trim()).filter(Boolean)));
      if (forDream) fd.set("dream", "1");
      else fd.set("jd", jd.trim());
      if (file) fd.set("file", file);
      const r = await fetch("/api/ats", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({}))) as { result?: AtsResult; error?: string; upgrade?: boolean };
      if (j.upgrade) {
        setAllow((a) => ({ ...a, left: 0 }));
        return;
      }
      if (!r.ok || !j.result) throw new Error(j.error ?? "The check failed. Please try again in a minute.");
      setResult(j.result);
      if (!allow.unlimited && j.result.provider === "gemini") setAllow((a) => ({ ...a, left: Math.max(0, a.left - 1) }));
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Resume" title="Resume check">
        See your resume the way an applicant tracking system (ATS) reads it, how well it matches the roles you want, and what to fix.
      </PageHeader>

      <Card>
        <form onSubmit={run} className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-5">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Roles you&apos;re interested in</legend>
              <p className="text-xs text-muted">Up to {MAX_ROLES}. Each is checked separately.</p>
              {roles.map((r, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    value={r}
                    onChange={(e) => setRoles(roles.map((x, j) => (j === i ? e.target.value : x)))}
                    placeholder={["e.g. Software developer", "e.g. Data analyst", "e.g. Business analyst"][i]}
                    aria-label={`Role ${i + 1}`}
                    maxLength={80}
                  />
                  {roles.length > 1 && (
                    <Button type="button" variant="ghost" onClick={() => setRoles(roles.filter((_, j) => j !== i))} aria-label={`Remove role ${i + 1}`}>
                      Remove
                    </Button>
                  )}
                </div>
              ))}
              {roles.length < MAX_ROLES && (
                <Button type="button" variant="ghost" className="px-0" onClick={() => setRoles([...roles, ""])}>
                  Add a role
                </Button>
              )}
            </fieldset>

            <div className="space-y-2">
              <p className="text-sm font-medium">Resume</p>
              {saved && !file && (
                <p className="text-sm text-muted">
                  Using <span className="font-medium break-all text-ink">{saved.name}</span>, uploaded {fmt(saved.at)}.
                </p>
              )}
              {file && (
                <p className="text-sm text-muted">
                  Checking <span className="font-medium text-ink">{file.name}</span>. It is read once and not saved.
                </p>
              )}
              {!saved && !file && <p className="text-sm text-muted">Upload the PDF you send to companies.</p>}
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf"
                className="sr-only"
                id="ats-file"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}>
                  {saved || file ? "Check a different PDF" : "Choose a PDF"}
                </Button>
                {file && saved && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setFile(null);
                      if (fileRef.current) fileRef.current.value = "";
                    }}
                  >
                    Use my saved resume
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-5">
            {dream && (
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-brand/20 bg-white/70 p-4 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--brand)]" checked={forDream} onChange={(e) => setForDream(e.target.checked)} />
                <span>
                  <span className="block font-medium">Check against my dream job</span>
                  <span className="text-muted">
                    {dream.title}
                    {dream.company ? ` at ${dream.company}` : ""}
                  </span>
                </span>
              </label>
            )}
            {!forDream && (
              <Field label="Job description" hint="Optional">
                <Textarea
                  value={jd}
                  onChange={(e) => setJd(e.target.value.slice(0, MAX_JD))}
                  placeholder="Paste the job posting to check your resume against its exact keywords."
                  className="min-h-48"
                />
              </Field>
            )}
            <div className="mt-auto flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={!canRun}>
                {busy ? "Checking…" : "Check my resume"}
              </Button>
              {busy && <span className="text-sm text-muted">About 10–20 seconds.</span>}
            </div>
            <FreeLimitNote allow={allow} what={["resume check", "resume checks"]} more="Any interview pack unlocks more checks" />
          </div>
        </form>
      </Card>

      {error && <Notice tone="bad">{error}</Notice>}
      <div ref={resultRef} aria-live="polite" className="space-y-3">
        {result && result === last && <p className="text-sm text-muted">Your last check, on {fmt(result.checkedAt)}. Check again after you change your resume.</p>}
        {result && <Result r={result} />}
      </div>
    </div>
  );
}
