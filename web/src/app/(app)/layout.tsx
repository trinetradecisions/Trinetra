import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { myPlan, planBrief } from "@/lib/my-plan";
import SetupNotice from "@/components/SetupNotice";
import { supabaseConfigured } from "@/lib/supabase/env";
import { getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

/** Signed-in pages are private: keep them out of search results. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Every page in this group needs a signed-in student (the proxy redirects first; this is the server-side check). */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  if (!supabaseConfigured()) return <SetupNotice />;
  const user = await getUser();
  if (!user) redirect("/login");
  // The plan shows on every page (sidebar card, phone strip, "today's step" marker). A failure never blocks the page.
  const plan = await myPlan(user.id).then(planBrief, () => null);
  return (
    <AppShell email={user.email} plan={plan}>
      {children}
    </AppShell>
  );
}
