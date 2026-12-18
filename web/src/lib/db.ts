/** Row shapes of the Supabase tables (see supabase/migrations). Shared by server and client code. */

export type CompanyType = "service" | "product" | "any";
export type ExperienceLevel = "fresher" | "intern" | "experienced";
/** Graduate streams Trinetra prepares for. */
export const STREAMS = ["engineering", "business", "commerce", "arts", "science", "other"] as const;
export type Stream = (typeof STREAMS)[number];
export const STREAM_LABEL: Record<Stream, string> = {
  engineering: "Engineering / technology",
  business: "Business / management",
  commerce: "Commerce / finance",
  arts: "Arts / humanities / media",
  science: "Science",
  other: "Other",
};

/** One earlier or additional qualification (the current / highest degree lives in the profile's own columns). */
export interface EducationEntry {
  degree: string;
  branch: string;
  college: string;
  year: string;
  score: string;
}
export const MAX_EDUCATION = 6;

export type ExperienceKind = "project" | "internship" | "job" | "hackathon" | "certification" | "other";

export interface ProfileRow {
  id: string;
  full_name: string;
  college: string;
  stream: Stream | "";
  degree: string;
  branch: string;
  /** Earlier / other degrees, newest first. */
  education: EducationEntry[];
  grad_year: string;
  target_role: string;
  company_type: CompanyType;
  experience_level: ExperienceLevel;
  skills: string[];
  domains: string[];
  cgpa: string;
  coding_score: string;
  summary: string;
  notes: string;
  onboarded: boolean;
  created_at: string;
  updated_at: string;
}

export interface ExperienceRow {
  id: string;
  user_id: string;
  kind: ExperienceKind;
  title: string;
  org: string;
  summary: string;
  role: string;
  tech: string[];
  domain: string;
  period: string;
  source: "manual" | "resume";
  sort: number;
}

export interface ResumeRow {
  id: string;
  storage_path: string;
  file_name: string;
  size_bytes: number;
  status: "uploaded" | "parsed" | "failed";
  parsed: ParsedResume | null;
  error: string | null;
  created_at: string;
}

export interface ParsedResume {
  name: string;
  college: string;
  degree: string;
  stream: Stream;
  branch: string;
  grad_year: string;
  cgpa: string;
  /** Earlier / other degrees (not the one above), newest first. */
  education: EducationEntry[];
  skills: string[];
  domains: string[];
  experience_level: ExperienceLevel;
  summary: string;
  experiences: { kind: ExperienceKind; title: string; org: string; summary: string; role: string; tech: string[]; domain: string; period: string }[];
}

export type Section = "quant" | "logical" | "verbal" | "sjt" | "domain";
export const SECTION_LABEL: Record<Section, string> = {
  quant: "Quantitative",
  logical: "Logical reasoning",
  verbal: "Verbal ability",
  sjt: "Situational judgement",
  domain: "Domain assessment",
};

/** Stage 1 = general aptitude for everyone, stage 2 = role-routed domain assessment. */
export type Stage = "general" | "domain";

/** Role tracks for the stage 2 domain assessment (and the interviewer's background). */
export const TRACKS = ["software", "core", "business", "finance", "people"] as const;
export type Track = (typeof TRACKS)[number];
export const TRACK_LABEL: Record<Track, string> = {
  software: "Software & IT",
  core: "Core engineering",
  business: "Business, sales & operations",
  finance: "Finance & accounting",
  people: "People, media & communication",
};
/** What each stage 2 track contains, shown before the student starts. */
export const TRACK_NOTE: Record<Track, string> = {
  software: "Technical MCQs: data structures, OOP, DBMS and SQL, operating systems, networks, web.",
  core: "Technical MCQs across core engineering: circuits, electronics, mechanics, thermodynamics, materials, civil basics.",
  business: "Short business cases: marketing, sales, operations, customers and simple numbers.",
  finance: "Short finance cases: accounting, GST and tax basics, banking, ratios and valuation.",
  people: "Short workplace cases: HR, recruitment, content, editing, PR and communication.",
};

export interface AttemptRow {
  id: string;
  target_role: string;
  company_type: CompanyType;
  level: ExperienceLevel;
  status: "in_progress" | "completed" | "abandoned";
  stage: Stage;
  track: Track | "";
  quant: number | null;
  logical: number | null;
  verbal: number | null;
  sjt: number | null;
  domain: number | null;
  overall: number | null;
  weak_topics: string[];
  started_at: string;
  completed_at: string | null;
  /** Strict timer (migration 4). */
  duration_s: number | null;
  deadline_at: string | null;
  ended_by: "" | "submitted" | "timeout" | "abandoned";
}

export interface ReadinessRow {
  user_id: string;
  quant: number | null;
  logical: number | null;
  verbal: number | null;
  sjt: number | null;
  aptitude: number | null;
  domain: number | null;
  track: Track | "";
  /** Latest game round score (0-100); missing before the game-round migration. */
  games?: number | null;
  /** Stage 1, stage 2 and the game round combined (0-100); this sets the interview level. */
  diagnostic: number | null;
  interview_avg: number | null;
  interview_level: 1 | 2 | 3;
  focus_areas: string[];
  updated_at: string;
}

export interface InterviewListRow {
  id: string;
  level: number;
  overall: number;
  weak_areas: string[];
  created_at: string;
}

export const LEVEL_LABEL: Record<1 | 2 | 3, string> = { 1: "Foundation", 2: "Standard", 3: "Stretch" };

/* ───────────────────────────── Personal review ("Your review" page) */

export type ReviewPriority = "high" | "medium" | "low";
export interface ReviewData {
  /** Overall honest verdict. */
  verdict: { readiness: "Ready" | "Almost ready" | "Needs work"; headline: string; summary: string };
  /** Honest review of the profile itself, area by area (rating 1-5). */
  profile_review: { area: string; rating: number; comment: string }[];
  strengths: { title: string; evidence: string }[];
  improve: { title: string; why: string; priority: ReviewPriority; remedies: string[]; time: string }[];
  roles: { role: string; track: Track; fit: number; why: string; gap: string; is_target: boolean }[];
  /** A short week-by-week plan (usually 4 weeks). */
  plan: { week: string; focus: string; tasks: string[] }[];
  /** What the review was based on, shown to the student. */
  based_on: string[];
}
export interface ReviewRow {
  user_id: string;
  data: ReviewData;
  basis: string;
  provider: "gemini" | "rules";
  created_at: string;
}
