import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AtsView from "@/components/AtsView";
import type { AtsResult } from "@/lib/ats";
import { paymentsEnabled } from "@/lib/credits";
import { allowance } from "@/lib/free-limits";
import { createAdminClient, createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Resume check" };

export default async function ResumeCheckPage(props: PageProps<"/resume-check">) {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const [params, profile, resume, dream, last, allow] = await Promise.all([
    props.searchParams,
    supabase.from("profiles").select("target_role").eq("id", user.id).maybeSingle(),
    supabase.from("resumes").select("file_name, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    // These two tables may not exist yet: an error just means "none".
    supabase.from("dream_jobs").select("title, company").eq("user_id", user.id).eq("is_active", true).maybeSingle(),
    supabase.from("resume_checks").select("result").eq("user_id", user.id).maybeSingle(),
    allowance(createAdminClient(), user, "resume-check"),
  ]);
  const job = dream.data as { title: string; company: string } | null;
  return (
    <AtsView
      targetRole={(profile.data?.target_role as string | undefined) ?? ""}
      saved={resume.data ? { name: resume.data.file_name as string, at: resume.data.created_at as string } : null}
      dream={job}
      useDream={params.for === "dream" || !!job}
      last={(last.data?.result as AtsResult | undefined) ?? null}
      allow={{ unlimited: allow.unlimited, left: allow.left, limit: allow.limit, canBuy: paymentsEnabled() }}
    />
  );
}
