"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  MAX_EDUCATION,
  STREAMS,
  STREAM_LABEL,
  type CompanyType,
  type EducationEntry,
  type ExperienceKind,
  type ExperienceLevel,
  type ExperienceRow,
  type ParsedResume,
  type ProfileRow,
  type ResumeRow,
  type Stream,
} from "@/lib/db";
import { Badge, Button, Card, Field, Input, Notice, PageHeader, Select, Textarea } from "./ui";

/** Suggestions per stream (the fields stay free text: any degree or role works). */
const SUGGEST: Record<Stream, { degrees: string[]; branches: string[]; roles: string[] }> = {
  engineering: {
    degrees: ["B.Tech", "B.E.", "M.Tech", "Diploma"],
    branches: ["CSE", "IT", "AI & ML", "Data Science", "ECE", "EEE", "Mechanical", "Civil", "Chemical"],
    roles: ["Software developer", "Data analyst", "Graduate engineer trainee", "Design engineer", "QA engineer", "Cloud / DevOps engineer"],
  },
  business: {
    degrees: ["BBA", "BMS", "MBA", "PGDM"],
    branches: ["Marketing", "Finance", "HR", "Operations", "Business analytics", "General management"],
    roles: ["Business development executive", "Marketing executive", "Management trainee", "Operations analyst", "Sales executive", "Business analyst"],
  },
  commerce: {
    degrees: ["B.Com", "B.Com (Hons)", "M.Com", "CA Inter", "BBA (Finance)"],
    branches: ["Accounting & Finance", "Banking & Insurance", "Taxation", "Computer applications", "General"],
    roles: ["Accounts executive", "Audit associate", "Financial analyst", "Banking associate", "Tax associate", "Credit analyst"],
  },
  arts: {
    degrees: ["BA", "BA (Hons)", "MA", "BJMC", "BFA", "B.Des"],
    branches: ["English", "Journalism & Mass Communication", "Psychology", "Economics", "Political Science", "Design"],
    roles: ["Content writer", "HR executive", "Recruiter", "Customer success associate", "Communications executive", "UX designer"],
  },
  science: {
    degrees: ["B.Sc", "M.Sc", "BCA", "MCA"],
    branches: ["Computer Science", "Mathematics", "Statistics", "Physics", "Chemistry", "Biotechnology"],
    roles: ["Data analyst", "Software developer", "Research associate", "Quality analyst", "Lab analyst"],
  },
  other: { degrees: [], branches: [], roles: ["Management trainee", "Business analyst", "Customer success associate", "Software developer"] },
};
const YEARS = ["Final", "Pre-final", "Second year", "Graduated"];
const KIND_LABEL: Record<ExperienceKind, string> = {
  project: "Project",
  internship: "Internship",
  job: "Job",
  hackathon: "Hackathon",
  certification: "Certification",
  other: "Other",
};

type Draft = Omit<ExperienceRow, "id" | "user_id" | "sort"> & { id?: string };
const blankExperience = (): Draft => ({ kind: "project", title: "", org: "", summary: "", role: "", tech: [], domain: "", period: "", source: "manual" });

const blankEducation = (): EducationEntry => ({ degree: "", branch: "", college: "", year: "", score: "" });
const cleanEducation = (rows: EducationEntry[]) =>
  rows
    .map((e) => ({ degree: e.degree.trim(), branch: e.branch.trim(), college: e.college.trim(), year: e.year.trim(), score: e.score.trim() }))
    .filter((e) => e.degree || e.college)
    .slice(0, MAX_EDUCATION);

const splitList = (s: string, n = 60) => [...new Set(s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean))].slice(0, n);

interface Form {
  full_name: string;
  college: string;
  stream: Stream;
  degree: string;
  branch: string;
  education: EducationEntry[];
  grad_year: string;
  target_role: string;
  company_type: CompanyType;
  experience_level: ExperienceLevel;
  skills: string;
  domains: string;
  cgpa: string;
  coding_score: string;
  summary: string;
  notes: string;
}

