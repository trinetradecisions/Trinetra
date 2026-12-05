import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge, ButtonLink, Card, PageHeader, scoreTone } from "@/components/ui";
import { recentInterviews } from "@/lib/data";
import { LEVEL_LABEL } from "@/lib/db";
import { createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  const rows = await recentInterviews(await createClient(), user.id, 50);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="History" title="Interview reports" action={<ButtonLink href="/interview">New interview</ButtonLink>}>
        Every mock interview you finish is saved here with question-by-question feedback.
      </PageHeader>
      {rows.length === 0 ? (
        <Card className="text-center text-muted">No interviews yet. Your first report will appear here.</Card>
      ) : (
        <Card className="divide-y divide-line p-0 sm:p-0">
          {rows.map((r) => (
            <Link key={r.id} href={`/reports/${r.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-white/60">
              <Badge tone={scoreTone(r.overall)} className="w-12 justify-center font-mono">
                {r.overall}
              </Badge>
              <span className="flex-1 text-sm">
                {new Date(r.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                {r.weak_areas.length > 0 && <span className="mt-0.5 block truncate text-xs text-muted">Work on: {r.weak_areas.slice(0, 3).join(", ")}</span>}
              </span>
              <Badge tone="violet" className="hidden sm:inline-flex">
                {LEVEL_LABEL[(r.level as 1 | 2 | 3) ?? 2] ?? "Standard"}
              </Badge>
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
