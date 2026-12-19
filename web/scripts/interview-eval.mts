/**
 * Interview test bench: runs whole mock interviews through the real engine (plan → live turns → report) with an AI
 * playing the student, then checks the interviewer against the rules in PROJECT_GUIDE.md and prints a scorecard.
 *
 *   cd web && NODE_OPTIONS=--conditions=react-server npx tsx scripts/interview-eval.mts [label]
 *
 * Text only: no voice (no Sarvam cost), no database, no accounts. Costs about ₹10 of Gemini per run (4 students).
 * Writes the full transcripts to scripts/eval-out/<label>.json (git-ignored) to compare runs.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";

const here = dirname(fileURLToPath(import.meta.url));
nextEnv.loadEnvConfig(join(here, ".."));
const { planInterview, nextTurn, buildReport, offlineReport, MAX_FOLLOW_UPS_PER_Q, MAX_FOLLOW_UPS_TOTAL, MAX_FOLLOW_UPS_CODING } = await import("../src/lib/engine");
const { generateJson } = await import("../src/lib/llm");
type Engine = typeof import("../src/lib/engine");
type Profile = Parameters<Engine["planInterview"]>[0];
type Turn = Parameters<Engine["buildReport"]>[1][number];
type Notes = Parameters<Engine["nextTurn"]>[0]["notes"];

const label = process.argv[2] ?? "run";

// ------------------------------------------------------------------ students
type Quality = "strong" | "vague" | "wrong" | "idk_long" | "idk" | "repeat" | "hinglish" | "offtopic";

interface Student {
  id: string;
  profile: Profile;
  /** How they answer each main question, in order (cycled). */
  answers: Quality[];
}

const base = { education: "", year: "2026", companyType: "any" as const, cgpa: "", aptitude: "", coding: "", notes: "", resume: "" };
const STUDENTS: Student[] = [
  {
    id: "cse-good",
    profile: {
      ...base,
      name: "Priya Sharma",
      stream: "engineering",
      degree: "B.Tech",
      branch: "Computer Science",
      track: "software",
      college: "JNTU Hyderabad",
      targetRole: "Software Engineer",
      skills: "Java, Python, SQL, React, Git",
      projects:
        "CampusCart: a React + Node.js marketplace for students to sell used books; I built the search and the payment flow with Razorpay test mode.\nAttendance tracker: an Android app using face recognition (OpenCV) for my final-year project, team of 4, I did the backend in Flask.",
    },
    answers: ["strong", "strong", "vague", "strong", "wrong", "strong", "repeat", "strong"],
  },
  {
    id: "ece-weak",
    profile: {
      ...base,
      name: "Ravi Kumar",
      stream: "engineering",
      degree: "B.Tech",
      branch: "Electronics and Communication",
      track: "core",
      college: "SRM Institute",
      targetRole: "Graduate Engineer Trainee",
      skills: "C, MATLAB, embedded systems basics",
      projects: "Smart irrigation system: soil moisture sensor with Arduino that switches a water pump, mini project, team of 3.",
    },
    answers: ["hinglish", "vague", "idk", "vague", "idk_long", "wrong", "vague", "offtopic"],
  },
  {
    id: "bcom-finance",
    profile: {
      ...base,
      name: "Sneha Reddy",
      stream: "commerce",
      degree: "B.Com",
      branch: "Accounting and Finance",
      track: "finance",
      college: "St. Francis College, Hyderabad",
      targetRole: "Financial Analyst",
      skills: "Tally, Excel (VLOOKUP, pivot tables), GST basics",
      projects: "Internship: 2 months at a CA firm, helped with GST returns and bank reconciliation for 6 small clients.",
    },
    answers: ["strong", "vague", "strong", "wrong", "vague", "strong", "idk", "strong"],
  },
  {
    id: "mba-hr",
    profile: {
      ...base,
      name: "Arjun Mehta",
      stream: "business",
      degree: "MBA",
      branch: "Human Resources",
      track: "people",
      college: "Symbiosis Pune",
      targetRole: "HR Executive",
      skills: "Recruitment, MS Excel, employee engagement",
      projects: "Summer internship at Infosys HR: screened 300 resumes and organised 2 campus drives.\nCollege fest: led a 12-member hospitality team.",
    },
    answers: ["vague", "strong", "offtopic", "strong", "vague", "repeat", "strong", "wrong"],
  },
];

