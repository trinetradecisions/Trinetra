import "server-only";
import { APTITUDE_BANK, type AptitudeItem } from "@/data/aptitude";
import { DOMAIN_BANK } from "@/data/domain";
import { SECTION_LABEL, TRACK_LABEL, type CompanyType, type ExperienceLevel, type Section, type Stage, type Stream, type Track } from "./db";

/**
 * Two-stage adaptive diagnostic (computerised adaptive testing, simplified IRT).
 *   Stage 1 "general": quant, logical, verbal and situational judgement (SJT), 5 items each, for every student.
 *   Stage 2 "domain": 8 items from the student's role track (see routeTrack), technical MCQs or business cases.
 * - Each item has difficulty b = (d - 3) * 0.9 on the ability scale θ (≈ -1.8 … +1.8).
 * - P(correct | θ) uses a 3-parameter logistic with guessing 0.25 (four options).
 * - Ability is the EAP estimate over a θ grid, with a normal prior centred by experience level and company type.
 * - Next item: the unasked item closest to current θ, avoiding the same topic twice in a row.
 * The state lives in aptitude_attempts.state (students cannot read that column), so answers never reach the browser.
 */

export const STAGE_SECTIONS: Record<Stage, Section[]> = { general: ["quant", "logical", "verbal", "sjt"], domain: ["domain"] };
export const PER_SECTION: Record<Stage, number> = { general: 5, domain: 8 };
export const totalFor = (stage: Stage) => PER_SECTION[stage] * STAGE_SECTIONS[stage].length;
/** Hard time limit per stage (seconds). The clock keeps running while the tab is closed. */
export const DURATION_S: Record<Stage, number> = { general: 25 * 60, domain: 12 * 60 };
/** Answers that arrive this long after the deadline still count (network delay). */
export const GRACE_MS = 5000;
export { SECTION_LABEL };

const A = 1.2; // discrimination
const C = 0.25; // guessing
const GRID = Array.from({ length: 61 }, (_, i) => -3 + i * 0.1);

const itemB = (it: AptitudeItem) => (it.difficulty - 3) * 0.9;
const pCorrect = (theta: number, b: number) => C + (1 - C) / (1 + Math.exp(-A * (theta - b)));

// ---------------------------------------------------------------- role routing (stage 2)

const SOFTWARE = /software|developer|\bsde\b|programmer|full.?stack|front.?end|back.?end|web|app develop|mobile|devops|cloud|data (scien|engineer)|machine learning|\bml\b|\bai\b|\bqa\b|tester|testing|cyber|security|it support|system admin|database|\bsql\b|coder|technical support/i;
const CORE = /mechanical|civil|electrical|electronics|\bece\b|\beee\b|vlsi|embedded|hardware|design engineer|production|manufactur|site engineer|core engineer|instrumentation|automobile|automotive|chemical|structural|power plant|maintenance engineer|quality engineer|graduate engineer trainee|\bget\b/i;
const FINANCE = /financ|account|audit|bank|\btax|\bca\b|chartered|investment|equity|credit|treasury|insurance|actuar|\bcfa\b|wealth|stock|fintech analyst|payroll/i;
const PEOPLE = /\bhr\b|human resource|recruit|talent|content|writer|journalis|editor|media|communicat|\bpr\b|public relation|teach|trainer|social media|copywrit|customer (support|success|service)|counsel|design(er)?$|ux|ui designer|graphic/i;
const BUSINESS = /sales|marketing|business|consult|operations|product manager|management trainee|analyst|supply|logistic|retail|brand|strategy|entrepreneur|account manager|growth|e-?commerce|procurement/i;
const CS_BRANCH = /^(cse|it|cs|computer|ai|aiml|ai & ml|ds|data|information|bca|mca|software)/i;

/**
 * Pick the stage 2 track from the target role first (what they want to do), then from their stream and branch.
 * Engineers aiming at sales go to business; a commerce graduate aiming at software goes to software.
 */
