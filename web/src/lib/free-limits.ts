import "server-only";
import { FREE_LIMITS, type LimitedFeature } from "./pricing";
import type { SessionUser, createAdminClient } from "./supabase/server";

type Admin = ReturnType<typeof createAdminClient>;

export interface Allowance {
  /** No limit: a paid pack or pass, an admin, or the limits table is not there yet (migration 11). */
  unlimited: boolean;
  used: number;
  limit: number;
  left: number;
}

/** A student with a pack or pass that has not expired or been revoked (whether or not interviews are left). */
async function hasPaidPlan(admin: Admin, userId: string): Promise<boolean | null> {
  const { data, error } = await admin.from("credit_grants").select("expires_at").eq("user_id", userId).neq("source", "free").eq("revoked", false);
  if (error) return null;
  const now = Date.now();
  return ((data as { expires_at: string | null }[]) ?? []).some((g) => !g.expires_at || Date.parse(g.expires_at) > now);
}

/**
 * How much of a free-plan feature the student has left (FREE_LIMITS in lib/pricing.ts). Fails open: our own
 * database problem never blocks a student.
 */
export async function allowance(admin: Admin, user: SessionUser, feature: LimitedFeature): Promise<Allowance> {
  const limit = FREE_LIMITS[feature];
  const open: Allowance = { unlimited: true, used: 0, limit, left: limit };
  if (user.admin) return open;
  const [paid, row] = await Promise.all([
    hasPaidPlan(admin, user.id),
    admin.from("feature_uses").select("uses").eq("user_id", user.id).eq("feature", feature).maybeSingle(),
  ]);
  if (paid || row.error) return open;
  const used = (row.data?.uses as number | undefined) ?? 0;
  return { unlimited: false, used, limit, left: Math.max(0, limit - used) };
}

/** Count one successful use (only matters for free students, but counted for everyone so upgrades are fair later). */
export async function countUse(admin: Admin, userId: string, feature: LimitedFeature) {
  const { error } = await admin.rpc("count_feature_use", { p_user: userId, p_feature: feature });
  if (error) console.error(`[free-limits] count ${feature} failed:`, error.message);
}

/** The 402 reply when a free student has used up a feature. */
export function limitReached(feature: LimitedFeature) {
  const msg =
    feature === "resume-check"
      ? `The free plan includes ${FREE_LIMITS["resume-check"]} resume check, and you have used it. Any interview pack unlocks more checks.`
      : `The free plan includes ${FREE_LIMITS["target-job"]} target job, and you have used it. Any interview pack lets you prepare for up to 3 jobs.`;
  return Response.json({ error: msg, upgrade: true }, { status: 402 });
}
