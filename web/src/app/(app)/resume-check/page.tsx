import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AtsView from "@/components/AtsView";
import { createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Resume check" };

export default async function ResumeCheckPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const [profile, resume] = await Promise.all([
    supabase.from("profiles").select("target_role").eq("id", user.id).maybeSingle(),
    supabase.from("resumes").select("file_name, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return (
    <AtsView
      targetRole={(profile.data?.target_role as string | undefined) ?? ""}
      saved={resume.data ? { name: resume.data.file_name as string, at: resume.data.created_at as string } : null}
    />
  );
}
