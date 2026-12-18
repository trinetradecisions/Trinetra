/*
 * Weekly preparation plan, from a short questionnaire (interview date, time per day, days a week, the round that
 * worries them, and their own level in each concept) plus what TRINETRA has measured (test scores, interview average,
 * resume score). Pure rules: instant, free and the same answer every time, so it scales to any number of students.
 *
 * How it works
 * - Concepts: the dream job's must-have skills (else profile skills), the three aptitude areas, explaining projects and
 *   speaking in interviews, and coding for software roles.
 * - Each concept's level now = self rating, blended with a measured score when there is one (measured counts 60%).
 * - Gap = target − now. Time needed = gap ÷ 10 × hours per 10 points (skills take longer than aptitude practice).
 * - Time available = hours a day × days a week × weeks to the interview, minus fixed tasks (resume, tests, mock
 *   interviews). If the need is larger, every concept gets a fair share by priority and the plan says it is tight.
 * - The last week (if there are 2+) is for mock interviews and revision only: no new topics.
 * - Readiness = average over concepts of (level ÷ target, capped at 100%). The forecast adds what the planned hours
 *   should gain; the live figure adds what the ticked tasks gained, and fresh test scores move it too.
 * Safe to import in the browser (types and pure functions only).
 */

export type Level = 1 | 2 | 3 | 4;
export type Worry = "aptitude" | "technical" | "hr" | "coding" | "none";
export type Kind = "skill" | "aptitude" | "interview" | "coding";

export const LEVEL_LABEL: Record<Level, string> = { 1: "New to it", 2: "Know the basics", 3: "Can use it", 4: "Confident" };
const SELF_SCORE: Record<Level, number> = { 1: 15, 2: 40, 3: 62, 4: 82 };
export const HOURS_PER_DAY = [0.5, 1, 1.5, 2, 3, 4] as const;
export const MAX_WEEKS = 12;
export const DEFAULT_WEEKS = 6;

export interface Concept {
  id: string;
  label: string;
  kind: Kind;
  /** A must-have skill for the dream job. */
  must: boolean;
  /** A score TRINETRA measured (0-100), if any. */
  measured: number | null;
  /** How to learn it (from the dream job reading), if known. */
  how?: string;
}

export interface Answers {
  /** YYYY-MM-DD, or null for "not sure yet". */
  interviewDate: string | null;
  hoursPerDay: number;
  daysPerWeek: number;
  worry: Worry;
  levels: Record<string, Level>;
}

export interface Task {
  id: string;
  title: string;
  detail: string;
  minutes: number;
  href?: string;
  /** The concept this task builds, for readiness. */
  concept?: string;
}

export interface Week {
  n: number;
  start: string;
  end: string;
  focus: string;
  tasks: Task[];
}

export interface ConceptPlan extends Concept {
  self: Level;
  now: number;
  target: number;
  /** Minutes planned for it in total. */
  minutes: number;
  /** Expected level by the interview if the plan is followed. */
  projected: number;
}

export interface WeeklyPlan {
  /** Version: ticks are stored per version, so a rebuilt plan starts fresh. */
  v: string;
  created: string;
  interviewDate: string | null;
  weeks: Week[];
  concepts: ConceptPlan[];
  readinessNow: number;
  readinessProjected: number;
  /** Planned learning time falls short of what the gaps need. */
  tight: boolean;
  /** Hours a day that would cover every gap (when tight). */
  hoursNeeded: number;
  answers: Answers;
  target: { title: string; company: string } | null;
}

// ---------------------------------------------------------------- dates (India time, as YYYY-MM-DD)

export const istToday = (now = Date.now()) => new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);
const dayNum = (d: string) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000);
const fromDay = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => dayNum(b) - dayNum(a);
export const addDays = (d: string, n: number) => fromDay(dayNum(d) + n);
export const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

// ---------------------------------------------------------------- concepts