export function routeTrack(targetRole: string, stream: Stream | "", branch: string): Track {
  const role = targetRole.trim();
  if (role) {
    if (SOFTWARE.test(role)) return "software";
    if (CORE.test(role)) return "core";
    if (FINANCE.test(role)) return "finance";
    if (PEOPLE.test(role)) return "people";
    if (BUSINESS.test(role)) {
      // "Data analyst" / "business analyst" from a CS background is closer to software.
      if (/analyst/i.test(role) && /data/i.test(role) && (stream === "engineering" || CS_BRANCH.test(branch))) return "software";
      return "business";
    }
  }
  switch (stream) {
    case "engineering":
      return CS_BRANCH.test(branch.trim()) || !branch ? "software" : "core";
    case "commerce":
      return "finance";
    case "arts":
      return "people";
    case "science":
      return /computer|data|statistic|math|it\b/i.test(branch) ? "software" : "business";
    default:
      return "business";
  }
}

export const trackLabel = (t: Track) => TRACK_LABEL[t];

// ---------------------------------------------------------------- engine

/** Starting ability guess: a final-year fresher aiming at a service company starts lower than an intern aiming at a product company. */
export function priorFor(level: ExperienceLevel, company: CompanyType): number {
  const base = level === "experienced" ? 0.6 : level === "intern" ? 0.3 : 0;
  const co = company === "product" ? 0.5 : company === "service" ? -0.2 : 0;
  return base + co;
}

export interface AttemptState {
  /** Missing on attempts made before the two-stage funnel (treated as "general"). */
  stage?: Stage;
  track?: Track;
  prior: number;
  results: { id: string; section: Section; correct: boolean; chosen: number; /** not reached before time ran out: scored as a miss on a medium item */ notReached?: boolean }[];
  current: { id: string; askedAt: number } | null;
  /** Hard stop (epoch ms). Missing on attempts started before the strict timer. */
  deadline?: number;
  /** Questions this student has seen in earlier attempts, oldest first (zero-repeat). */
  seen?: string[];
  /** Per-attempt seed for the option order. Missing on attempts started before 2026-12-18: options in bank order. */
  shuffle?: string;
}

const INDEX = new Map([...APTITUDE_BANK, ...DOMAIN_BANK].map((it) => [it.id, it]));
export const byId = (id: string) => INDEX.get(id);

/** EAP ability estimate for one section. */
export function estimate(prior: number, results: { id: string; correct: boolean; notReached?: boolean }[]): number {
  let num = 0;
  let den = 0;
  for (const t of GRID) {
    let w = Math.exp(-0.5 * (t - prior) ** 2);
    for (const r of results) {
      const it = byId(r.id);
      // Not reached before the deadline: a miss on a medium item (b = 0), so running out the clock never helps.
      if (!it && !(r as { notReached?: boolean }).notReached) continue;
      const p = pCorrect(t, it ? itemB(it) : 0);
      w *= r.correct ? p : 1 - p;
    }
    num += t * w;
    den += w;
  }
  return den ? num / den : prior;
}

/** θ → 0-100 readiness score (θ 0 ≈ 50, a typical campus-test pass level). */
export const toScore = (theta: number) => Math.round(100 / (1 + Math.exp(-1.2 * theta)));

const stageOf = (s: AttemptState): Stage => s.stage ?? "general";

/** Which section the next question belongs to (sections run in order). */
export function sectionAt(state: AttemptState, n: number): Section | null {
  const stage = stageOf(state);
  return STAGE_SECTIONS[stage][Math.floor(n / PER_SECTION[stage])] ?? null;
}

function poolFor(state: AttemptState, section: Section): AptitudeItem[] {
  if (section === "domain") return DOMAIN_BANK.filter((it) => it.track === state.track);
  return APTITUDE_BANK.filter((it) => it.section === section);
}

export function pickNext(state: AttemptState): AptitudeItem | null {
  const section = sectionAt(state, state.results.length);
  if (!section) return null;
  const done = state.results.filter((r) => r.section === section);
  const theta = estimate(state.prior, done);
  const asked = new Set(state.results.map((r) => r.id));
  const lastTopic = done.length ? byId(done[done.length - 1].id)?.topic : undefined;
  const all = poolFor(state, section).filter((it) => !asked.has(it.id));
  // Zero-repeat: never show a question this student has seen before. Only when the section's bank is used up,
  // reuse the ones seen longest ago (the 6 oldest), so a heavy re-taker still gets a full test.
  const seenAt = new Map((state.seen ?? []).map((id, i) => [id, i]));
  const unseen = all.filter((it) => !seenAt.has(it.id));
  const pool = unseen.length ? unseen : all.sort((x, y) => seenAt.get(x.id)! - seenAt.get(y.id)!).slice(0, 6);
  const fresh = pool.filter((it) => it.topic !== lastTopic);
  const candidates = (fresh.length ? fresh : pool).sort((x, y) => Math.abs(itemB(x) - theta) - Math.abs(itemB(y) - theta));
  // Small randomness among the two closest items, so repeat attempts are not identical.
  return candidates[Math.random() < 0.7 || candidates.length < 2 ? 0 : 1] ?? null;
}