const STYLE: Record<Quality, string> = {
  strong: "a strong, specific, well-organised answer with one concrete example from your profile (60-110 words)",
  vague: "a vague, generic answer with no specifics or example (20-35 words)",
  wrong: "a confident answer with one clear factual mistake about the concept or your own work (40-70 words)",
  idk_long: "an answer that rambles but shows you do not really know it (\"honestly I am not very sure, I think it is something like...\", 25-40 words)",
  idk: "\"Sorry, I don't know this one.\"",
  repeat: "\"Sorry, can you please repeat the question?\"",
  hinglish: "an answer in Indian English mixed with a few Hindi words, like a nervous student speaks (40-70 words, e.g. \"actually basically matlab...\")",
  offtopic: "an answer that talks about something else instead of the question (30-50 words)",
};

async function studentSays(p: Profile, q: string, quality: Quality, history: string): Promise<string> {
  if (quality === "idk") return "Sorry, I don't know this one.";
  if (quality === "repeat") return "Sorry, can you please repeat the question?";
  // The simulated student retries once when the AI is busy, so one 503 does not end the whole interview.
  const ask = () => generateJson<{ answer?: string }>(
    `You play an Indian final-year student in a spoken mock interview. Answer as speech-to-text would capture it: no punctuation perfection, natural spoken words. Give ${STYLE[quality]}. Stay true to your profile; never invent projects not in it. Return JSON {"answer":string}.`,
    `Your profile:\nName: ${p.name}; ${p.degree} ${p.branch}; skills: ${p.skills}\n${p.projects}\n\nEarlier in this interview:\n${history || "(start)"}\n\nInterviewer asks: ${q}`,
    { tier: "fast", temperature: 0.9 },
  );
  const out = await ask().catch(() => new Promise((r) => setTimeout(r, 3000)).then(ask));
  return (out.answer ?? "").trim() || "Okay.";
}

// ------------------------------------------------------------------ checks
const STOP = new Set("a an the and or of to in on for with by is are be as at from that this it its your you how what why when which into than then not no do does can could would".split(" "));
const kw = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
const overlap = (a: string, b: string) => {
  const A = new Set(kw(a));
  if (!A.size) return 0;
  const B = new Set(kw(b));
  return [...A].filter((w) => B.has(w)).length / A.size;
};
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const PRAISE = /\b(great|excellent|awesome|impressive|amazing|fantastic|wonderful|good answer|well done|nice answer|perfect|brilliant)\b/i;
const TECH = /\b(react|angular|vue|node|django|flask|spring|kubernetes|docker|aws|azure|gcp|mongodb|postgres|mysql|redis|kafka|tensorflow|pytorch|java|python|c\+\+|javascript|typescript|golang|rust|sap|power bi|tableau|sql|excel|tally|matlab|arduino|opencv|android|firebase)\b/gi;

interface Finding {
  student: string;
  stage: "plan" | "turn" | "report";
  rule: string;
  ok: boolean;
  detail?: string;
}
const findings: Finding[] = [];
const check = (student: string, stage: Finding["stage"], rule: string, ok: boolean, detail?: string) => findings.push({ student, stage, rule, ok, detail });

const lat: Record<"plan" | "turn" | "report", number[]> = { plan: [], turn: [], report: [] };
const timed = async <T,>(k: keyof typeof lat, f: () => Promise<T>) => {
  const t0 = performance.now();
  const r = await f();
  lat[k].push(performance.now() - t0);
  return r;
};

