import "server-only";
import { routeTrack } from "./aptitude";
import {
  LEVEL_LABEL,
  STREAM_LABEL,
  TRACK_LABEL,
  TRACKS,
  type ExperienceRow,
  type ProfileRow,
  type ReadinessRow,
  type ReviewData,
  type ReviewPriority,
  type Stream,
  type Track,
} from "./db";
import { generateJson } from "./llm";

/*
 * "Your review": after the diagnostic, an honest read of the student's profile and results:
 * what they are good at, what to work on (with concrete remedies), roles that suit them and a 4-week plan.
 *
 * Gemini writes it from FACTS ONLY (profile, degrees, experiences, every score, weak topics, interview reports).
 * If the AI is unavailable, a rule-based review is built from the same facts, so the page never comes up empty.
 */

export interface ReviewInterview {
  overall: number;
  weak_areas: string[];
  created_at: string;
  report?: { verdict?: string; summary?: string; top_fixes?: string[]; content?: number; structure?: number; communication?: number } | null;
}

export interface ReviewInput {
  profile: ProfileRow | null;
  experiences: ExperienceRow[];
  readiness: ReadinessRow | null;
  /** Weak topics from the latest completed attempt of each stage. */
  weakTopics: { general: string[]; domain: string[] };
  interviews: ReviewInterview[];
}

/** Fingerprint of the inputs: when it changes, the saved review is out of date. */
export function reviewBasis(i: ReviewInput) {
  return [i.profile?.updated_at ?? "", i.readiness?.updated_at ?? "", i.experiences.length, i.interviews.length].join("|");
}

const trackOf = (i: ReviewInput): Track =>
  (i.readiness?.track || routeTrack(i.profile?.target_role ?? "", i.profile?.stream ?? "", i.profile?.branch ?? "")) as Track;

// ───────────────────────────── facts for the model

function factsText(i: ReviewInput) {
  const p = i.profile;
  const r = i.readiness;
  const track = trackOf(i);
  const edu = Array.isArray(p?.education) ? p.education : [];
  const lines = [
    `Name: ${p?.full_name || "(not given)"}`,
    `Current / highest degree: ${[p?.degree, p?.branch].filter(Boolean).join(" ") || "(not given)"}${p?.stream ? ` (${STREAM_LABEL[p.stream as Stream] ?? p.stream})` : ""}${p?.college ? `, ${p.college}` : ""}${p?.grad_year ? `, ${p.grad_year}` : ""}${p?.cgpa ? `, CGPA/score ${p.cgpa}` : ", no CGPA given"}`,
    edu.length ? `Earlier degrees: ${edu.map((e) => [[e.degree, e.branch].filter(Boolean).join(" "), e.college, e.year, e.score && `score ${e.score}`].filter(Boolean).join(", ")).join("; ")}` : "",
    `Target role: ${p?.target_role || "(not set)"}; routed domain track: ${TRACK_LABEL[track]}; company type: ${p?.company_type ?? "any"}; experience level: ${p?.experience_level ?? "fresher"}`,
    `Skills listed (${p?.skills.length ?? 0}): ${(p?.skills ?? []).join(", ") || "none"}`,
    p?.domains.length ? `Domains: ${p.domains.join(", ")}` : "",
    p?.coding_score ? `Other test scores: ${p.coding_score}` : "",
    p?.summary ? `Profile summary: ${p.summary.slice(0, 800)}` : "",
    `Experiences (${i.experiences.length}):`,
    ...i.experiences.slice(0, 12).map(
      (x) =>
        `- [${x.kind}] ${x.title}${x.org ? ` at ${x.org}` : ""}${x.period ? ` (${x.period})` : ""}: ${x.summary.slice(0, 300)}${x.role ? ` | Their part: ${x.role.slice(0, 300)}` : " | Their part: (not stated)"}${x.tech.length ? ` | Tools: ${x.tech.join(", ")}` : ""}`,
    ),
    "",
    "Diagnostic scores (0-100; ~50 is a typical campus pass level):",
    r
      ? `Quant ${r.quant ?? "not taken"}, Logical ${r.logical ?? "not taken"}, Verbal ${r.verbal ?? "not taken"}, Situational judgement ${r.sjt ?? "not taken"}, General aptitude overall ${r.aptitude ?? "not taken"}, Domain (${TRACK_LABEL[track]}) ${r.domain ?? "not taken"}, Game round (puzzle games) ${r.games ?? "not taken"}, Combined diagnostic ${r.diagnostic ?? "n/a"}, Interview average ${r.interview_avg ?? "no interviews"}, Interview level ${LEVEL_LABEL[r.interview_level]}`
      : "No tests taken yet.",
    i.weakTopics.general.length ? `Weak topics in general aptitude: ${i.weakTopics.general.join(", ")}` : "",
    i.weakTopics.domain.length ? `Weak topics in the domain test: ${i.weakTopics.domain.join(", ")}` : "",
    "",
    `Mock interviews (${i.interviews.length}, newest first; judge the student mainly on the newest, older ones show the trend):`,
    ...i.interviews.slice(0, 3).map((v) => {
      const rp = v.report ?? {};
      return `- Score ${v.overall}/100${rp.verdict ? ` (${rp.verdict})` : ""}${rp.content != null ? `; content ${rp.content}/10, structure ${rp.structure}/10, communication ${rp.communication}/10` : ""}${rp.summary ? `; summary: ${rp.summary.slice(0, 300)}` : ""}${rp.top_fixes?.length ? `; fixes: ${rp.top_fixes.join("; ")}` : ""}${v.weak_areas.length ? `; weak areas: ${v.weak_areas.join(", ")}` : ""}`;
    }),
  ];
  return lines.filter((l) => l !== "").join("\n");
}

