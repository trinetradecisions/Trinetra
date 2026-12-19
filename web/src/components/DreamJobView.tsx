"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { DreamJob, Gap } from "@/lib/dream-job";
import { FreeLimitNote, type Allow } from "./FreeLimit";
import { Badge, Button, ButtonLink, Card, Field, Input, Notice, PageHeader, ScoreRing, Textarea, scoreTone } from "./ui";

interface Saved {
  id: string;
  title: string;
  company: string;
  created_at: string;
  is_active: boolean;
}

/** Target jobs a student can prepare for at once (lib/tracks.ts MAX_TARGETS). */
const MAX_TARGETS = 3;

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Dream job: paste or upload a JD, then the gap report and what to do next. */
export default function DreamJobView({
  available,
  active,
  gap,
  saved,
  targetRole,
  startAdding = false,
  allow,
}: {
  available: boolean;
  active: DreamJob | null;
  gap: Gap | null;
  saved: Saved[];
  targetRole: string;
  /** Opened from "+ Add a target job". */
  startAdding?: boolean;
  /** Free-plan target jobs left. */
  allow: Allow;
}) {
  const canAdd = saved.length < MAX_TARGETS && (allow.unlimited || allow.left > 0);
  const [adding, setAdding] = useState(!active || (startAdding && canAdd));
  if (adding || !active || !gap) return <AddJob available={available} canCancel={!!active} onCancel={() => setAdding(false)} targetRole={targetRole} allow={allow} />;
  return <Report job={active} gap={gap} saved={saved} onAdd={() => setAdding(true)} canAdd={canAdd} allow={allow} />;
}

function AddJob({
  available,
  canCancel,
  onCancel,
  targetRole,
  allow: allow0,
}: {
  available: boolean;
  canCancel: boolean;
  onCancel: () => void;
  targetRole: string;
  allow: Allow;
}) {
  const [allow, setAllow] = useState<Allow>(allow0);
  const usedUp = !allow.unlimited && allow.left <= 0;
  const router = useRouter();
  const [jd, setJd] = useState("");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!file && jd.trim().length < 200) {
      setError("Paste the full job description (duties and requirements), or upload it as a PDF.");
      return;
    }
    setBusy(true);
    const form = new FormData();
    form.set("jd", jd);
    form.set("title", title);
    form.set("company", company);
    if (file) form.set("file", file);
    try {
      const r = await fetch("/api/dream-job", { method: "POST", body: form });
      const j = await r.json().catch(() => ({}));
      if (j.upgrade) {
        setAllow((a) => ({ ...a, left: 0 }));
        return;
      }
      if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again.");
      router.refresh();
      onCancel();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network problem. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Dream job"
        title="Prepare for the job you actually want"
        action={
          canCancel ? (
            <Button variant="secondary" onClick={onCancel}>
              Back to my target job
            </Button>
          ) : undefined
        }
      >
        Paste a job description from a campus drive, Naukri, LinkedIn or a company site. We read it, compare it with your profile, and turn the
        gap into your plan, a resume check and a mock interview for that job. Targeting more than one role? Add up to {MAX_TARGETS} jobs:
        each gets its own plan and progress, and you switch between them in one tap.
      </PageHeader>
      {!available && <Notice tone="warn">Dream jobs are being set up and will open shortly.</Notice>}
      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="space-y-4">
          <Field label="Job description" hint={`${jd.length.toLocaleString("en-IN")} / 8,000`}>
            <Textarea
              value={jd}
              onChange={(e) => setJd(e.target.value.slice(0, 8000))}
              placeholder="Paste the whole job description: role, duties, requirements, eligibility…"
              className="min-h-72"
              disabled={!!file}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <input ref={fileRef} type="file" accept="application/pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}>
              {file ? "Choose a different PDF" : "Or upload the JD as a PDF"}
            </Button>
            {file && (
              <span className="flex items-center gap-2 text-muted">
                {file.name}
                <button type="button" className="text-brand hover:underline" onClick={() => setFile(null)}>
                  Remove
                </button>
              </span>
            )}
          </div>
        </Card>
        <Card className="space-y-4 self-start">
          <Field label="Job title" hint="optional">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={targetRole || "e.g. Graduate Engineer Trainee"} />
          </Field>
          <Field label="Company" hint="optional">
            <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Infosys" />
          </Field>
          {error && <Notice tone="bad">{error}</Notice>}
          <FreeLimitNote allow={allow} what={["target job", "target jobs"]} more="Any interview pack lets you prepare for up to 3 jobs" />
          <Button type="submit" disabled={busy || !available || usedUp} className="w-full">
            {busy ? "Reading the job description…" : "Read this job"}
          </Button>
          <p className="text-xs text-muted">Takes about 15 seconds. We only read what the job description says; nothing is sent to the company.</p>
        </Card>
      </form>
    </div>
  );
}

