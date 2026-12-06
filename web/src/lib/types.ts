import type { CodeSubmission } from "./code";

export type BankKind = "hr" | "technical" | "project";

/** A question from the static bank (used for grounding and the offline fallback). */
export interface BankQuestion {
  id: string;
  kind: BankKind;
  topic: string;
  difficulty: 1 | 2 | 3;
  q: string;
  /** What a good fresher answer should cover. */
  key_points: string[];
}

/** Everything the interview is built from. All free text, all optional except name. */
export interface Profile {
  name: string;
  /** engineering | business | commerce | arts | science | other ("" if not set). */
  stream: string;
  degree: string;
  branch: string;
  /** Earlier / other degrees, one per line ("" if none). */
  education: string;
  /** Role track (software, core, business, finance, people): sets the interviewer's background. */
  track: "software" | "core" | "business" | "finance" | "people";
  year: string;
  college: string;
  targetRole: string;
  companyType: "service" | "product" | "any";
  skills: string;
  projects: string;
  /** Resume text (pasted or extracted from a PDF). */
  resume: string;
  cgpa: string;
  aptitude: string;
  coding: string;
  /** Anything else: areas the student wants to practise, gaps, internships. */
  notes: string;
}

export type QuestionKind = "intro" | "project" | "skill" | "fundamental" | "coding" | "behavioural" | "revisit";

export interface PlannedQuestion {
  id: string;
  kind: QuestionKind;
  topic: string;
  q: string;
  /** Where in the profile this question comes from. Questions without a source are dropped. */
  source: string;
  key_points: string[];
}

/** The interviewer's private notepad, updated after every answer. */
export interface Notes {
  claims: string[];
  weak: string[];
  covered: string[];
  revisit: string[];
}

/** What we remember about a student from earlier interviews. */
export interface PastMemory {
  interviews: number;
  lastScore: number | null;
  weakAreas: string[];
  askedQuestions: string[];
}

/** Delivery analysis of one recorded answer (Gemini listens to the audio). */
export interface Delivery {
  verbatim: string;
  fillers: number;
  restarts: number;
  long_pauses: number;
  unclear_words: string[];
  note: string;
}

export interface Turn {
  qid: string;
  kind: QuestionKind;
  topic: string;
  question: string;
  source: string;
  isFollowUp: boolean;
  key_points: string[];
  answer: string;
  /** Seconds the student spoke for (first word to last word). */
  durationSec: number;
  answeredBy: "voice" | "text";
  /** Code handed in with this answer (interview code panel). */
  code?: CodeSubmission | null;
  delivery?: Delivery | null;
  /** Milliseconds from the student finishing to the interviewer starting to speak. */
  gapMs?: number;
}

export interface TurnMetrics {
  words: number;
  wpm: number | null;
  fillers: Record<string, number>;
  fillerCount: number;
}

export interface TurnScore {
  index: number;
  content: number; // 0-10
  structure: number; // 0-10
  communication: number; // 0-10
  good: string;
  missing: string;
  model_answer: string;
}

export interface Report {
  overall: number; // 0-100
  content: number; // 0-10 averages
  structure: number;
  communication: number;
  verdict: "Ready" | "Almost ready" | "Needs practice";
  summary: string;
  delivery_summary: string;
  top_fixes: string[];
  /** Short topic labels to revisit in the next interview (cross-interview memory). */
  weak_areas: string[];
  turns: TurnScore[];
  provider: string;
}

export interface SavedInterview {
  id: string;
  createdAt: string;
  profile: Profile;
  turns: Turn[];
  metrics: TurnMetrics[];
  report: Report;
}
