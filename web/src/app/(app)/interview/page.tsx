import type { Metadata } from "next";
import { redirect } from "next/navigation";
import InterviewRoom from "@/components/InterviewRoom";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { interviewContext } from "@/lib/data";
import { activeDreamJob } from "@/lib/dream-job";
import { createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Voice interview" };

export default async function InterviewPage(props: PageProps<"/interview">) {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const { for: target } = await props.searchParams;
  const [ctx, job] = await Promise.all([interviewContext(supabase, user.id), target === "dream" ? activeDreamJob(supabase, user.id) : null]);

  if (!ctx.row?.full_name || !ctx.row.target_role)
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Voice mock interview" title="First, tell Emma about yourself" />
        <Card className="max-w-xl space-y-4">
          <p className="text-muted">
            The interview is built from your profile: your projects, skills and target role. Upload your resume or fill in a few details, then come back.
          </p>
          <ButtonLink href="/profile">Complete my profile</ButtonLink>
        </Card>
      </div>
    );

  return (
    <InterviewRoom
      profile={ctx.profile}
      past={ctx.past}
      level={ctx.tune.level}
      focus={ctx.tune.focus}
      dreamJob={job ? { title: job.title, company: job.company } : null}
    />
  );
}