function Report({
  job,
  gap,
  saved,
  onAdd,
  canAdd,
  allow,
}: {
  job: DreamJob;
  gap: Gap;
  saved: Saved[];
  onAdd: () => void;
  canAdd: boolean;
  allow: Allow;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const a = job.analysis;
  const learn = new Map(a.learn.map((l) => [l.skill, l.how]));

  const act = async (path: string, id: string) => {
    setBusy(id);
    setError("");
    const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    setBusy(null);
    if (!r?.ok) setError("That did not work. Please try again.");
    router.refresh();
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Dream job"
        title={a.title}
        action={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/plan">See my plan</ButtonLink>
            {canAdd && (
              <Button variant="secondary" onClick={onAdd}>
                Add a target job ({saved.length} of {MAX_TARGETS})
              </Button>
            )}
          </div>
        }
      >
        {[a.company, a.level].filter(Boolean).join(" · ") || "Your active dream job"}
        {job.provider === "rules" && " · read without AI: add it again later for a fuller reading"}
      </PageHeader>

      {error && <Notice tone="bad">{error}</Notice>}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <Card className="flex flex-col items-center gap-3 text-center">
          <h2 className="self-start text-sm font-semibold">Skill match</h2>
          <ScoreRing value={gap.skillMatch} size={150} label="% of must-haves" />
          <p className="text-sm text-muted">
            Your profile shows {gap.have.length} of {gap.have.length + gap.missing.length} must-have skills.
            {gap.missing.length > 0 && " If you have a skill we missed, add it to your profile."}
          </p>
          <ButtonLink href="/profile" variant="ghost" className="text-brand">
            Update my profile
          </ButtonLink>
        </Card>
        <Card className="space-y-4">
          {a.summary && <p className="text-[15px] leading-relaxed">{a.summary}</p>}
          {a.eligibility && (
            <p className="text-sm">
              <span className="text-muted">Eligibility: </span>
              {a.eligibility}
            </p>
          )}
          <div>
            <h3 className="text-sm font-semibold">You already show</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {gap.have.length ? gap.have.map((k) => <Badge key={k} tone="ok">{k}</Badge>) : <span className="text-sm text-muted">None of the must-haves yet.</span>}
              {gap.niceHave.map((k) => (
                <Badge key={k} tone="brand">
                  {k}
                </Badge>
              ))}
            </div>
          </div>
          {a.responsibilities.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold">What you would do</h3>
              <ul className="mt-2 space-y-1 text-sm text-muted">
                {a.responsibilities.map((r) => (
                  <li key={r}>• {r}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      {gap.missing.length > 0 && (
        <Card className="space-y-4">
          <div>
            <h2 className="text-[15px] font-semibold">Skills to build for this job</h2>
            <p className="mt-1 text-sm text-muted">Learn them, then prove them with a small project or certificate you can put on your resume.</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {gap.missing.map((k) => (
              <li key={k} className="rounded-2xl bg-white/55 p-4">
                <span className="text-sm font-semibold">{k}</span>
                <p className="mt-1 text-sm text-muted">{learn.get(k) ?? "Search for a free course on NPTEL, Microsoft Learn or freeCodeCamp, then use it in a small project."}</p>
              </li>
            ))}
          </ul>
          {gap.niceMissing.length > 0 && (
            <p className="text-sm text-muted">
              Good to have later: <span className="text-ink">{gap.niceMissing.join(", ")}</span>
            </p>
          )}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="text-[15px] font-semibold">Where you stand for this job</h2>
          <ul className="space-y-3">
            {gap.checks.map((c) => {
              const ok = c.value != null && c.value >= c.target;
              return (
                <li key={c.label} className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    {c.label}
                    <span className="block text-xs text-muted">aim for {c.target}+</span>
                  </span>
                  {c.value == null ? (
                    <a href={c.href} className="font-medium text-brand hover:underline">
                      Not done yet
                    </a>
                  ) : (
                    <span className="flex items-center gap-2">
                      <Badge tone={ok ? "ok" : scoreTone(c.value)}>{c.value}</Badge>
                      {!ok && (
                        <a href={c.href} className="text-xs text-brand hover:underline">
                          Improve
                        </a>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="space-y-4">
          <h2 className="text-[15px] font-semibold">Practise for this job</h2>
          {a.rounds.length > 0 && (
            <div>
              <p className="text-sm text-muted">Selection rounds to expect</p>
              <ol className="mt-2 space-y-1 text-sm">
                {a.rounds.map((r, i) => (
                  <li key={r}>
                    {i + 1}. {r}
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <ButtonLink href="/interview?for=dream">Mock interview for this job</ButtonLink>
            <ButtonLink href="/resume-check?for=dream" variant="secondary">
              Check my resume for this job
            </ButtonLink>
          </div>
        </Card>
      </div>

      <details className="glass rounded-[26px] p-5 sm:p-6">
        <summary className="cursor-pointer text-sm font-semibold">The job description you added</summary>
        <p className="mt-3 whitespace-pre-wrap text-sm text-muted">{job.jd_text}</p>
      </details>

      {saved.length > 0 && (
        <Card className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold">
              Your target jobs ({saved.length} of {MAX_TARGETS})
            </h2>
            <p className="mt-1 text-xs text-muted">
              Each job is a separate track with its own weekly plan, interview date and ticked tasks. Switching changes your plan, resume check and mock
              interviews to that job; your progress on the others is kept.
            </p>
          </div>
          {!canAdd && saved.length < MAX_TARGETS && (
            <FreeLimitNote allow={allow} what={["target job", "target jobs"]} more="Any interview pack lets you prepare for up to 3 jobs" />
          )}
          <ul className="divide-y divide-line">
            {saved.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <span>
                  <span className="font-medium">{s.title}</span>
                  <span className="text-muted">
                    {s.company ? ` · ${s.company}` : ""} · added {fmt(s.created_at)}
                  </span>
                </span>
                <span className="flex gap-2">
                  {s.is_active ? (
                    <Badge tone="ok">Working on this</Badge>
                  ) : (
                    <Button variant="secondary" className="px-3 py-1.5" disabled={!!busy} onClick={() => act("/api/dream-job/activate", s.id)}>
                      {busy === s.id ? "Switching…" : "Switch to this job"}
                    </Button>
                  )}
                  <Button variant="ghost" className="px-3 py-1.5" disabled={!!busy} onClick={() => {
                      if (window.confirm(`Remove ${s.title}? Its plan and progress for this job are deleted too.`)) void act("/api/dream-job/remove", s.id);
                    }}
                  >
                    Remove
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