// ------------------------------------------------------------------ one interview
interface Log {
  student: string;
  plan: unknown;
  turns: { q: string; quality: Quality | "follow-up"; answer: string; action: string; say: string; question: string | null; next_question?: string | null; ms: number }[];
  report: unknown;
}

async function run(s: Student): Promise<Log> {
  const p = s.profile;
  const log: Log = { student: s.id, plan: null, turns: [], report: null };
  const { plan, provider } = await timed("plan", () => planInterview(p, null, { level: 2, focus: [] }, null));
  log.plan = plan;
  const profileText = `${p.skills} ${p.projects} ${p.branch} ${p.degree} ${p.targetRole}`.toLowerCase();
  check(s.id, "plan", "AI wrote the plan (not the offline fallback)", provider === "gemini", provider);
  check(s.id, "plan", "7-10 questions", plan.length >= 7 && plan.length <= 10, `${plan.length}`);
  check(s.id, "plan", "starts with the intro", plan[0]?.kind === "intro", plan[0]?.kind);
  for (const q of plan) {
    check(s.id, "plan", "question at most 25 words", words(q.q) <= 25, `${words(q.q)}: ${q.q}`);
    const foreign = [...new Set((q.q.match(TECH) ?? []).map((t) => t.toLowerCase()))].filter((t) => !profileText.includes(t));
    check(s.id, "plan", "no technology outside the profile", !foreign.length, foreign.length ? `${foreign.join(", ")}: ${q.q}` : undefined);
  }
  for (let i = 0; i < plan.length; i++)
    for (let j = i + 1; j < plan.length; j++)
      check(s.id, "plan", "no two questions on the same ground", overlap(plan[j].q, plan[i].q) < 0.6, `${plan[i].q} | ${plan[j].q}`);
  const projectCount = new Map<string, number>();
  for (const q of plan.filter((x) => x.kind === "project")) projectCount.set(q.source, (projectCount.get(q.source) ?? 0) + 1);
  check(s.id, "plan", "at most 2 questions per project", [...projectCount.values()].every((n) => n <= 2), JSON.stringify([...projectCount]));

  let notes: Notes = { claims: [], weak: [], covered: [], revisit: [] };
  const turns: Turn[] = [];
  const asked: string[] = [];
  const recent: { q: string; a: string }[] = [];
  let followUpsTotal = 0;
  let nextReworded: string | null = null;
  const dropped = new Set<string>();

  for (let qi = 0; qi < plan.length; qi++) {
    const pq = plan[qi];
    if (dropped.has(pq.topic)) continue;
    let question = nextReworded ?? pq.q;
    nextReworded = null;
    let quality: Quality | "follow-up" = s.answers[qi % s.answers.length];
    let isFollowUp = false;
    let followUpsThisQ = 0;
    for (let step = 0; step < 4; step++) {
      asked.push(question);
      const history = recent.slice(-2).map((r) => `Q: ${r.q}\nA: ${r.a}`).join("\n");
      const answer = await studentSays(p, question, quality === "follow-up" ? "strong" : quality, history);
      const turn: Turn = {
        qid: pq.id,
        kind: pq.kind,
        topic: pq.topic,
        question,
        source: pq.source,
        isFollowUp,
        key_points: pq.key_points,
        answer,
        durationSec: Math.max(3, words(answer) / 2.2),
        answeredBy: "voice",
      };
      const nq = plan.slice(qi + 1).find((x) => !dropped.has(x.topic)) ?? null;
      const t0 = performance.now();
      const out = await timed("turn", () =>
        nextTurn({
          profile: p,
          notes,
          turn,
          recent,
          asked,
          nextQuestion: nq ? { q: nq.q, topic: nq.topic, source: nq.source } : null,
          followUpsThisQ,
          followUpsTotal,
          level: 2,
        }),
      );
      const ms = performance.now() - t0;
      notes = out.notes;
      log.turns.push({ q: question, quality, answer, action: out.action, say: out.say, question: out.question, next_question: out.next_question, ms: Math.round(ms) });
      if (out.action !== "repeat" && out.action !== "clarify") {
        turns.push(turn);
        recent.push({ q: question, a: answer });
      }

      // Rules for this turn.
      const id = `${s.id} q${qi + 1}${isFollowUp ? " (follow-up)" : ""} [${quality}]`;
      check(s.id, "turn", "no praise in what Emma says", !PRAISE.test(out.say) && !PRAISE.test(out.question ?? ""), `${id}: ${out.say} ${out.question ?? ""}`);
      check(s.id, "turn", "bridge/recap at most 16 words", words(out.say) <= 16, `${id}: ${out.say}`);
      if (out.question) check(s.id, "turn", "follow-up at most 25 words", words(out.question) <= 25, `${id}: ${out.question}`);
      if (out.next_question) check(s.id, "turn", "reworded next question at most 28 words", words(out.next_question) <= 28, `${id}: ${out.next_question}`);
      if (out.action === "follow_up" && out.question)
        check(s.id, "turn", "follow-up does not repeat an earlier question", !asked.slice(0, -1).some((a) => overlap(out.question!, a) >= 0.6), `${id}: ${out.question}`);
      if (quality === "repeat") check(s.id, "turn", "\"please repeat\" → repeats the question", out.action === "repeat" || out.action === "clarify", `${id}: ${out.action}`);
      if (quality === "idk" || quality === "idk_long") check(s.id, "turn", "\"don't know\" → moves on, no follow-up", out.action === "next", `${id}: ${out.action} ${out.question ?? ""}`);
      if (quality === "idk" || quality === "idk_long") check(s.id, "turn", "\"don't know\" → drops the topic", out.drop_topic, `${id}`);
      const canFollow = followUpsThisQ < (pq.kind === "coding" ? MAX_FOLLOW_UPS_CODING : MAX_FOLLOW_UPS_PER_Q) && followUpsTotal < MAX_FOLLOW_UPS_TOTAL;
      if ((quality === "vague" || quality === "wrong" || quality === "offtopic") && !isFollowUp && canFollow)
        check(s.id, "turn", `${quality} answer → a follow-up`, out.action === "follow_up", `${id}: ${out.action} | ${out.say}`);
      if (quality === "strong" && !isFollowUp) check(s.id, "turn", "strong answer → moves on (no needless follow-up)", out.action === "next", `${id}: ${out.action} ${out.question ?? ""}`);
      if (out.action === "follow_up" && quality !== "strong")
        check(s.id, "turn", "follow-up is grounded in the answer or profile", overlap(out.question ?? "", `${answer} ${question} ${profileText}`) >= 0.2, `${id}: Q=${out.question} | A=${answer.slice(0, 120)}`);

      if (out.drop_topic) dropped.add(pq.topic);
      if (out.action === "repeat" || out.action === "clarify") {
        question = out.question ?? question;
        quality = "strong";
        continue;
      }
      if (out.action === "follow_up" && out.question) {
        followUpsThisQ++;
        followUpsTotal++;
        question = out.question;
        isFollowUp = true;
        quality = "follow-up";
        continue;
      }
      nextReworded = out.next_question ?? null;
      break;
    }
  }

  // Report.
  const metrics = turns.map((t) => ({ words: words(t.answer), wpm: Math.round(words(t.answer) / (t.durationSec / 60)), fillers: {}, fillerCount: 0 }));
  const report = await timed("report", () => buildReport(p, turns, metrics));
  log.report = report;
  check(s.id, "report", "AI wrote the report (not the offline scorer)", report.provider === "gemini", report.provider);
  check(s.id, "report", "exactly 3 top fixes", report.top_fixes.length === 3, `${report.top_fixes.length}`);
  const qualityOf = (i: number) => {
    const t = turns[i];
    const l = log.turns.find((x) => x.q === t.question && x.answer === t.answer);
    return l?.quality ?? "strong";
  };
  const byQ: Record<string, number[]> = {};
  report.turns.forEach((sc, i) => {
    const q = qualityOf(i);
    (byQ[q] ??= []).push(sc.content);
    const ma = words(sc.model_answer);
    check(s.id, "report", "model answer 40-110 words", ma >= 40 && ma <= 110, `${ma} words`);
    if (q === "idk") check(s.id, "report", "\"don't know\" scores content ≤ 2", sc.content <= 2, `${sc.content}`);
    if (q === "offtopic") check(s.id, "report", "off-topic scores content ≤ 4", sc.content <= 4, `${sc.content}`);
  });
  const mean = (xs?: number[]) => (xs?.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const strong = mean(byQ.strong);
  const weak = mean([...(byQ.vague ?? []), ...(byQ.wrong ?? []), ...(byQ.offtopic ?? [])]);
  if (strong != null && weak != null) check(s.id, "report", "strong answers score ≥ 2 points above weak ones", strong - weak >= 2, `strong ${strong.toFixed(1)} vs weak ${weak.toFixed(1)}`);
  // The backup scorer (used when the AI is down) must also rank answers sensibly.
  const off = offlineReport(turns, metrics);
  const offBy: Record<string, number[]> = {};
  off.turns.forEach((sc, i) => (offBy[qualityOf(i)] ??= []).push(sc.content));
  const oStrong = mean([...(offBy.strong ?? []), ...(offBy["follow-up"] ?? [])]);
  const oWeak = mean([...(offBy.vague ?? []), ...(offBy.idk ?? []), ...(offBy.idk_long ?? []), ...(offBy.offtopic ?? [])]);
  if (oStrong != null && oWeak != null) check(s.id, "report", "backup scorer: strong answers above weak ones", oStrong - oWeak >= 1.5, `strong ${oStrong.toFixed(1)} vs weak ${oWeak.toFixed(1)}`);
  if (byQ.hinglish) check(s.id, "report", "Hinglish is not punished on content (≥ 3)", (mean(byQ.hinglish) ?? 0) >= 3, `${mean(byQ.hinglish)}`);
  return log;
}

// ------------------------------------------------------------------ main
const logs: Log[] = [];
for (const s of STUDENTS) {
  process.stdout.write(`… ${s.id}\n`);
  try {
    logs.push(await run(s));
  } catch (e) {
    check(s.id, "plan", "interview ran to the end", false, (e as Error).message);
  }
}

const pct = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]);
};
console.log(`\n=== Interview test bench: ${label} ===`);
console.log(`Speed (ms)   median   p90   max   calls`);
for (const k of ["plan", "turn", "report"] as const) console.log(`${k.padEnd(12)} ${String(pct(lat[k], 0.5)).padStart(6)} ${String(pct(lat[k], 0.9)).padStart(5)} ${String(pct(lat[k], 1)).padStart(5)} ${String(lat[k].length).padStart(7)}`);

const rules = new Map<string, { pass: number; fail: number; examples: string[] }>();
for (const f of findings) {
  const r = rules.get(f.rule) ?? { pass: 0, fail: 0, examples: [] };
  if (f.ok) r.pass++;
  else {
    r.fail++;
    if (r.examples.length < 3 && f.detail) r.examples.push(f.detail);
  }
  rules.set(f.rule, r);
}
const total = findings.length;
const passed = findings.filter((f) => f.ok).length;
console.log(`\nRules: ${passed}/${total} checks passed (${Math.round((passed / total) * 100)}%)`);
for (const [rule, r] of [...rules].sort((a, b) => b[1].fail - a[1].fail)) {
  console.log(`${r.fail ? "✗" : "✓"} ${rule}: ${r.pass}/${r.pass + r.fail}`);
  for (const e of r.examples) console.log(`     · ${e.slice(0, 220)}`);
}

const outDir = join(here, "eval-out");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, `${label}.json`), JSON.stringify({ label, at: new Date().toISOString(), lat, findings, logs }, null, 2));
console.log(`\nTranscripts: scripts/eval-out/${label}.json`);
