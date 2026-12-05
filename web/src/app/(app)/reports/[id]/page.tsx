import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import ReportView from "@/components/ReportView";
import { createClient, getUser } from "@/lib/supabase/server";
import type { Profile, Report, Turn, TurnMetrics } from "@/lib/types";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Interview report" };

export default async function ReportPage({ params }: PageProps<"/reports/[id]">) {
  const user = await getUser();
  if (!user) redirect("/login");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  // RLS: a student can only read their own interviews, so another student's id simply returns nothing.
  const { data } = await (await createClient()).from("interviews").select("id, level, profile, turns, metrics, report, created_at").eq("id", id).maybeSingle();
  if (!data) notFound();
  return (
    <ReportView
      level={data.level as number}
      data={{
        id: data.id as string,
        createdAt: data.created_at as string,
        profile: data.profile as Profile,
        turns: data.turns as Turn[],
        metrics: data.metrics as TurnMetrics[],
        report: data.report as Report,
      }}
    />
  );
}
