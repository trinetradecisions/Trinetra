import type { Metadata } from "next";
import { redirect } from "next/navigation";
import DreamJobView from "@/components/DreamJobView";
import { loadStudent } from "@/lib/data";
import { gapFor, type DreamJob } from "@/lib/dream-job";
import { paymentsEnabled } from "@/lib/credits";
import { allowance } from "@/lib/free-limits";
import { createAdminClient, createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Dream job" };

export default async function DreamJobPage({ searchParams }: PageProps<"/dream-job">) {
  const add = (await searchParams).add === "1";
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const [student, jobs, check, allow] = await Promise.all([
    loadStudent(supabase, user.id),
    supabase.from("dream_jobs").select("id, title, company, jd_text, analysis, provider, is_active, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
    supabase.from("resume_checks").select("score").eq("user_id", user.id).maybeSingle(),
    allowance(createAdminClient(), user, "target-job"),
  ]);
  const available = !jobs.error;
  const list = (jobs.data as DreamJob[] | null) ?? [];
  const active = list.find((j) => j.is_active) ?? null;
  const gap = active ? gapFor(active.analysis, student.profile, student.experiences, student.readiness, (check.data?.score as number | undefined) ?? null) : null;

  return (
    <DreamJobView
      available={available}
      active={active}
      gap={gap}
      saved={list.map((j) => ({ id: j.id, title: j.title, company: j.company, created_at: j.created_at, is_active: j.is_active }))}
      targetRole={student.profile?.target_role ?? ""}
      startAdding={add}
      allow={{ unlimited: allow.unlimited, left: allow.left, limit: allow.limit, canBuy: paymentsEnabled() }}
    />
  );
}
