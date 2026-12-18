import type { Metadata } from "next";
import { redirect } from "next/navigation";
import InterviewRoom from "@/components/InterviewRoom";
import { ButtonLink, Card, PageHeader } from "@/components/ui";
import { balance } from "@/lib/credits";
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
  const [ctx, job, credits] = await Promise.all([
    interviewContext(supabase, user.id),
    target === "dream" ? activeDreamJob(supabase, user.id) : null,
    balance(supabase, user.id),
  ]);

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

  if (credits.enabled && credits.left <= 0)
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Voice mock interview" title="You have used your free taster" />
        <Card className="max-w-xl space-y-4">
          <p className="text-muted">
            Your tests, plan, dream job and resume check stay free. Full 15-minute voice interviews with Emma come in packs and passes: from ₹59 for one interview, with no
            auto-renewal.
          </p>
          <ButtonLink href="/billing">See plans</ButtonLink>
        </Card>
      </div>
    );

  return (
    <InterviewRoom
      creditsLeft={credits.enabled ? credits.left : null}
      taster={credits.taster}
      profile={ctx.profile}
      past={ctx.past}
      level={ctx.tune.level}
      focus={ctx.tune.focus}
      dreamJob={job ? { title: job.title, company: job.company } : null}
    />
  );
}
