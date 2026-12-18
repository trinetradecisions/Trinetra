import "server-only";
import { cache } from "react";
import { loadPlan, type Plan } from "./plan";
import { createClient } from "./supabase/server";

/** The signed-in student's plan, loaded once per request (the layout, the dashboard and /plan share it). */
export const myPlan = cache(async (userId: string): Promise<Plan> => loadPlan(await createClient(), userId));

/** What every page shows of the plan (AppShell): small, so it is cheap to send with each page. */
export interface PlanBrief {
  today: { title: string; href: string; cta: string; minutes: number } | null;
  done: number;
  total: number;
  dream: string | null;
  weekly: { daysLeft: number | null; pace: string; readiness: number; week: number; weeks: number } | null;
}

export function planBrief(p: Plan): PlanBrief {
  const w = p.weekly;
  return {
    today: p.today ? { title: p.today.title, href: p.today.href, cta: p.today.cta, minutes: p.today.minutes } : null,
    done: p.done,
    total: p.total,
    dream: p.dream ? [p.dream.title, p.dream.company].filter(Boolean).join(" at ") : null,
    weekly: w
      ? {
          daysLeft: w.progress.daysLeft,
          pace: w.progress.pace,
          readiness: Math.round(w.progress.readinessLive),
          week: Math.min(w.progress.weekIndex + 1, w.plan.weeks.length),
          weeks: w.plan.weeks.length,
        }
      : null,
  };
}