/** What the browser may see of a question: no answer, no explanation. */
/*
 * Option order. In the bank the correct answer was B 75 times, C 70, A 52 and D 44, so always guessing B beat chance.
 * Each attempt shows every question's options in its own seeded order; the client sends the position it showed, and the
 * server turns it back into the bank index (toBank) before scoring. Responses, drafts and the review stay in bank order.
 */
/** Options that read as a fixed sequence ("Only I", "Only II", "Both", "Neither"; data sufficiency) keep their order. */
const ORDERED = /^(only (i|ii)\b|both (i and ii|follow|together)|neither( follows| is sufficient)?$|i+ alone is sufficient)/i;

function seedOf(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 1;
}

/** Bank index shown at each position for this attempt: order[shown] = bank index. */
export function optionOrder(state: AttemptState, it: AptitudeItem): number[] {
  const order = it.options.map((_, i) => i);
  if (!state.shuffle || it.options.some((o) => ORDERED.test(o.trim()))) return order;
  let h = seedOf(`${state.shuffle}:${it.id}`);
  for (let i = order.length - 1; i > 0; i--) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    h >>>= 0;
    const j = h % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
/** Position on screen → bank index (-1 = skipped stays -1). */
export const toBank = (state: AttemptState, it: AptitudeItem, shown: number) => (shown < 0 ? shown : (optionOrder(state, it)[shown] ?? -1));
/** Bank index → position on screen. */
export const toShown = (state: AttemptState, it: AptitudeItem, bank: number) => optionOrder(state, it).indexOf(bank);

export function publicQuestion(it: AptitudeItem, n: number, state: AttemptState) {
  const stage = stageOf(state);
  return {
    id: it.id,
    stage,
    section: it.section,
    sectionLabel: it.section === "domain" && state.track ? TRACK_LABEL[state.track] : SECTION_LABEL[it.section],
    sections: STAGE_SECTIONS[stage],
    perSection: PER_SECTION[stage],
    topic: it.topic,
    case: it.case ?? null,
    q: it.q,
    options: optionOrder(state, it).map((i) => it.options[i]),
    number: n + 1,
    total: totalFor(stage),
  };
}
export type PublicQuestion = ReturnType<typeof publicQuestion>;

type GeneralSection = "quant" | "logical" | "verbal" | "sjt";

/** Stage 1 weights by target: analyst and product roles lean on quant and logic; people-facing roles on verbal and judgement. */
function weights(targetRole: string, company: CompanyType, track: Track): Record<GeneralSection, number> {
  if (/analyst|data|finance|quant|account|audit/i.test(targetRole) || track === "finance") return { quant: 0.4, logical: 0.3, verbal: 0.15, sjt: 0.15 };
  if (track === "people" || /support|hr|sales|content|customer|teach/i.test(targetRole)) return { quant: 0.15, logical: 0.2, verbal: 0.35, sjt: 0.3 };
  if (track === "business") return { quant: 0.25, logical: 0.25, verbal: 0.25, sjt: 0.25 };
  if (company === "product") return { quant: 0.35, logical: 0.35, verbal: 0.15, sjt: 0.15 };
  return { quant: 0.3, logical: 0.3, verbal: 0.2, sjt: 0.2 };
}

export interface GeneralResult {
  stage: "general";
  quant: number;
  logical: number;
  verbal: number;
  sjt: number;
  overall: number;
  weak_topics: string[];
}
export interface DomainResult {
  stage: "domain";
  track: Track;
  domain: number;
  overall: number;
  weak_topics: string[];
}
export type StageResult = GeneralResult | DomainResult;

function weakTopics(state: AttemptState): string[] {
  // Missed items, easiest misses first (missing an easy one says more).
  const weak = state.results
    .filter((r) => !r.correct)
    .map((r) => byId(r.id))
    .filter((it): it is AptitudeItem => !!it)
    .sort((x, y) => x.difficulty - y.difficulty)
    .map((it) => it.topic);
  return [...new Set(weak)].slice(0, 6);
}

/** Time is up: every question not answered yet counts as a miss (unanswered), so the stage can be scored. */
export function fillNotReached(state: AttemptState) {
  const stage = stageOf(state);
  while (state.results.length < totalFor(stage)) {
    const section = sectionAt(state, state.results.length)!;
    state.results.push({ id: "not-reached", section, correct: false, chosen: -1, notReached: true });
  }
}

export const notReachedCount = (state: AttemptState) => state.results.filter((r) => r.notReached).length;

export function finalResult(state: AttemptState, targetRole: string, company: CompanyType, track: Track): StageResult {
  const sec = (s: Section) => toScore(estimate(state.prior, state.results.filter((r) => r.section === s)));
  if (stageOf(state) === "domain") {
    const domain = sec("domain");
    return { stage: "domain", track: state.track ?? track, domain, overall: domain, weak_topics: weakTopics(state) };
  }
  const score = { quant: sec("quant"), logical: sec("logical"), verbal: sec("verbal"), sjt: sec("sjt") };
  const w = weights(targetRole, company, track);
  const overall = Math.round((Object.keys(score) as GeneralSection[]).reduce((sum, s) => sum + score[s] * w[s], 0));
  return { stage: "general", ...score, overall, weak_topics: weakTopics(state) };
}

/**
 * Stage 1, stage 2 and the game round in one number. Without a game round: 55% general + 45% domain (as before).
 * With one: 45% general + 35% domain + 20% games, re-weighted over the parts taken.
 */
export function diagnosticScore(aptitude: number | null, domain: number | null, games: number | null = null): number | null {
  if (games == null) {
    if (aptitude == null) return domain;
    if (domain == null) return aptitude;
    return Math.round(0.55 * aptitude + 0.45 * domain);
  }
  if (aptitude == null && domain == null) return null; // the game round alone is not a diagnostic
  const parts = [[aptitude, 0.45], [domain, 0.35], [games, 0.2]].filter((p): p is [number, number] => p[0] != null);
  const w = parts.reduce((s, p) => s + p[1], 0);
  return Math.round(parts.reduce((s, p) => s + p[0] * p[1], 0) / w);
}

/**
 * Interview difficulty from readiness: 1 Foundation, 2 Standard, 3 Stretch.
 * Uses the diagnostic alone until there are interview scores, then leans on the interviews (they measure the real thing).
 */
export function interviewLevel(diagnostic: number | null, interviewAvg: number | null): 1 | 2 | 3 {
  const s = diagnostic == null && interviewAvg == null ? null : interviewAvg == null ? diagnostic! : diagnostic == null ? interviewAvg : 0.4 * diagnostic + 0.6 * interviewAvg;
  if (s == null) return 2;
  return s < 45 ? 1 : s > 70 ? 3 : 2;
}

/** Focus areas the interviewer and dashboard use: weak sections first, then weak topics; older areas fill the rest. */
export function focusAreas(r: StageResult, previous: string[] = []): string[] {
  const weakSections =
    r.stage === "general"
      ? (["quant", "logical", "verbal", "sjt"] as const).filter((s) => r[s] < 50).map((s) => SECTION_LABEL[s])
      : r.domain < 50
        ? [TRACK_LABEL[r.track]]
        : [];
  return [...new Set([...weakSections, ...r.weak_topics, ...previous])].slice(0, 6);
}

/** The full review shown after the test (answers + explanations): only sent once the attempt is complete. */
export function review(state: AttemptState) {
  return state.results.flatMap((r) => {
    const it = byId(r.id);
    if (!it) return [];
    return [{ id: it.id, section: it.section, topic: it.topic, case: it.case ?? null, q: it.q, options: it.options, answer: it.answer, chosen: r.chosen, correct: r.correct, explain: it.explain }];
  });
}
export type ReviewItem = ReturnType<typeof review>[number];
