import "server-only";
import { loadStudent, profileCompleteness } from "./data";
import { gapFor, type DreamJob, type Gap } from "./dream-job";
import type { createClient } from "./supabase/server";
import { istToday, weeklyProgress, type WeeklyPlan, type WeeklyProgress } from "./weekly-plan";

type Supa = Awaited<ReturnType<typeof createClient>>;

/*
 * The preparation plan: four stages from "set up" to "interview ready", built by rules from what TRINETRA already
 * knows (no AI call, so it is instant and free at any number of students). Most steps tick themselves from results;
 * steps only the student can know (learning a skill, practising a weak topic) are ticked by hand (plan_progress).
 * The first open step is "today's step" on the home screen.
 */

export interface PlanStep {
  id: string;
  title: string;
  detail: string;
  href: string;
  cta: string;
  done: boolean;
  /** Ticked by the student, not by a result. */
  manual: boolean;
  minutes: number;
}

export interface PlanStage {
  id: "setup" | "diagnose" | "build" | "practise";
  title: string;
  blurb: string;
  steps: PlanStep[];
}

export interface Plan {
  stages: PlanStage[];
  today: PlanStep | null;
  done: number;
  total: number;
  dream: { title: string; company: string } | null;
  gap: Gap | null;
  /** The week-by-week plan from the questionnaire, if built (null before it, or before its migration). */
  weekly: { plan: WeeklyPlan; progress: WeeklyProgress; ticked: string[] } | null;
}

const TARGET = { resume: 70, interview: 60, interviews: 3 };

export async function loadPlan(supabase: Supa, userId: string): Promise<Plan> {
  const [student, resume, dream, check, ivs, att, ticks, prep] = await Promise.all([
    loadStudent(supabase, userId),
    supabase.from("resumes").select("id").eq("user_id", userId).limit(1).maybeSingle(),
    // The last three tables may not exist before the dream-job migration: an error just means "none".
    supabase.from("dream_jobs").select("id, title, company, jd_text, analysis, provider, is_active, created_at").eq("user_id", userId).eq("is_active", true).maybeSingle(),
    supabase.from("resume_checks").select("score, dream_job_id").eq("user_id", userId).maybeSingle(),
    supabase.from("interviews").select("overall").eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
    supabase.from("aptitude_attempts").select("stage, weak_topics").eq("user_id", userId).eq("status", "completed").order("completed_at", { ascending: false }).limit(6),
    supabase.from("plan_progress").select("step").eq("user_id", userId),
    supabase.from("prep_plans").select("plan").eq("user_id", userId).maybeSingle(),
  ]);
  const ticked = new Set(((ticks.data as { step: string }[] | null) ?? []).map((t) => t.step));
  const plan = buildPlan({
    ...student,
    hasResume: !!resume.data,
    dream: (dream.data as DreamJob | null) ?? null,
    resumeScore: (check.data?.score as number | undefined) ?? null,
    resumeForDream: !!dream.data && check.data?.dream_job_id === (dream.data as DreamJob).id,
    interviews: ((ivs.data as { overall: number }[] | null) ?? []).map((r) => r.overall),
    weakTopics: [...new Set(((att.data as { stage: string; weak_topics: string[] }[] | null) ?? []).slice(0, 2).flatMap((a) => a.weak_topics ?? []))].slice(0, 4),
    ticked,
  });
  const wp = (prep.data?.plan as WeeklyPlan | undefined) ?? null;
  if (wp?.weeks?.length) {
    const r = student.readiness;
    const progress = weeklyProgress(wp, ticked, istToday(), {
      "apt:quant": r?.quant ?? null,
      "apt:logical": r?.logical ?? null,
      "apt:verbal": r?.verbal ?? null,
      "iv:speaking": r?.interview_avg ?? null,
    });
    plan.weekly = { plan: wp, progress, ticked: [...ticked].filter((s) => s.startsWith(`wk:${wp.v}:`)) };
    // Today's step: the next unticked task of this week, once the set-up steps are done.
    const setupOpen = plan.stages[0].steps.some((s) => !s.done);
    const next = progress.week?.tasks.find((t) => !ticked.has(`wk:${wp.v}:${t.id}`));
    if (next && !setupOpen)
      plan.today = {
        id: `wk:${wp.v}:${next.id}`,
        title: next.title,
        detail: next.detail,
        href: next.href ?? "/plan",
        cta: next.href ? "Start" : "Open my plan",
        done: false,
        manual: true,
        minutes: next.minutes,
      };
  }
  return plan;
}