const toForm = (p: ProfileRow | null): Form => ({
  full_name: p?.full_name ?? "",
  college: p?.college ?? "",
  stream: (p?.stream || "engineering") as Stream,
  degree: p?.degree ?? "",
  branch: p?.branch ?? "",
  education: Array.isArray(p?.education) ? p.education : [],
  grad_year: p?.grad_year || "Final",
  target_role: p?.target_role ?? "",
  company_type: p?.company_type ?? "any",
  experience_level: p?.experience_level ?? "fresher",
  skills: (p?.skills ?? []).join(", "),
  domains: (p?.domains ?? []).join(", "),
  cgpa: p?.cgpa ?? "",
  coding_score: p?.coding_score ?? "",
  summary: p?.summary ?? "",
  notes: p?.notes ?? "",
});

export default function ProfileEditor({
  userId,
  initialProfile,
  initialExperiences,
  lastResume,
  welcome,
}: {
  userId: string;
  initialProfile: ProfileRow | null;
  initialExperiences: ExperienceRow[];
  lastResume: ResumeRow | null;
  welcome: boolean;
}) {
  const router = useRouter();
  const supabase = createClient();
  const [form, setForm] = useState<Form>(toForm(initialProfile));
  const [experiences, setExperiences] = useState<ExperienceRow[]>(initialExperiences);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");

  // Resume
  const fileInput = useRef<HTMLInputElement>(null);
  const [resumeState, setResumeState] = useState<"idle" | "uploading" | "reading" | "review">("idle");
  const [resumeError, setResumeError] = useState("");
  const [parsed, setParsed] = useState<ParsedResume | null>(null);
  const [pick, setPick] = useState<{ fields: boolean; skills: boolean; experiences: boolean[] }>({ fields: true, skills: true, experiences: [] });

  // Experience editing
  const [editing, setEditing] = useState<Draft | null>(null);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    setError("");
    setSaved("");
    const skills = splitList(form.skills);
    const ready = !!form.full_name.trim() && !!form.target_role.trim() && skills.length >= 1;
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: form.full_name.trim(),
        college: form.college.trim(),
        stream: form.stream,
        degree: form.degree.trim(),
        branch: form.branch.trim(),
        education: cleanEducation(form.education),
        grad_year: form.grad_year,
        target_role: form.target_role.trim(),
        company_type: form.company_type,
        experience_level: form.experience_level,
        skills,
        domains: splitList(form.domains, 20),
        cgpa: form.cgpa.trim(),
        coding_score: form.coding_score.trim(),
        summary: form.summary.trim(),
        notes: form.notes.trim(),
        onboarded: ready,
      })
      .eq("id", userId);
    setSaving(false);
    if (error) return setError(error.message);
    setSaved("Saved.");
    router.refresh();
  };

  // ------------------------------------------------------------ resume upload → parse → review

  const upload = async (file: File) => {
    setResumeError("");
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setResumeError("Please choose a PDF file.");
    if (file.size > 5 * 1024 * 1024) return setResumeError("Please upload a PDF under 5 MB.");
    setResumeState("reading");
    try {
      // One multipart request: the server checks the file, stores it in the private bucket and reads it.
      const body = new FormData();
      body.append("file", file);
      const r = await fetch("/api/resume/parse", { method: "POST", body });
      const data = (await r.json()) as { parsed?: ParsedResume; error?: string };
      if (!r.ok || !data.parsed) throw new Error(data.error ?? "Could not read this PDF.");
      setParsed(data.parsed);
      setPick({ fields: true, skills: true, experiences: data.parsed.experiences.map(() => true) });
      setResumeState("review");
    } catch (err) {
      setResumeState("idle");
      setResumeError((err as Error).message);
    }
  };

  const applyResume = async () => {
    if (!parsed) return;
    if (pick.fields) {
      setForm((f) => ({
        ...f,
        full_name: f.full_name || parsed.name,
        college: parsed.college || f.college,
        stream: parsed.stream && parsed.stream !== "other" ? parsed.stream : f.stream,
        degree: parsed.degree || f.degree,
        branch: parsed.branch || f.branch,
        education: parsed.education?.length ? parsed.education : f.education,
        grad_year: parsed.grad_year || f.grad_year,
        cgpa: parsed.cgpa || f.cgpa,
        experience_level: parsed.experience_level,
        summary: parsed.summary || f.summary,
        domains: [...new Set([...splitList(f.domains), ...parsed.domains])].join(", "),
      }));
    }
    if (pick.skills) setForm((f) => ({ ...f, skills: [...new Set([...splitList(f.skills), ...parsed.skills])].join(", ") }));
    const chosen = parsed.experiences.filter((_, i) => pick.experiences[i]);
    const existing = new Set(experiences.map((x) => x.title.toLowerCase()));
    const fresh = chosen.filter((x) => !existing.has(x.title.toLowerCase()));
    if (fresh.length) {
      const { data, error } = await supabase
        .from("experiences")
        .insert(fresh.map((x, i) => ({ ...x, user_id: userId, source: "resume", sort: experiences.length + i })))
        .select("*");
      if (error) return setResumeError(error.message);
      setExperiences((xs) => [...xs, ...((data as ExperienceRow[]) ?? [])]);
    }
    setParsed(null);
    setResumeState("idle");
    setSaved("Resume details added. Check them, then press Save profile.");
  };

  // ------------------------------------------------------------ experiences

  const saveExperience = async () => {
    if (!editing || !editing.title.trim()) return;
    const row = {
      kind: editing.kind,
      title: editing.title.trim(),
      org: editing.org.trim(),
      summary: editing.summary.trim(),
      role: editing.role.trim(),
      tech: editing.tech,
      domain: editing.domain.trim(),
      period: editing.period.trim(),
    };
    if (editing.id) {
      const { error } = await supabase.from("experiences").update(row).eq("id", editing.id);
      if (error) return setError(error.message);
      setExperiences((xs) => xs.map((x) => (x.id === editing.id ? { ...x, ...row } : x)));
    } else {
      const { data, error } = await supabase
        .from("experiences")
        .insert({ ...row, user_id: userId, source: "manual", sort: experiences.length })
        .select("*")
        .single();
      if (error) return setError(error.message);
      setExperiences((xs) => [...xs, data as ExperienceRow]);
    }
    setEditing(null);
    router.refresh();
  };

  const removeExperience = async (id: string) => {
    const { error } = await supabase.from("experiences").delete().eq("id", id);
    if (error) return setError(error.message);
    setExperiences((xs) => xs.filter((x) => x.id !== id));
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Profile" title={welcome ? "Welcome! Let's set up your profile" : "Your profile"}>
        Emma builds every interview from this: your projects, skills and target role. Upload your resume to fill it in quickly.
      </PageHeader>

      {/* Resume */}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold">Resume</h2>
            <p className="mt-1 text-sm text-muted">
              PDF, up to 5 MB. Stored privately; only you can see it.
              {lastResume && (
                <span className="ml-1 break-all">
                  Last upload: {lastResume.file_name || "resume.pdf"}{" "}
                  <Badge tone={lastResume.status === "parsed" ? "ok" : lastResume.status === "failed" ? "bad" : "muted"}>{lastResume.status}</Badge>
                </span>
              )}
            </p>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void upload(f);
            }}
          />
          <Button variant="secondary" onClick={() => fileInput.current?.click()} disabled={resumeState === "uploading" || resumeState === "reading"}>
            {resumeState === "uploading" ? "Uploading…" : resumeState === "reading" ? "Reading your resume…" : "Upload resume PDF"}
          </Button>
        </div>
        {resumeError && (
          <div className="mt-4">
            <Notice tone="bad">{resumeError}</Notice>
          </div>
        )}

        {resumeState === "review" && parsed && (
          <div className="mt-5 space-y-4 rounded-2xl border border-brand/30 bg-brand-soft/40 p-4">
            <p className="text-sm font-semibold">Here&apos;s what we found. Pick what to add:</p>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={pick.fields} onChange={(e) => setPick((p) => ({ ...p, fields: e.target.checked }))} className="mt-1" />
              <span>
                Details: {[parsed.college, [parsed.degree, parsed.branch].filter(Boolean).join(" "), parsed.grad_year, parsed.cgpa && `CGPA ${parsed.cgpa}`, parsed.experience_level].filter(Boolean).join(" · ") || "none found"}
                {(parsed.education?.length ?? 0) > 0 && (
                  <span className="block text-muted">
                    Earlier degrees: {parsed.education.map((e) => [e.degree, e.branch].filter(Boolean).join(" ") + (e.college ? ` (${e.college})` : "")).join("; ")}
                  </span>
                )}
                {parsed.domains.length > 0 && <span className="block text-muted">Domains: {parsed.domains.join(", ")}</span>}
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={pick.skills} onChange={(e) => setPick((p) => ({ ...p, skills: e.target.checked }))} className="mt-1" />
              <span>
                Skills ({parsed.skills.length}):
                <span className="mt-1 flex flex-wrap gap-1.5">
                  {parsed.skills.map((s) => (
                    <Badge key={s} tone="brand">
                      {s}
                    </Badge>
                  ))}
                </span>
              </span>
            </label>
            {parsed.experiences.map((x, i) => (
              <label key={i} className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={pick.experiences[i] ?? false}
                  onChange={(e) => setPick((p) => ({ ...p, experiences: p.experiences.map((v, j) => (j === i ? e.target.checked : v)) }))}
                  className="mt-1"
                />
                <span>
                  <b>{KIND_LABEL[x.kind]}:</b> {x.title}
                  {x.org && ` · ${x.org}`}
                  {x.tech.length > 0 && <span className="block text-muted">{x.tech.join(", ")}</span>}
                </span>
              </label>
            ))}
            <div className="flex gap-2">
              <Button onClick={() => void applyResume()}>Add to my profile</Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setParsed(null);
                  setResumeState("idle");
                }}
              >
                Discard
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Basics */}
      <Card>
        <form onSubmit={save} className="space-y-5">
          <h2 className="font-semibold">About you</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name">
              <Input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} maxLength={80} required />
            </Field>
            <Field label="College" hint="optional">
              <Input value={form.college} onChange={(e) => set("college", e.target.value)} maxLength={120} />
            </Field>
            <Field label="Stream">
              <Select value={form.stream} onChange={(e) => set("stream", e.target.value as Stream)}>
                {STREAMS.map((st) => (
                  <option key={st} value={st}>
                    {STREAM_LABEL[st]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Current / highest degree" hint="e.g. MBA if you did B.Tech, then MBA">
              <Input value={form.degree} onChange={(e) => set("degree", e.target.value)} list="degree-options" placeholder={SUGGEST[form.stream].degrees[0] ?? "e.g. B.Com"} maxLength={60} />
              <datalist id="degree-options">
                {SUGGEST[form.stream].degrees.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </Field>
            <Field label="Branch / specialisation">
              <Input value={form.branch} onChange={(e) => set("branch", e.target.value)} list="branch-options" placeholder={SUGGEST[form.stream].branches[0] ?? "e.g. Marketing"} maxLength={60} />
              <datalist id="branch-options">
                {SUGGEST[form.stream].branches.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </Field>
            <Field label="Year">
              <Select value={form.grad_year} onChange={(e) => set("grad_year", e.target.value)}>
                {[...new Set([...YEARS, form.grad_year])].map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </Select>
            </Field>
            <Field label="Target role">
              <Input
                value={form.target_role}
                onChange={(e) => set("target_role", e.target.value)}
                list="role-options"
                placeholder={`e.g. ${SUGGEST[form.stream].roles.slice(0, 2).join(", ")}`}
                maxLength={80}
                required
              />
              <datalist id="role-options">
                {SUGGEST[form.stream].roles.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </Field>
            <Field label="Companies you're aiming for">
              <Select value={form.company_type} onChange={(e) => set("company_type", e.target.value as CompanyType)}>
                <option value="any">Any</option>
                <option value="service">Mass recruiters (TCS, Infosys, big banks, BPOs…)</option>
                <option value="product">Selective (product firms, consulting, Big 4…)</option>
              </Select>
            </Field>
            <Field label="Experience">
              <Select value={form.experience_level} onChange={(e) => set("experience_level", e.target.value as ExperienceLevel)}>
                <option value="fresher">Fresher (projects only)</option>
                <option value="intern">Done an internship</option>
                <option value="experienced">Have work experience</option>
              </Select>
            </Field>
            <Field label="CGPA" hint="optional">
              <Input value={form.cgpa} onChange={(e) => set("cgpa", e.target.value)} placeholder="e.g. 7.8" maxLength={20} />
            </Field>
          </div>
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">
              Earlier degrees <span className="font-normal text-muted">optional: e.g. your B.Tech or B.Com before a master&apos;s, a diploma, CA</span>
            </h3>
            {form.education.map((ed, i) => {
              const edit = (k: keyof EducationEntry, v: string) => set("education", form.education.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
              return (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-2xl border border-line p-3 lg:grid-cols-[1fr_1fr_1.4fr_0.6fr_0.6fr_auto]">
                  <Input aria-label="Degree" value={ed.degree} onChange={(e) => edit("degree", e.target.value)} placeholder="Degree, e.g. B.Tech" list="degree-all" maxLength={60} />
                  <Input aria-label="Branch / specialisation" value={ed.branch} onChange={(e) => edit("branch", e.target.value)} placeholder="Specialisation" maxLength={60} />
                  <Input aria-label="College" className="col-span-2 lg:col-span-1" value={ed.college} onChange={(e) => edit("college", e.target.value)} placeholder="College" maxLength={120} />
                  <Input aria-label="Year" value={ed.year} onChange={(e) => edit("year", e.target.value)} placeholder="Year" maxLength={20} />
                  <Input aria-label="CGPA or %" value={ed.score} onChange={(e) => edit("score", e.target.value)} placeholder="CGPA / %" maxLength={20} />
                  <Button type="button" variant="ghost" className="col-span-2 lg:col-span-1" aria-label={`Remove ${ed.degree || "degree"}`} onClick={() => set("education", form.education.filter((_, j) => j !== i))}>
                    Remove
                  </Button>
                </div>
              );
            })}
            {form.education.length < MAX_EDUCATION && (
              <Button type="button" variant="secondary" onClick={() => set("education", [...form.education, blankEducation()])}>
                + Add a degree
              </Button>
            )}
            <datalist id="degree-all">
              {[...new Set(Object.values(SUGGEST).flatMap((x) => x.degrees))].map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </div>
          <Field label="Skills" hint="comma separated">
            <Textarea value={form.skills} onChange={(e) => set("skills", e.target.value)} placeholder={form.stream === "engineering" ? "Java, SQL, React, DBMS, OOP" : form.stream === "commerce" ? "Tally, Excel, GST, financial analysis" : form.stream === "arts" ? "Content writing, SEO, Canva, research" : "Excel, market research, presentations, CRM"} className="min-h-16" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Domains" hint="optional, comma separated">
              <Input value={form.domains} onChange={(e) => set("domains", e.target.value)} placeholder="e.g. web development, banking, digital marketing" />
            </Field>
            <Field label="Other test scores" hint="optional">
              <Input value={form.coding_score} onChange={(e) => set("coding_score", e.target.value)} placeholder="e.g. CAT 85 %ile, HackerRank 2/3" maxLength={60} />
            </Field>
          </div>
          <Field label="Short summary" hint="optional">
            <Textarea value={form.summary} onChange={(e) => set("summary", e.target.value)} maxLength={4000} />
          </Field>
          <Field label="Anything Emma should know" hint="optional">
            <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="e.g. I get nervous explaining my project; I have a one-year gap" maxLength={1000} className="min-h-16" />
          </Field>
          {error && <Notice tone="bad">{error}</Notice>}
          {saved && <Notice tone="ok">{saved}</Notice>}
          <Button disabled={saving}>{saving ? "Saving…" : "Save profile"}</Button>
        </form>
      </Card>

      {/* Experiences */}
      <Card>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Projects, internships and experience</h2>
            <p className="mt-1 text-sm text-muted">Emma asks most questions about these. Say what YOU did in each.</p>
          </div>
          {!editing && (
            <Button variant="secondary" onClick={() => setEditing(blankExperience())}>
              Add
            </Button>
          )}
        </div>

        {editing && (
          <div className="mt-5 space-y-4 rounded-2xl border border-line bg-white/50 p-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Type">
                <Select value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value as ExperienceKind })}>
                  {Object.entries(KIND_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Title" className="sm:col-span-2">
                <Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Library management app" maxLength={120} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Company / college / event" hint="optional">
                <Input value={editing.org} onChange={(e) => setEditing({ ...editing, org: e.target.value })} maxLength={120} />
              </Field>
              <Field label="When" hint="optional">
                <Input value={editing.period} onChange={(e) => setEditing({ ...editing, period: e.target.value })} placeholder="Jan–Apr 2026" maxLength={60} />
              </Field>
            </div>
            <Field label="What it is">
              <Textarea value={editing.summary} onChange={(e) => setEditing({ ...editing, summary: e.target.value })} maxLength={1500} className="min-h-16" />
            </Field>
            <Field label="What you did yourself">
              <Textarea value={editing.role} onChange={(e) => setEditing({ ...editing, role: e.target.value })} placeholder="I built the login and search APIs" maxLength={300} className="min-h-16" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tech used" hint="comma separated">
                <Input value={editing.tech.join(", ")} onChange={(e) => setEditing({ ...editing, tech: splitList(e.target.value, 30) })} placeholder="React, Firebase" />
              </Field>
              <Field label="Domain" hint="optional">
                <Input value={editing.domain} onChange={(e) => setEditing({ ...editing, domain: e.target.value })} placeholder="web development" maxLength={60} />
              </Field>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => void saveExperience()} disabled={!editing.title.trim()}>
                {editing.id ? "Save changes" : "Add"}
              </Button>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        <ul className="mt-5 space-y-3">
          {experiences.length === 0 && !editing && <li className="text-sm text-muted">Nothing yet. Upload your resume or add a project.</li>}
          {experiences.map((x) => (
            <li key={x.id} className="rounded-2xl border border-line bg-card-2/50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">
                    {x.title}
                    {x.org && <span className="text-muted"> · {x.org}</span>}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge tone="brand">{KIND_LABEL[x.kind]}</Badge>
                    {x.source === "resume" && <Badge>from resume</Badge>}
                    {x.tech.slice(0, 6).map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" className="px-2 py-1" onClick={() => setEditing({ ...x })}>
                    Edit
                  </Button>
                  <Button variant="ghost" className="px-2 py-1 hover:text-bad" onClick={() => void removeExperience(x.id)}>
                    Delete
                  </Button>
                </div>
              </div>
              {x.summary && <p className="mt-2 text-sm text-muted">{x.summary}</p>}
              {x.role && <p className="mt-1 text-sm">Your part: {x.role}</p>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
