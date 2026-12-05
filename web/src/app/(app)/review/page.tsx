import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ReviewView from "@/components/ReviewView";
import { reviewInput } from "@/lib/data";
import type { ReviewRow } from "@/lib/db";
import { reviewBasis } from "@/lib/review";
import { createClient, getUser } from "@/lib/supabase/server";

// Per-student page: reads the session cookie on every request, so navigation waits for the server (Cache Components).
export const instant = false;

export const metadata: Metadata = { title: "Your review" };

export default async function ReviewPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  const [input, saved] = await Promise.all([
    reviewInput(supabase, user.id),
    // A missing reviews table (migration not run yet) just means no saved review.
    supabase.from("reviews").select("*").eq("user_id", user.id).maybeSingle(),
  ]);
  const initial = (saved.error ? null : (saved.data as ReviewRow | null)) ?? null;
  const r = input.readiness;
  const hasTests = !!r && (r.aptitude != null || r.domain != null || r.diagnostic != null);
  return (
    <ReviewView
      initial={initial}
      stale={!!initial && initial.basis !== reviewBasis(input)}
      hasTests={hasTests || input.interviews.length > 0}
      hasProfile={!!input.profile}
    />
  );
}