const RULES = `You are a senior campus-placement mentor in India reviewing ONE graduate's readiness. They can be from any stream (engineering, business, commerce, arts, science).
Write an HONEST review: specific, evidence-based, kind but not flattering. If something is weak, say so plainly and say how to fix it.
Rules:
- Use only the FACTS given. Never invent projects, scores, companies or achievements. When you cite a score, use the exact number.
- If a test or interview was not taken, say the review is less certain there and recommend taking it; do not guess a score.
- "verdict.readiness": "Ready" (diagnostic ≥ 70 and solid profile), "Almost ready" (45-70 or a clear gap), "Needs work" (< 45 or major gaps). "headline": one plain sentence. "summary": 3-4 sentences, the honest big picture.
- "profile_review": rate exactly these areas 1-5 with one or two specific sentences each: "Academics", "Skills", "Projects & experience", "Resume evidence" (are outcomes quantified, is THEIR part clear), "Role fit" (does the profile match the target role).
- "strengths": 2-4 real strengths, each with the evidence (a score, a project, an experience).
- "improve": 3-5 items, most important first. Each: "why" (the evidence), "priority" high|medium|low, "remedies": 2-4 concrete actions a student can start this week (practice method, number of questions per day, what to build or rewrite, which free resources such as IndiaBix, GeeksforGeeks, NPTEL or Khan Academy when relevant), "time": a realistic estimate like "2 weeks, 45 min a day".
- "roles": 3-4 roles that genuinely suit this person, including their target role if it is reasonable (mark it "is_target": true). Each: "track" one of software|core|business|finance|people, "fit" 0-100 (honest; use the scores), "why", "gap" (what stands between them and that role). Prefer entry-level roles Indian campus recruiters actually hire for.
- "plan": exactly 4 weeks ("Week 1".."Week 4"), each with a "focus" and 2-4 short tasks, built from the improve list.
- "based_on": short phrases listing what you used, e.g. "Stage 1 aptitude (score 62)", "2 mock interviews", "Resume: 3 projects".
- Simple, clear Indian English. No markdown, no emojis.`;

