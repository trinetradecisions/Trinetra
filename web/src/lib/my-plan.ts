import "server-only";
import { cache } from "react";
import { loadPlan, type Plan } from "./plan";
import { createClient } from "./supabase/server";

/** The signed-in student's plan, loaded once per request (the layout, the dashboard and /plan share it). */
export const myPlan = cache(async (userId: string): Promise<Plan> => loadPlan(await createClient(), userId));

/** The student's target jobs (up to 3, newest first), each a separate track; the active one is the current track. */
export interface Track {
  id: string;
  title: string;
  company: string;
  active: boolean;
}
export const myTracks = cache(async (userId: string): Promise<Track[]> => {
  const { data } = await (await createClient())
    .from("dream_jobs")
    .select("id, title, company, is_active")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(10);
  return ((data as { id: string; title: string; company: string; is_active: boolean }[] | null) ?? []).map((j) => ({
    id: j.id,
    title: j.title,
    company: j.company,
    active: j.is_active,
  }));
});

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
