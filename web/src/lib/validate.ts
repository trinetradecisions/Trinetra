import { readCodeSubmission } from "./code";
import { TRACKS, type Track } from "./db";
import type { Delivery, Notes, PastMemory, Profile, QuestionKind, Turn } from "./types";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const strList = (v: unknown, n: number, max: number) =>
  Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, n).map((x: string) => x.slice(0, max)) : [];
const KINDS: QuestionKind[] = ["intro", "project", "skill", "fundamental", "coding", "behavioural", "revisit"];

export function readProfile(raw: unknown): Profile {
  const r = (raw ?? {}) as Record<string, unknown>;
  const companyType = r.companyType === "service" || r.companyType === "product" ? r.companyType : "any";
  return {
    name: str(r.name, 60).trim(),
    stream: str(r.stream, 20).trim(),
    degree: str(r.degree, 60).trim(),
    branch: str(r.branch, 60).trim(),
    education: str(r.education, 800).trim(),
    track: TRACKS.includes(r.track as Track) ? (r.track as Track) : "software",
    year: str(r.year, 20).trim(),
    college: str(r.college, 100).trim(),
    targetRole: str(r.targetRole, 80).trim(),
    companyType,
    skills: str(r.skills, 600),
    projects: str(r.projects, 3000),
    resume: str(r.resume, 8000),
    cgpa: str(r.cgpa, 20).trim(),
    aptitude: str(r.aptitude, 60).trim(),
    coding: str(r.coding, 60).trim(),
    notes: str(r.notes, 1000),
  };
}

export function readNotes(raw: unknown): Notes {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    claims: strList(r.claims, 20, 160),
    weak: strList(r.weak, 20, 160),
    covered: strList(r.covered, 30, 80),
    revisit: strList(r.revisit, 10, 160),
  };
}

export function readPast(raw: unknown): PastMemory | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const n = Number(r.interviews) || 0;
  if (!n) return null;
  return {
    interviews: n,
    lastScore: Number.isFinite(Number(r.lastScore)) ? Number(r.lastScore) : null,
    weakAreas: strList(r.weakAreas, 12, 120),
    askedQuestions: strList(r.askedQuestions, 40, 200),
  };
}

function readDelivery(raw: unknown): Delivery | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown) => Math.max(0, Math.min(200, Math.round(Number(v) || 0)));
  return {
    verbatim: str(r.verbatim, 4000),
    fillers: n(r.fillers),
    restarts: n(r.restarts),
    long_pauses: n(r.long_pauses),
    unclear_words: strList(r.unclear_words, 10, 40),
    note: str(r.note, 300),
  };
}

export function readTurn(raw: unknown): Turn {
  const r = (raw ?? {}) as Record<string, unknown>;
  const kind = KINDS.includes(r.kind as QuestionKind) ? (r.kind as QuestionKind) : "skill";
  return {
    qid: str(r.qid, 40),
    kind,
    topic: str(r.topic, 80),
    question: str(r.question, 500),
    source: str(r.source, 200),
    isFollowUp: r.isFollowUp === true,
    key_points: strList(r.key_points, 8, 200),
    answer: str(r.answer, 6000),
    durationSec: Math.max(0, Math.min(1800, Number(r.durationSec) || 0)),
    answeredBy: r.answeredBy === "text" ? "text" : "voice",
    code: readCodeSubmission(r.code),
    delivery: readDelivery(r.delivery),
    gapMs: Number.isFinite(Number(r.gapMs)) ? Math.round(Number(r.gapMs)) : undefined,
  };
}