export function buildPlan(d: {
  profile: Parameters<typeof profileCompleteness>[0];
  experiences: Parameters<typeof profileCompleteness>[1];
  readiness: Parameters<typeof gapFor>[3];
  hasResume: boolean;
  dream: DreamJob | null;
  resumeScore: number | null;
  resumeForDream: boolean;
  interviews: number[];
  weakTopics: string[];
  ticked: Set<string>;
}): Plan {
  const r = d.readiness;
  const prof = profileCompleteness(d.profile, d.experiences);
  const gap = d.dream ? gapFor(d.dream.analysis, d.profile, d.experiences, r, d.resumeScore) : null;
  const jobName = d.dream ? d.dream.analysis.title : d.profile?.target_role || "your target role";
  const recent = d.interviews.slice(0, 3);
  const ivAvg = recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : null;
  const tick = (id: string) => d.ticked.has(id);

  const step = (s: Omit<PlanStep, "manual"> & { manual?: boolean }): PlanStep => ({ manual: false, ...s });

  const stages: PlanStage[] = [
    {
      id: "setup",
      title: "Set up",
      blurb: "Tell TRINETRA who you are and what you want.",
      steps: [
        step({
          id: "profile",
          title: "Complete your profile",
          detail: prof.percent === 100 ? "Done." : `${prof.percent}% done. Add ${prof.missing.slice(0, 3).join(", ")}. Upload your resume to fill most of it in one go.`,
          href: "/profile",
          cta: "Open profile",
          done: prof.percent >= 80,
          minutes: 10,
        }),
        step({
          id: "resume",
          title: "Upload your resume",
          detail: "The PDF you send to companies. Your interview questions and resume check use it.",
          href: "/profile",
          cta: "Upload resume",
          done: d.hasResume,
          minutes: 2,
        }),
        step({
          id: "dream",
          title: "Add your dream job",
          detail: d.dream ? `${d.dream.analysis.title}${d.dream.analysis.company ? ` at ${d.dream.analysis.company}` : ""}.` : "Paste a job description you want. Your plan, resume check and interviews then aim at it.",
          href: "/dream-job",
          cta: d.dream ? "See the job" : "Add a job",
          done: !!d.dream,
          minutes: 3,
        }),
      ],
    },
    {
      id: "diagnose",
      title: "Find where you stand",
      blurb: "Tests that show what to work on. Take each once now; retake later to see progress.",
      steps: [
        step({ id: "aptitude", title: "General aptitude test", detail: r?.aptitude != null ? `Scored ${r.aptitude}.` : "20 adaptive questions: maths, reasoning and English.", href: "/aptitude", cta: "Start test", done: r?.aptitude != null, minutes: 15 }),
        step({ id: "domain", title: "Domain test", detail: r?.domain != null ? `Scored ${r.domain}.` : "Questions from the subjects your target role needs.", href: "/aptitude", cta: "Start test", done: r?.domain != null, minutes: 8 }),
        step({ id: "games", title: "Game round", detail: r?.games != null ? `Scored ${r.games}.` : "Two timed puzzle games, like the ones many companies now use.", href: "/aptitude/games", cta: "Play", done: r?.games != null, minutes: 10 }),
        step({
          id: "resume-check",
          title: d.dream ? "Check your resume for your dream job" : "Check your resume",
          detail: d.resumeScore != null ? `Scored ${d.resumeScore}${d.dream && !d.resumeForDream ? ", but not against your dream job yet" : ""}.` : "See it the way company software reads it, and what to fix first.",
          href: d.dream ? "/resume-check?for=dream" : "/resume-check",
          cta: "Check resume",
          done: d.resumeScore != null && (!d.dream || d.resumeForDream),
          minutes: 2,
        }),
      ],
    },
    {
      id: "build",
      title: "Close the gaps",
      blurb: d.dream ? `What ${jobName} needs that you don't show yet.` : "Fix what the tests and resume check found.",
      steps: [
        ...(d.resumeScore != null
          ? [
              step({
                id: "resume-fix",
                title: `Get your resume to ${TARGET.resume}+`,
                detail: d.resumeScore >= TARGET.resume ? `At ${d.resumeScore}. Keep it updated.` : `At ${d.resumeScore}. Make the fixes in order, then check again.`,
                href: d.dream ? "/resume-check?for=dream" : "/resume-check",
                cta: "Fix my resume",
                done: d.resumeScore >= TARGET.resume,
                minutes: 45,
              }),
            ]
          : []),
        ...(gap?.missing ?? []).slice(0, 5).map((k) =>
          step({
            id: `skill:${k}`.slice(0, 120),
            title: `Learn ${k}`,
            detail: d.dream?.analysis.learn.find((l) => l.skill === k)?.how ?? `Take a free course, use ${k} in a small project, then add it to your profile and resume.`,
            href: "/dream-job",
            cta: "See the job",
            done: tick(`skill:${k}`.slice(0, 120)) || !!gap?.have.includes(k),
            manual: true,
            minutes: 300,
          }),
        ),
        ...d.weakTopics.map((t) =>
          step({
            id: `topic:${t}`.slice(0, 120),
            title: `Practise ${t}`,
            detail: "A weak area in your last test. 20 questions a day for a week (IndiaBix and similar free sites), then retake the test.",
            href: "/aptitude",
            cta: "Open tests",
            done: tick(`topic:${t}`.slice(0, 120)),
            manual: true,
            minutes: 30,
          }),
        ),
      ],
    },
    {
      id: "practise",
      title: "Practise interviews",
      blurb: `Real practice with Emma until you are ready for ${jobName}.`,
      steps: [
        step({
          id: "interview-1",
          title: d.dream ? "Your first interview for this job" : "Your first mock interview",
          detail: d.interviews.length ? `Done: scored ${d.interviews[d.interviews.length - 1]}.` : "15 minutes of voice with Emma. Typing works too.",
          href: d.dream ? "/interview?for=dream" : "/interview",
          cta: "Start interview",
          done: d.interviews.length > 0,
          minutes: 15,
        }),
        step({
          id: "interview-3",
          title: `${TARGET.interviews} mock interviews`,
          detail: `${Math.min(d.interviews.length, TARGET.interviews)} of ${TARGET.interviews} done. Each one asks new questions and goes back to your weak areas.`,
          href: d.dream ? "/interview?for=dream" : "/interview",
          cta: "Next interview",
          done: d.interviews.length >= TARGET.interviews,
          minutes: 45,
        }),
        step({
          id: "interview-ready",
          title: `Average ${TARGET.interview}+ over your last 3 interviews`,
          detail: ivAvg == null ? "This is the level where most campus interviewers say yes." : `Your average is ${ivAvg}. Read each report's advice before the next one.`,
          href: "/reports",
          cta: "My reports",
          done: recent.length >= 3 && (ivAvg ?? 0) >= TARGET.interview,
          minutes: 45,
        }),
      ],
    },
  ];

  const all = stages.flatMap((s) => s.steps);
  return {
    stages,
    // Today's step: the first open step, in plan order.
    today: all.find((s) => !s.done) ?? null,
    done: all.filter((s) => s.done).length,
    total: all.length,
    dream: d.dream ? { title: d.dream.analysis.title, company: d.dream.analysis.company } : null,
    gap,
    weekly: null,
  };
}