const ACRONYMS = new Set("sql rest gst dbms oop oops html css api aws gcp ui ux seo sem crm erp sap tds mis kyc bi ml ai nlp etl ms ca cfa hr it qa plc cad cnc gd&t ios php c++ c# .net vba spss".split(" "));
const SMALL = new Set(["and", "of", "for", "in", "on", "to", "with", "the", "a"]);
/** "power bi" → "Power BI", "sql" → "SQL", "financial statements" → "Financial statements". */
export function niceLabel(s: string) {
  return s
    .split(" ")
    .map((w, i) => (ACRONYMS.has(w) ? w.toUpperCase() : i === 0 && !SMALL.has(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ")
    .replace(/\bB\.com\b/i, "B.Com");
}

/** What to learn for, given the dream job (or profile skills) and the student's track. */
export function conceptsFor(opts: {
  skills: string[];
  learn?: { skill: string; how: string }[];
  fromDreamJob: boolean;
  software: boolean;
  quant: number | null;
  logical: number | null;
  verbal: number | null;
  interviewAvg: number | null;
}): Concept[] {
  const learn = new Map((opts.learn ?? []).map((l) => [l.skill.toLowerCase(), l.how]));
  const skills = [...new Set(opts.skills.map((s) => s.trim().toLowerCase()).filter(Boolean))].slice(0, opts.fromDreamJob ? 8 : 6);
  return [
    ...skills.map((s) => ({ id: `skill:${s}`.slice(0, 60), label: niceLabel(s), kind: "skill" as const, must: opts.fromDreamJob, measured: null, how: learn.get(s) })),
    ...(opts.software ? [{ id: "coding", label: "Coding problems", kind: "coding" as const, must: true, measured: null }] : []),
    { id: "apt:quant", label: "Quantitative aptitude", kind: "aptitude", must: false, measured: opts.quant },
    { id: "apt:logical", label: "Logical reasoning", kind: "aptitude", must: false, measured: opts.logical },
    { id: "apt:verbal", label: "Verbal English", kind: "aptitude", must: false, measured: opts.verbal },
    { id: "iv:projects", label: "Explaining your projects", kind: "interview", must: true, measured: null },
    { id: "iv:speaking", label: "Speaking confidently in interviews", kind: "interview", must: true, measured: opts.interviewAvg },
  ];
}

const HOURS_PER_10: Record<Kind, number> = { skill: 2.5, coding: 2, aptitude: 1.5, interview: 1 };
const TARGET: Record<Kind, number> = { skill: 70, coding: 65, aptitude: 65, interview: 70 };
const WORRY_KIND: Record<Worry, Kind | null> = { aptitude: "aptitude", technical: "skill", hr: "interview", coding: "coding", none: null };

const gainFor = (c: { kind: Kind }, minutes: number) => (minutes / 60 / HOURS_PER_10[c.kind]) * 10;
const readiness = (list: { now: number; target: number; must: boolean }[]) => {
  if (!list.length) return 0;
  let w = 0;
  let s = 0;
  for (const c of list) {
    const wt = c.must ? 1.2 : 1;
    w += wt;
    s += wt * Math.min(1, c.now / c.target);
  }
  return Math.round((s / w) * 100);
};

// ---------------------------------------------------------------- tasks

function learnTask(c: ConceptPlan, minutes: number, days: number, cont: boolean): Omit<Task, "id"> {
  const perDay = Math.max(10, Math.round(minutes / days / 5) * 5);
  const daily = `About ${perDay} min a day.`;
  switch (c.kind) {
    case "aptitude":
      return {
        title: `Practise ${c.label.toLowerCase()}`,
        detail: `${daily} 15-20 timed questions, then go through every one you got wrong. Free: IndiaBix, PrepInsta's free sets, or retake the TRINETRA test.`,
        minutes,
        href: "/aptitude",
        concept: c.id,
      };
    case "coding":
      return {
        title: cont ? "Keep solving coding problems" : "Solve coding problems",
        detail: `${daily} One or two easy problems (arrays, strings, loops) on GeeksforGeeks or LeetCode, written without help, then say the approach aloud.`,
        minutes,
        concept: c.id,
      };
    case "interview":
      return c.id === "iv:projects"
        ? {
            title: "Practise explaining your projects",
            detail: `${daily} For each project write a 60-second story: the problem, your exact part, one hard bit, the result. Say it aloud until it flows.`,
            minutes,
            href: "/profile",
            concept: c.id,
          }
        : {
            title: "Speak your answers aloud",
            detail: `${daily} Answer "tell me about yourself", "why this role" and one strength out loud. Record on your phone, listen once, try again shorter.`,
            minutes,
            concept: c.id,
          };
    default:
      return {
        title: `${cont ? "Keep learning" : "Learn"} ${c.label}`,
        detail: `${daily} ${c.how ?? `A free course (NPTEL, Microsoft Learn, freeCodeCamp, YouTube), then use ${c.label} in a small piece of work you can show.`}${cont ? " Finish with something you can put on your resume." : ""}`,
        minutes,
        href: "/dream-job",
        concept: c.id,
      };
  }
}

// ---------------------------------------------------------------- the plan

export function buildWeeklyPlan(input: {
  concepts: Concept[];
  answers: Answers;
  today: string;
  resumeScore: number | null;
  testsTaken: { aptitude: boolean; domain: boolean; games: boolean };
  forDream: boolean;
  target: { title: string; company: string } | null;
}): WeeklyPlan {
  const a = input.answers;
  const today = input.today;
  const days = a.interviewDate ? Math.max(1, daysBetween(today, a.interviewDate)) : DEFAULT_WEEKS * 7;
  const W = Math.min(MAX_WEEKS, Math.max(1, Math.ceil(days / 7)));
  const weekMinutes = Math.round(a.hoursPerDay * 60 * a.daysPerWeek);
  const ivHref = input.forDream ? "/interview?for=dream" : "/interview";
  const role = input.target?.title ?? "your target role";

  // Concepts with their gap and priority.
  const worryKind = WORRY_KIND[a.worry];
  const cs: ConceptPlan[] = input.concepts.map((c) => {
    const self = a.levels[c.id] ?? 2;
    const sc = SELF_SCORE[self];
    const now = Math.round(c.measured != null ? 0.6 * c.measured + 0.4 * sc : sc);
    const target = c.kind === "skill" && !c.must ? 60 : TARGET[c.kind];
    return { ...c, self, now, target, minutes: 0, projected: now };
  });
  const need = (c: ConceptPlan) => (Math.max(0, c.target - c.now) / 10) * HOURS_PER_10[c.kind] * 60;
  const weight = (c: ConceptPlan) => Math.max(0, c.target - c.now) * (c.must ? 1.2 : 1) * (c.kind === worryKind || (worryKind === "skill" && c.kind === "coding") ? 1.3 : 1);

  // Fixed tasks.
  const weeks: Week[] = Array.from({ length: W }, (_, i) => {
    const start = addDays(today, i * 7);
    const end = a.interviewDate && i === W - 1 ? a.interviewDate : addDays(start, 6);
    return { n: i + 1, start, end, focus: "", tasks: [] };
  });
  const fixed = (w: Week, t: Omit<Task, "id">, key: string) => w.tasks.push({ id: `${w.n}-${key}`, ...t });
  const first = weeks[0];
  const last = weeks[W - 1];
  const learning = W >= 2 ? weeks.slice(0, -1) : weeks;

  const missing = [!input.testsTaken.aptitude && "general aptitude", !input.testsTaken.domain && "domain", !input.testsTaken.games && "game round"].filter(Boolean);
  if (missing.length)
    fixed(first, { title: "Take the tests you haven't", detail: `The ${missing.join(", ")} test${missing.length > 1 ? "s" : ""}: they show where you really stand and sharpen this plan.`, minutes: 15 * missing.length, href: "/aptitude" }, "tests");
  if (input.resumeScore == null || input.resumeScore < 70)
    fixed(
      first,
      {
        title: input.resumeScore == null ? `Check your resume for ${role}` : `Fix your resume (now ${input.resumeScore})`,
        detail: "Run the check, then make the fixes in the order it gives. Aim for 70+.",
        minutes: 60,
        href: input.forDream ? "/resume-check?for=dream" : "/resume-check",
      },
      "resume",
    );
  for (const w of weeks) {
    const isLast = w === last && W >= 2;
    if (W <= 2 || w.n >= 2)
      fixed(w, { title: isLast ? "Two full mock interviews" : "Mock interview with Emma", detail: isLast ? "One early in the week, one two days before the interview. Read each report and fix one thing." : "15 minutes, then read the report and note one thing to fix this week.", minutes: isLast ? 60 : 30, href: ivHref }, "mock");
  }
  if (W >= 4) fixed(weeks[Math.floor(W / 2)], { title: "Retake the aptitude test", detail: "See how far your practice has moved your score.", minutes: 20, href: "/aptitude" }, "retest");
  if (W >= 2) {
    fixed(last, { title: "Revise, don't learn new topics", detail: "Go over your notes on your weakest concepts, redo questions you got wrong, and sleep well before the day.", minutes: Math.min(180, Math.max(30, Math.round(weekMinutes * 0.4))) }, "revise");
    if (input.target?.company) fixed(last, { title: `Read up on ${input.target.company}`, detail: "What they do, recent news, and one reason you want to work there. Interviewers almost always ask.", minutes: 30 }, "company");
  }

  // Learning time per week, after fixed tasks.
  const fixedMin = (w: Week) => w.tasks.reduce((s, t) => s + t.minutes, 0);
  const budget = new Map(learning.map((w) => [w.n, Math.max(0, weekMinutes - fixedMin(w))]));
  const totalBudget = [...budget.values()].reduce((s, v) => s + v, 0);
  const totalNeed = cs.reduce((s, c) => s + need(c), 0);
  const tight = totalNeed > totalBudget * 1.02;
  const learnDays = learning.length * a.daysPerWeek || 1;
  const hoursNeeded = Math.ceil(((totalNeed + learning.reduce((s, w) => s + fixedMin(w), 0)) / learnDays / 60) * 2) / 2;

  // Each concept's time: all it needs. When time is short: a share by priority, no concept over 35% of the time;
  // shares under an hour are dropped (a sliver teaches nothing) and their time goes to the top priorities.
  if (!tight) for (const c of cs) c.minutes = Math.round(need(c));
  else {
    const byWeight = [...cs].filter((c) => need(c) > 0).sort((x, y) => weight(y) - weight(x));
    const cap = totalBudget * 0.35;
    let active = byWeight;
    for (let round = 0; round < 4; round++) {
      const tw = active.reduce((s, c) => s + weight(c), 0) || 1;
      for (const c of cs) c.minutes = 0;
      for (const c of active) c.minutes = Math.min(need(c), cap, (totalBudget * weight(c)) / tw);
      const keep = active.filter((c) => c.minutes >= Math.min(60, need(c)));
      if (keep.length === active.length) break;
      active = keep;
    }
    let spare = totalBudget - cs.reduce((s, c) => s + c.minutes, 0);
    for (const c of active) {
      const add = Math.min(spare, need(c) - c.minutes, cap - c.minutes);
      if (add > 0) {
        c.minutes += add;
        spare -= add;
      }
    }
    for (const c of cs) c.minutes = Math.round(c.minutes);
  }

  // Schedule: aptitude and speaking practice every week (steady practice works best); skills one after another.
  const steady = cs.filter((c) => c.minutes > 0 && (c.kind === "aptitude" || c.id === "iv:speaking"));
  const queue = cs.filter((c) => c.minutes > 0 && !steady.includes(c)).sort((x, y) => weight(y) - weight(x));
  const left = new Map(queue.map((c) => [c.id, c.minutes]));
  const started = new Set<string>();
  // With time to spare, spread the skills evenly instead of front-loading the first weeks.
  const queueTotal = queue.reduce((s, c) => s + c.minutes, 0);
  const evenCap = tight ? Infinity : Math.ceil((queueTotal / learning.length) * 1.15);
  for (const w of learning) {
    let room = budget.get(w.n) ?? 0;
    for (const c of steady) {
      const m = Math.min(room, Math.round(c.minutes / learning.length));
      if (m >= 10) {
        w.tasks.push({ id: `${w.n}-${c.id}`, ...learnTask(c, m, a.daysPerWeek, w.n > 1) });
        room -= m;
      }
    }
    room = Math.min(room, evenCap);
    for (const c of queue) {
      if (room < 30) break;
      const rest = left.get(c.id) ?? 0;
      if (rest < 10) continue;
      // Don't leave a sliver for next week: finish it now if under half an hour remains.
      const m = rest - room < 30 ? rest : Math.min(room, rest);
      w.tasks.push({ id: `${w.n}-${c.id}`, ...learnTask(c, m, a.daysPerWeek, started.has(c.id)) });
      started.add(c.id);
      left.set(c.id, rest - m);
      room -= m;
    }
  }
  // Whatever did not fit (rounding) is dropped from the count so the forecast stays honest.
  for (const c of queue) c.minutes -= Math.max(0, left.get(c.id) ?? 0);

  // Focus line per week.
  for (const w of weeks) {
    const named = w.tasks.filter((t) => t.concept && !t.concept.startsWith("apt:") && t.concept !== "iv:speaking").map((t) => cs.find((c) => c.id === t.concept)!.label);
    w.focus =
      W >= 2 && w === last
        ? "Mock interviews and revision"
        : w.n === 1 && w.tasks.some((t) => t.id.endsWith("-resume") || t.id.endsWith("-tests"))
          ? `Get set up${named.length ? `, start ${named.slice(0, 2).join(" and ")}` : ""}`
          : named.length
            ? named.slice(0, 3).join(", ")
            : "Practice and mock interviews";
    w.tasks.sort((x, y) => (x.href === ivHref ? 1 : 0) - (y.href === ivHref ? 1 : 0));
  }

  for (const c of cs) c.projected = Math.round(Math.min(c.target, c.now + gainFor(c, c.minutes)));
  return {
    v: Date.now().toString(36),
    created: today,
    interviewDate: a.interviewDate,
    weeks,
    concepts: cs,
    readinessNow: readiness(cs),
    readinessProjected: readiness(cs.map((c) => ({ ...c, now: c.projected }))),
    tight,
    hoursNeeded,
    answers: a,
    target: input.target,
  };
}

// ---------------------------------------------------------------- live progress

export interface WeeklyProgress {
  week: Week | null;
  weekIndex: number;
  daysLeft: number | null;
  readinessLive: number;
  doneMinutes: number;
  plannedMinutes: number;
  expectedMinutes: number;
  pace: "ahead" | "on track" | "behind" | "not started" | "finished";
  concepts: (ConceptPlan & { live: number })[];
}

/** Where the student is today: this week, readiness from ticked tasks and fresh scores, and pace. */
export function weeklyProgress(p: WeeklyPlan, ticked: Set<string>, today: string, measured: Record<string, number | null>): WeeklyProgress {
  const key = (t: Task) => `wk:${p.v}:${t.id}`;
  const idx = Math.floor(daysBetween(p.created, today) / 7);
  const finished = idx >= p.weeks.length || (p.interviewDate != null && daysBetween(today, p.interviewDate) < 0);
  const week = finished ? null : (p.weeks[Math.max(0, idx)] ?? null);
  const all = p.weeks.flatMap((w) => w.tasks);
  const plannedMinutes = all.reduce((s, t) => s + t.minutes, 0);
  const doneMinutes = all.filter((t) => ticked.has(key(t))).reduce((s, t) => s + t.minutes, 0);
  let expectedMinutes = 0;
  for (const w of p.weeks) {
    const span = Math.max(1, daysBetween(w.start, w.end) + 1);
    const frac = Math.min(1, Math.max(0, (daysBetween(w.start, today) + 1) / span));
    expectedMinutes += frac * w.tasks.reduce((s, t) => s + t.minutes, 0);
  }
  const concepts = p.concepts.map((c) => {
    const doneFor = all.filter((t) => t.concept === c.id && ticked.has(key(t))).reduce((s, t) => s + t.minutes, 0);
    // A newer measured score replaces the blended starting point.
    const m = measured[c.id];
    const base = m != null && m !== c.measured ? Math.round(0.6 * m + 0.4 * SELF_SCORE[c.self]) : c.now;
    return { ...c, live: Math.round(Math.min(100, base + gainFor(c, doneFor))) };
  });
  const ratio = expectedMinutes ? doneMinutes / expectedMinutes : 1;
  return {
    week,
    weekIndex: Math.min(p.weeks.length, Math.max(1, idx + 1)),
    daysLeft: p.interviewDate ? daysBetween(today, p.interviewDate) : null,
    readinessLive: readiness(concepts.map((c) => ({ ...c, now: c.live }))),
    doneMinutes,
    plannedMinutes,
    expectedMinutes: Math.round(expectedMinutes),
    pace: finished ? "finished" : doneMinutes === 0 ? "not started" : ratio >= 1.15 ? "ahead" : ratio >= 0.8 ? "on track" : "behind",
    concepts,
  };
}

/** Clean answers from the browser against the concept list. */
export function cleanAnswers(raw: unknown, concepts: Concept[], today: string): Answers | null {
  const r = (raw ?? {}) as Partial<Answers>;
  const date = typeof r.interviewDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.interviewDate) ? r.interviewDate : null;
  const gap = date ? daysBetween(today, date) : null;
  if (date && (gap == null || gap < 1 || gap > 180)) return null;
  const hours = HOURS_PER_DAY.includes(r.hoursPerDay as (typeof HOURS_PER_DAY)[number]) ? (r.hoursPerDay as number) : null;
  const daysPerWeek = Number.isInteger(r.daysPerWeek) && (r.daysPerWeek as number) >= 3 && (r.daysPerWeek as number) <= 7 ? (r.daysPerWeek as number) : null;
  if (hours == null || daysPerWeek == null) return null;
  const worry: Worry = (["aptitude", "technical", "hr", "coding", "none"] as const).includes(r.worry as Worry) ? (r.worry as Worry) : "none";
  const levels: Record<string, Level> = {};
  const given = (r.levels ?? {}) as Record<string, unknown>;
  for (const c of concepts) {
    const v = given[c.id];
    levels[c.id] = v === 1 || v === 2 || v === 3 || v === 4 ? v : 2;
  }
  return { interviewDate: date, hoursPerDay: hours, daysPerWeek, worry, levels };
}
