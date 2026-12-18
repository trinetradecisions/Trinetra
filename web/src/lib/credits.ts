import "server-only";
import { FREE_INTERVIEWS, productById } from "./pricing";
import type { createAdminClient, createClient } from "./supabase/server";

type Admin = ReturnType<typeof createAdminClient>;
type Supa = Awaited<ReturnType<typeof createClient>> | Admin;

/** Metering is off until the owner sets PAYMENTS_ENABLED=1 (then voice interviews need a credit). */
export const paymentsEnabled = () => process.env.PAYMENTS_ENABLED === "1";

export interface Balance {
  enabled: boolean;
  /** Interviews left across all valid grants (free ones included, even before the free grant row exists). */
  left: number;
  /** The soonest expiry among grants with interviews left. */
  nextExpiry: string | null;
  /** An active pass and when it ends. */
  passUntil: string | null;
  freeLeft: number;
  /** The next interview will be the free taster (no paid interviews left, taster not used). */
  taster: boolean;
}

/** What the student has left. Before the payments migration, or with metering off, everything is unlimited. */
export async function balance(supabase: Supa, userId: string): Promise<Balance> {
  const off: Balance = { enabled: false, left: 0, nextExpiry: null, passUntil: null, freeLeft: FREE_INTERVIEWS, taster: false };
  if (!paymentsEnabled()) return off;
  const { data, error } = await supabase.from("credit_grants").select("source, interviews, used, expires_at, revoked").eq("user_id", userId);
  if (error) return off;
  const now = Date.now();
  const rows = (data as { source: string; interviews: number; used: number; expires_at: string | null; revoked: boolean }[]).filter(
    (g) => !g.revoked && (!g.expires_at || Date.parse(g.expires_at) > now),
  );
  const free = rows.find((g) => g.source === "free");
  const freeLeft = free ? Math.max(0, free.interviews - free.used) : FREE_INTERVIEWS;
  const paid = rows.filter((g) => g.source !== "free" && g.used < g.interviews);
  const paidLeft = paid.reduce((s, g) => s + g.interviews - g.used, 0);
  return {
    enabled: true,
    taster: paidLeft === 0 && freeLeft > 0,
    left: freeLeft + paidLeft,
    nextExpiry: paid.map((g) => g.expires_at).filter((d): d is string => !!d).sort()[0] ?? null,
    passUntil: rows.filter((g) => g.source === "pass").map((g) => g.expires_at).filter((d): d is string => !!d).sort().pop() ?? null,
    freeLeft,
  };
}

/** Use one interview (server only). ok=false means none left. With metering off it always succeeds. */
export async function spendInterview(admin: Admin, userId: string): Promise<{ ok: boolean; left: number | null; reused: boolean; taster: boolean }> {
  if (!paymentsEnabled()) return { ok: true, left: null, reused: false, taster: false };
  const { data, error } = await admin.rpc("use_interview_credit", { p_user: userId, p_free: FREE_INTERVIEWS });
  if (error) {
    // Never block an interview because of our own database problem; log it loudly instead.
    console.error("[credits] use_interview_credit failed, allowing the interview:", error.message);
    return { ok: true, left: null, reused: false, taster: false };
  }
  const row = (Array.isArray(data) ? data[0] : data) as { ok: boolean; left_total: number; reused: boolean; source: string | null } | undefined;
  return { ok: !!row?.ok, left: row?.left_total ?? 0, reused: !!row?.reused, taster: row?.source === "free" };
}

/** Mark the student's open interview as completed (its credit is then spent for good). */
export async function completeInterview(admin: Admin, userId: string) {
  if (!paymentsEnabled()) return;
  const { data } = await admin.from("interview_usage").select("id").eq("user_id", userId).is("completed_at", null).order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (data) await admin.from("interview_usage").update({ completed_at: new Date().toISOString() }).eq("id", data.id as string);
}

/** Grant a paid order's interviews, once. Returns true for the call that did it. */
export async function fulfil(admin: Admin, orderId: string, paymentId: string, method: string, productId: string) {
  const p = productById(productId);
  if (!p) throw new Error(`unknown product ${productId}`);
  const { data, error } = await admin.rpc("fulfil_payment", {
    p_order: orderId,
    p_payment: paymentId,
    p_method: method,
    p_interviews: p.interviews,
    p_days: p.days,
    p_kind: p.kind,
  });
  if (error) throw new Error(`fulfil_payment: ${error.message}`);
  return data === true;
}
