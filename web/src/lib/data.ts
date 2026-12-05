import "server-only";
import type { createClient } from "./supabase/server";
import type { ExperienceRow, InterviewListRow, ProfileRow, ReadinessRow } from "./db";
import { routeTrack } from "./aptitude";
import type { Tuning } from "./engine";
import type { PastMemory, Profile, Report, Turn } from "./types";

type Supa = Awaited<ReturnType<typeof createClient>>;

/** Everything the app needs about the signed-in student, read with their own session (RLS applies). */
export async function loadStudent(supabase: Supa, userId: string) {
  const [p, e, r] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("experiences").select("*").eq("user_id", userId).order("sort").order("created_at"),
    supabase.from("readiness").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  return {
    profile: (p.data as ProfileRow | null) ?? null,
    experiences: (e.data as ExperienceRow[] | null) ?? [],
    readiness: (r.data as ReadinessRow | null) ?? null,
  };
}

export async function recentInterviews(supabase: Supa, userId: string, limit = 10): Promise<InterviewListRow[]> {
  const { data } = await supabase
    .from("interviews")
    .select("id, level, overall, weak_areas, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data as InterviewListRow[] | null) ?? [];
}

/** Cross-interview memory for the interviewer: weak areas and questions already asked. */
export async function pastMemory(supabase: Supa, userId: string): Promise<PastMemory | null> {
  const { data, count } = await supabase
    .from("interviews")
    .select("overall, weak_areas, turns", { count: "exact" })
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(3);
  const rows = (data as { overall: number; weak_areas: string[]; turns: Turn[] }[] | null) ?? [];
  if (!rows.length) return null;
  return {
    interviews: count ?? rows.length,
    lastScore: rows[0].overall,
    weakAreas: [...new Set(rows.flatMap((r) => r.weak_areas ?? []))].slice(0, 8),
    askedQuestions: rows.flatMap((r) => (r.turns ?? []).filter((t) => !t.isFollowUp).map((t) => t.question)).slice(0, 30),
  };
}

const KIND_LABEL: Record<ExperienceRow["kind"], string> = {
  project: "Project",
  internship: "Internship",
  job: "Job",
  hackathon: "Hackathon",
  certification: "Certification",
  other: "Other",
};

/** Convert the stored profile into the shape the interview engine uses (lib/engine.ts). */
export function toEngineProfile(p: ProfileRow | null, ex: ExperienceRow[], r: ReadinessRow | null): Profile {
  const projects = ex
    .map((x) =>
      [
        `${KIND_LABEL[x.kind]}: ${x.title}${x.org ? ` (${x.org})` : ""}`,
        x.tech.length ? `tech: ${x.tech.join(", ")}` : "",
        x.summary,
        x.role ? `own part: ${x.role}` : "",
      ]
        .filter(Boolean)
        .join(". "),
    )
    .join("\n");
  const apt =
    r && r.aptitude != null
      ? `quant ${r.quant ?? "-"}/100, logical ${r.logical ?? "-"}/100, verbal ${r.verbal ?? "-"}/100, situational judgement ${r.sjt ?? "-"}/100${r.domain != null ? `, domain test ${r.domain}/100` : ""}`
      : "";
  return {
    name: p?.full_name ?? "",
    stream: p?.stream ?? "",
    degree: p?.degree ?? "",
    branch: p?.branch ?? "",
    education: (Array.isArray(p?.education) ? p.education : [])
      .map((e) => [[e.degree, e.branch].filter(Boolean).join(" "), e.college, e.year, e.score && `score ${e.score}`].filter(Boolean).join(", "))
      .filter(Boolean)
      .join("\n"),
    track: (r?.track || routeTrack(p?.target_role ?? "", p?.stream ?? "", p?.branch ?? "")) as Profile["track"],
    year: p?.grad_year ?? "",
    college: p?.college ?? "",
    targetRole: p?.target_role ?? "",
    companyType: p?.company_type ?? "any",
    skills: (p?.skills ?? []).join(", "),
    projects,
    resume: [p?.summary, p?.domains.length ? `Domains: ${p.domains.join(", ")}` : ""].filter(Boolean).join("\n"),
    cgpa: p?.cgpa ?? "",
    aptitude: apt,
    coding: p?.coding_score ?? "",
    notes: [p?.notes, p?.experience_level && p.experience_level !== "fresher" ? `Experience level: ${p.experience_level}` : ""]
      .filter(Boolean)
      .join("\n"),
  };
}

/** How complete the profile is (0-100) and what is missing, for onboarding. */
export function profileCompleteness(p: ProfileRow | null, ex: ExperienceRow[]) {
  const checks: [boolean, string][] = [
    [!!p?.full_name, "your name"],
    [!!p?.stream && (!!p?.degree || !!p?.branch), "degree"],
    [!!p?.target_role, "target role"],
    [(p?.skills.length ?? 0) >= 3, "at least 3 skills"],
    [ex.length >= 1, "a project or internship"],
    [!!p?.college, "college"],
  ];
  const done = checks.filter(([ok]) => ok).length;
  return { percent: Math.round((done / checks.length) * 100), missing: checks.filter(([ok]) => !ok).map(([, m]) => m) };
}

/** Everything an interview needs, read from the database (never trusted from the browser). */
export async function interviewContext(supabase: Supa, userId: string) {
  const [{ profile, experiences, readiness }, past] = await Promise.all([loadStudent(supabase, userId), pastMemory(supabase, userId)]);
  const tune: Tuning = { level: readiness?.interview_level ?? 2, focus: readiness?.focus_areas ?? [] };
  return { row: profile, profile: toEngineProfile(profile, experiences, readiness), past, tune, readiness };
}

export type { Report };

/** Everything the personal review needs, read with the student's own session (RLS applies). */
export async function reviewInput(supabase: Supa, userId: string): Promise<import("./review").ReviewInput> {
  const [student, iv, att] = await Promise.all([
    loadStudent(supabase, userId),
    supabase.from("interviews").select("overall, weak_areas, created_at, report").eq("user_id", userId).order("created_at", { ascending: false }).limit(5),
    supabase
      .from("aptitude_attempts")
      .select("stage, weak_topics, completed_at")
      .eq("user_id", userId)
      .eq("status", "completed")
      .order("completed_at", { ascending: false })
      .limit(10),
  ]);
  const attempts = (att.data as { stage: string; weak_topics: string[] }[] | null) ?? [];
  const latest = (stage: string) => attempts.find((a) => a.stage === stage)?.weak_topics ?? [];
  return {
    profile: student.profile,
    experiences: student.experiences,
    readiness: student.readiness,
    weakTopics: { general: latest("general"), domain: latest("domain") },
    interviews: (iv.data as import("./review").ReviewInterview[] | null) ?? [],
  };
}
