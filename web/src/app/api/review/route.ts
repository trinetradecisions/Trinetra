import { meter } from "@/lib/meter";
import { reviewInput } from "@/lib/data";
import { overLimit } from "@/lib/limit";
import type { ReviewRow } from "@/lib/db";
import { buildReview, reviewBasis } from "@/lib/review";
import { createAdminClient, requireUser } from "@/lib/supabase/server";

/**
 * Build (or rebuild) the signed-in student's personal review and save it.
 * Inputs are read with the student's own session; the saved row is written by the server only.
 * If the reviews table does not exist yet (migration 3 not run), the review is still returned, just not saved.
 */
export async function POST() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  meter("review", auth.user.id);
  const limited = overLimit(auth.user.id, "review");
  if (limited) return limited;
  const { user, supabase } = auth;

  const input = await reviewInput(supabase, user.id);
  if (!input.profile) return Response.json({ error: "Fill in your profile first." }, { status: 400 });
  const basis = reviewBasis(input);

  // Same inputs and generated in the last minute: return the saved one instead of calling the AI again.
  const admin = createAdminClient();
  const { data: prev } = await admin.from("reviews").select("*").eq("user_id", user.id).maybeSingle();
  if (prev && prev.basis === basis && Date.now() - new Date(prev.created_at).getTime() < 60_000) return Response.json({ review: prev as ReviewRow });

  const { data, provider } = await buildReview(input);
  const row = { user_id: user.id, data, basis, provider, created_at: new Date().toISOString() };
  const { error } = await admin.from("reviews").upsert(row);
  if (error) console.warn("review not saved (run migration 20261205020000_reviews.sql?):", error.message);
  return Response.json({ review: row as ReviewRow, saved: !error });
}