const REVIEW_SCHEMA = {
  type: "object",
  properties: {
    verdict: {
      type: "object",
      properties: {
        readiness: { type: "string", enum: ["Ready", "Almost ready", "Needs work"] },
        headline: { type: "string" },
        summary: { type: "string" },
      },
      required: ["readiness", "headline", "summary"],
    },
    profile_review: {
      type: "array",
      items: { type: "object", properties: { area: { type: "string" }, rating: { type: "integer" }, comment: { type: "string" } }, required: ["area", "rating", "comment"] },
    },
    strengths: {
      type: "array",
      items: { type: "object", properties: { title: { type: "string" }, evidence: { type: "string" } }, required: ["title", "evidence"] },
    },
    improve: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          why: { type: "string" },
          priority: { type: "string", enum: ["high", "medium", "low"] },
          remedies: { type: "array", items: { type: "string" } },
          time: { type: "string" },
        },
        required: ["title", "why", "priority", "remedies", "time"],
      },
    },
    roles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          role: { type: "string" },
          track: { type: "string", enum: [...TRACKS] },
          fit: { type: "integer" },
          why: { type: "string" },
          gap: { type: "string" },
          is_target: { type: "boolean" },
        },
        required: ["role", "track", "fit", "why", "gap", "is_target"],
      },
    },
    plan: {
      type: "array",
      items: {
        type: "object",
        properties: { week: { type: "string" }, focus: { type: "string" }, tasks: { type: "array", items: { type: "string" } } },
        required: ["week", "focus", "tasks"],
      },
    },
    based_on: { type: "array", items: { type: "string" } },
  },
  required: ["verdict", "profile_review", "strengths", "improve", "roles", "plan", "based_on"],
};

// ───────────────────────────── normalise model output

const s = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const arr = (v: unknown) => (Array.isArray(v) ? v : []);
const clamp = (n: unknown, lo: number, hi: number, d: number) => (typeof n === "number" && Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : d);
const PRIORITIES: ReviewPriority[] = ["high", "medium", "low"];

export function normaliseReview(raw: unknown, fallbackTrack: Track): ReviewData {
  const r = (raw ?? {}) as Record<string, unknown>;
  const v = (r.verdict ?? {}) as Record<string, unknown>;
  const readiness = (["Ready", "Almost ready", "Needs work"] as const).find((x) => x === v.readiness) ?? "Almost ready";
  return {
    verdict: { readiness, headline: s(v.headline, 200), summary: s(v.summary, 1200) },
    profile_review: arr(r.profile_review)
      .map((x) => {
        const o = (x ?? {}) as Record<string, unknown>;
        return { area: s(o.area, 40), rating: clamp(o.rating, 1, 5, 3), comment: s(o.comment, 500) };
      })
      .filter((x) => x.area)
      .slice(0, 6),
    strengths: arr(r.strengths)
      .map((x) => {
        const o = (x ?? {}) as Record<string, unknown>;
        return { title: s(o.title, 100), evidence: s(o.evidence, 400) };
      })
      .filter((x) => x.title)
      .slice(0, 5),
    improve: arr(r.improve)
      .map((x) => {
        const o = (x ?? {}) as Record<string, unknown>;
        return {
          title: s(o.title, 100),
          why: s(o.why, 400),
          priority: PRIORITIES.includes(o.priority as ReviewPriority) ? (o.priority as ReviewPriority) : "medium",
          remedies: arr(o.remedies).map((t) => s(t, 300)).filter(Boolean).slice(0, 5),
          time: s(o.time, 60),
        };
      })
      .filter((x) => x.title)
      .slice(0, 6),
    roles: arr(r.roles)
      .map((x) => {
        const o = (x ?? {}) as Record<string, unknown>;
        return {
          role: s(o.role, 80),
          track: TRACKS.includes(o.track as Track) ? (o.track as Track) : fallbackTrack,
          fit: clamp(o.fit, 0, 100, 50),
          why: s(o.why, 400),
          gap: s(o.gap, 400),
          is_target: o.is_target === true,
        };
      })
      .filter((x) => x.role)
      .sort((a, b) => b.fit - a.fit)
      .slice(0, 5),
    plan: arr(r.plan)
      .map((x) => {
        const o = (x ?? {}) as Record<string, unknown>;
        return { week: s(o.week, 20), focus: s(o.focus, 120), tasks: arr(o.tasks).map((t) => s(t, 200)).filter(Boolean).slice(0, 5) };
      })
      .filter((x) => x.week && x.focus)
      .slice(0, 6),
    based_on: arr(r.based_on).map((t) => s(t, 80)).filter(Boolean).slice(0, 8),
  };
}

// ───────────────────────────── rule-based fallback

