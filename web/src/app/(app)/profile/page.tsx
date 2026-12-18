import type { Metadata } from "next";
import AccountData from "@/components/AccountData";
import { redirect } from "next/navigation";
import ProfileEditor from "@/components/ProfileEditor";
import { loadStudent } from "@/lib/data";
import type { ResumeRow } from "@/lib/db";
import { createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const [{ profile, experiences }, resume] = await Promise.all([
    loadStudent(supabase, user.id),
    supabase.from("resumes").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const sp = await searchParams;
  return (
    <div className="space-y-8">
      <ProfileEditor
        userId={user.id}
        initialProfile={profile}
        initialExperiences={experiences}
        lastResume={(resume.data as ResumeRow | null) ?? null}
        welcome={sp.welcome === "1"}
      />
      <AccountData />
    </div>
  );
}