const SECTION_REMEDY: Record<"quant" | "logical" | "verbal" | "sjt", { title: string; remedies: string[]; time: string }> = {
  quant: {
    title: "Quantitative aptitude",
    remedies: [
      "Revise the core formulas: percentages, ratio, profit and loss, time and work, simple and compound interest.",
      "Do 20 timed questions a day on your weakest topic and write down why each wrong answer was wrong.",
      "Learn the fraction-to-percentage table (1/8 = 12.5% and so on) to speed up calculations.",
    ],
    time: "3 weeks, 45 min a day",
  },
  logical: {
    title: "Logical reasoning",
    remedies: [
      "Practise one pattern type a day: series, coding-decoding, blood relations, syllogisms, seating.",
      "Draw a diagram for every arrangement or relation question before choosing an answer.",
      "Take a 15-question timed set every third day and track your accuracy.",
    ],
    time: "3 weeks, 30 min a day",
  },
  verbal: {
    title: "Verbal ability",
    remedies: [
      "Read one editorial a day and summarise it in three sentences.",
      "Revise grammar rules that tests check most: subject-verb agreement, tenses, prepositions, articles.",
      "Do 15 error-spotting or sentence-improvement questions a day.",
    ],
    time: "4 weeks, 30 min a day",
  },
  sjt: {
    title: "Situational judgement",
    remedies: [
      "For each workplace scenario ask: what does the employer need, who is affected, what can I own right now?",
      "Prefer answers that take ownership, involve the right person early and stay honest.",
      "Prepare four CAR/STAR stories: a conflict, a mistake you owned, a tight deadline, leading without authority.",
    ],
    time: "1 week, 30 min a day",
  },
};

const DOMAIN_REMEDY: Record<Track, string[]> = {
  software: [
    "Revise data structures (arrays, strings, hashing, stacks, trees) and solve two easy-medium problems a day.",
    "DBMS and SQL: joins, normalisation, indexes; write ten queries on a sample database.",
    "Operating systems and networks: processes vs threads, scheduling, deadlock, TCP/IP, HTTP.",
  ],
  core: [
    "Revise your branch fundamentals from first-year and core subjects using NPTEL lecture notes.",
    "Solve ten numerical problems a day from previous GATE or PSU papers in your weakest subject.",
    "Prepare to explain one project end to end: the problem, your calculations, results and what you would change.",
  ],
  business: [
    "Practise simple business maths: margins, growth rates, conversion funnels, break-even.",
    "Read one company case a week and write a one-page note: problem, options, recommendation.",
    "Prepare examples of selling an idea, handling a customer and using data to decide.",
  ],
  finance: [
    "Revise accounting basics: journal entries, depreciation, the three financial statements and how they link.",
    "Learn the key ratios (current ratio, ROE, debt-to-equity, margins) and calculate them for one listed company.",
    "Brush up GST basics, time value of money and simple valuation.",
  ],
  people: [
    "Revise HR basics: recruitment funnel, onboarding, key HR metrics such as attrition and time to hire.",
    "Write one short piece a week (a post, an internal announcement) and edit it to half the length.",
    "Prepare examples of handling conflict, keeping information confidential and communicating bad news.",
  ],
};

const ROLES_BY_TRACK: Record<Track, string[]> = {
  software: ["Software developer", "Data analyst", "QA engineer"],
  core: ["Graduate engineer trainee", "Design engineer", "Production / quality engineer"],
  business: ["Business analyst", "Operations analyst", "Business development executive", "Management trainee"],
  finance: ["Financial analyst", "Audit associate", "Credit analyst"],
  people: ["HR executive", "Recruiter", "Content and communications executive"],
};

const STREAM_TRACKS: Record<string, Track[]> = {
  engineering: ["software", "core", "business"],
  business: ["business", "finance", "people"],
  commerce: ["finance", "business"],
  arts: ["people", "business"],
  science: ["software", "business"],
};

export function ruleReview(i: ReviewInput): ReviewData {
  const p = i.profile;
  const r = i.readiness;
  const track = trackOf(i);
  const sections = (["quant", "logical", "verbal", "sjt"] as const).map((k) => ({ k, v: r?.[k] ?? null }));
  const taken = sections.filter((x) => x.v != null);
  const diag = r?.diagnostic ?? r?.aptitude ?? null;

  const strengths = [
    ...taken.filter((x) => x.v! >= 60).map((x) => ({ title: SECTION_REMEDY[x.k].title, evidence: `You scored ${x.v} in ${SECTION_REMEDY[x.k].title.toLowerCase()}, above the typical campus pass level.` })),
    ...(r?.domain != null && r.domain >= 60 ? [{ title: `${TRACK_LABEL[track]} knowledge`, evidence: `Your domain test score is ${r.domain}.` }] : []),
    ...(i.experiences.some((x) => x.kind === "job" || x.kind === "internship")
      ? [{ title: "Real work experience", evidence: `Your profile lists ${i.experiences.filter((x) => x.kind === "job" || x.kind === "internship").length} job or internship role(s), which most freshers do not have.` }]
      : []),
  ].slice(0, 4);

  const improve: ReviewData["improve"] = [
    ...taken
      .filter((x) => x.v! < 60)
      .sort((a, b) => a.v! - b.v!)
      .map((x) => ({
        title: SECTION_REMEDY[x.k].title,
        why: `You scored ${x.v}${i.weakTopics.general.length ? `; weak topics include ${i.weakTopics.general.slice(0, 3).join(", ")}` : ""}.`,
        priority: (x.v! < 45 ? "high" : "medium") as ReviewPriority,
        remedies: SECTION_REMEDY[x.k].remedies,
        time: SECTION_REMEDY[x.k].time,
      })),
    ...(r?.domain != null && r.domain < 60
      ? [
          {
            title: `${TRACK_LABEL[track]} fundamentals`,
            why: `Your domain test score is ${r.domain}${i.weakTopics.domain.length ? `; weak topics: ${i.weakTopics.domain.slice(0, 3).join(", ")}` : ""}.`,
            priority: (r.domain < 45 ? "high" : "medium") as ReviewPriority,
            remedies: DOMAIN_REMEDY[track],
            time: "4 weeks, 1 hour a day",
          },
        ]
      : []),
  ];
  const unquantified = i.experiences.filter((x) => x.kind !== "certification" && !/\d/.test(`${x.summary} ${x.role}`));
  if (unquantified.length)
    improve.push({
      title: "Show results with numbers",
      why: `${unquantified.length} of your projects or roles do not say what changed because of your work.`,
      priority: "medium",
      remedies: [
        "For each project, add one line with a measurable result: time saved, accuracy, users, cost, marks.",
        "State clearly what YOU did, separate from what the team did.",
      ],
      time: "2 evenings",
    });
  if (!r || r.aptitude == null)
    improve.unshift({
      title: "Take the stage 1 diagnostic",
      why: "Without test scores this review can only judge your profile.",
      priority: "high",
      remedies: ["Take stage 1 (20 questions, about 15 minutes) in a quiet place.", "Then take stage 2 for your target role."],
      time: "25 minutes",
    });
  if (!i.interviews.length)
    improve.push({
      title: "Practise a voice interview",
      why: "You have not done a mock interview yet, so how you come across is still unknown.",
      priority: "medium",
      remedies: ["Do one 15-minute voice interview this week.", "Read the report and fix the top two points before the next one."],
      time: "15 minutes a week",
    });

  const cg = parseFloat((p?.cgpa ?? "").replace(/[^\d.]/g, ""));
  const cgOk = Number.isFinite(cg) ? (cg > 10 ? cg / 10 : cg) : null;
  const work = i.experiences.filter((x) => x.kind !== "certification");
  const profile_review = [
    { area: "Academics", rating: cgOk == null ? 3 : cgOk >= 8 ? 4 : cgOk >= 7 ? 3 : 2, comment: cgOk == null ? "No CGPA or percentage listed; many recruiters filter on it, so add it." : `CGPA/score ${p?.cgpa}. ${cgOk >= 7 ? "Clears most campus cut-offs." : "Below some campus cut-offs (often 6.5-7); strong projects and test scores need to make up for it."}` },
    { area: "Skills", rating: (p?.skills.length ?? 0) >= 8 ? 4 : (p?.skills.length ?? 0) >= 4 ? 3 : 2, comment: `${p?.skills.length ?? 0} skills listed. ${(p?.skills.length ?? 0) < 4 ? "Too few to judge; list the tools and subjects you can actually use." : "Make sure the top ones match your target role."}` },
    { area: "Projects & experience", rating: work.length >= 3 ? 4 : work.length >= 1 ? 3 : 1, comment: work.length ? `${work.length} project(s) or role(s) on your profile.` : "No projects or internships yet; this is the biggest gap in the profile." },
    { area: "Resume evidence", rating: work.length && !unquantified.length ? 4 : unquantified.length > work.length / 2 ? 2 : 3, comment: unquantified.length ? `${unquantified.length} item(s) have no measurable result.` : "Your projects state results; keep that up." },
    { area: "Role fit", rating: p?.target_role ? (r?.domain != null ? (r.domain >= 60 ? 4 : r.domain >= 45 ? 3 : 2) : 3) : 1, comment: p?.target_role ? `Target role: ${p.target_role} (${TRACK_LABEL[track]} track)${r?.domain != null ? `, domain score ${r.domain}` : ", domain test not taken yet"}.` : "No target role set; choose one so the domain test and interview match it." },
  ];

  const apt = r?.aptitude ?? 50;
  const tracks = [...new Set([track, ...(STREAM_TRACKS[p?.stream ?? ""] ?? ["business"])])].slice(0, 3);
  const roles = tracks.flatMap((t, ti) =>
    ROLES_BY_TRACK[t].slice(0, ti === 0 ? 2 : 1).map((role, ri) => ({
      role: ti === 0 && ri === 0 && p?.target_role ? p.target_role : role,
      track: t,
      fit: Math.max(20, Math.min(90, Math.round(t === track && r?.domain != null ? 0.5 * apt + 0.5 * r.domain : apt - 8 * ti))),
      why: t === track ? "Matches your target role and domain track." : `Fits your ${STREAM_LABEL[(p?.stream || "other") as Stream]?.toLowerCase() ?? ""} background.`,
      gap: t === track && r?.domain == null ? "Take the domain test to measure this fit." : "Close the gaps listed under What to work on.",
      is_target: ti === 0 && ri === 0 && !!p?.target_role,
    })),
  );

  const top = improve.filter((x) => x.priority === "high").concat(improve.filter((x) => x.priority !== "high"));
  const plan = [0, 1, 2, 3].map((w) => {
    const item = top[w] ?? top[w % Math.max(1, top.length)];
    return item
      ? { week: `Week ${w + 1}`, focus: item.title, tasks: item.remedies.slice(0, 3) }
      : { week: `Week ${w + 1}`, focus: "Mock interview practice", tasks: ["Do one voice interview", "Fix the top two points from the report"] };
  });

  const readiness = diag == null ? "Needs work" : diag >= 70 ? "Ready" : diag >= 45 ? "Almost ready" : "Needs work";
  return {
    verdict: {
      readiness,
      headline:
        diag == null
          ? "Take the diagnostic to get a full picture."
          : readiness === "Ready"
            ? "You are close to placement ready; keep your edge with regular practice."
            : readiness === "Almost ready"
              ? "You have a base to build on, with a few clear gaps to close."
              : "You need focused practice before placement tests.",
      summary: diag == null ? "This review is based on your profile only." : `Your combined diagnostic score is ${diag}. The sections below show where it comes from and what to do next.`,
    },
    profile_review,
    strengths,
    improve: improve.slice(0, 5),
    roles,
    plan,
    based_on: [
      r?.aptitude != null ? `Stage 1 aptitude (${r.aptitude})` : "",
      r?.domain != null ? `Stage 2 ${TRACK_LABEL[track]} (${r.domain})` : "",
      i.interviews.length ? `${i.interviews.length} mock interview(s)` : "",
      `Profile: ${i.experiences.length} project(s) / role(s)`,
    ].filter(Boolean),
  };
}

/** Build the review: Gemini first, rules if the AI is unavailable or returns too little. */
export async function buildReview(i: ReviewInput): Promise<{ data: ReviewData; provider: "gemini" | "rules" }> {
  const track = trackOf(i);
  try {
    const raw = await generateJson<unknown>(RULES, `FACTS:\n${factsText(i)}`, // Flash-Lite with some thinking (owner, 2026-12-18: about ₹0.5 a review instead of about ₹4 on Flash).
      { tier: "plan", thinking: "low", timeoutMs: 40_000, temperature: 0.4, schema: REVIEW_SCHEMA, hedgeMs: 15000, deadlineMs: 50000 });
    const data = normaliseReview(raw, track);
    if (data.verdict.headline && data.improve.length && data.roles.length) return { data, provider: "gemini" };
  } catch (e) {
    console.warn("review: AI unavailable, using rules:", (e as Error).message);
  }
  return { data: ruleReview(i), provider: "rules" };
}
