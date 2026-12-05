import "server-only";
import { APTITUDE_BANK } from "@/data/aptitude";
import { DOMAIN_BANK } from "@/data/domain";
import { SECTION_LABEL, TRACK_LABEL } from "./db";
import { isAdminClaims } from "./admin-path";
import { supabaseConfigured } from "./supabase/env";
import { createClient } from "./supabase/server";

/**
 * Admin check for server pages and API routes: the session's verified claims must carry the admin role.
 * Returns the admin's session client (RLS still applies: admin functions re-check is_admin() in Postgres), or null.
 * Callers answer non-admins with 404, so the console's existence is not revealed.
 */
export async function getAdmin() {
  if (!supabaseConfigured()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const c = data?.claims as Record<string, unknown> | undefined;
  if (!c?.sub || !isAdminClaims(c)) return null;
  return { supabase, id: c.sub as string, email: typeof c.email === "string" ? c.email : null };
}

export const notFoundResponse = () => Response.json({ error: "Not found." }, { status: 404, headers: { "X-Robots-Tag": "noindex" } });

// ───────────────────────────── analytics (one RPC, plus question-bank metadata from the server-side banks)


export interface Analytics {
  generated_at: string;
  days: number;
  totals: { students: number; signups_today: number; signups_7d: number; active_now: number; dau: number; wau: number; mau: number; interviews: number; reviews: number };
  daily: { d: string; signups: number; active: number; started: number; completed: number }[];
  funnel: { stage: "general" | "domain"; started: number; completed: number; timeout: number; abandoned: number; in_progress: number; completion_rate: number | null }[];
  cohorts: { week: string; size: number; w1: number; w2: number; w3: number; w4: number }[];
  streams: { stream: string; students: number; tested: number; avg_diagnostic: number | null }[];
  colleges: { college: string; students: number; avg_diagnostic: number | null }[];
  heatmap: { section: string; n: number; bands: number[]; p25: number; p50: number; p75: number; p90: number }[];
  items: { id: string; answered: number; pass_rate: number; avg_time_s: number; discrimination: number | null; point_biserial: number | null; shown: number }[];
  exposure: Record<string, number>;
}

export type ItemFlag = "good" | "few" | "easy" | "hard" | "weak" | "key";
export const FLAG_LABEL: Record<ItemFlag, string> = {
  good: "Working well",
  few: "Too few answers",
  easy: "Too easy",
  hard: "Too hard",
  weak: "Weak discrimination",
  key: "Check answer key",
};

/** Classic item-analysis rules: p-value 15–90 %, upper-lower discrimination ≥ 0.2; negative D usually means a wrong key. */
export function flagItem(answered: number, pass: number | null, d: number | null): ItemFlag {
  if (answered < 10 || pass == null) return "few";
  if (d != null && d < 0) return "key";
  if (pass > 90) return "easy";
  if (pass < 15) return "hard";
  if (d != null && answered >= 20 && d < 0.2) return "weak";
  return "good";
}

export interface BankRow {
  id: string;
  group: string;
  topic: string;
  difficulty: number;
  q: string;
  answered: number;
  shown: number;
  pass_rate: number | null;
  avg_time_s: number | null;
  discrimination: number | null;
  point_biserial: number | null;
  flag: ItemFlag;
}

/** Every question in the banks with its live statistics (questions nobody has answered yet included). */
export function bankRows(a: Analytics): BankRow[] {
  const stats = new Map(a.items.map((i) => [i.id, i]));
  return [...APTITUDE_BANK, ...DOMAIN_BANK].map((it) => {
    const s = stats.get(it.id);
    return {
      id: it.id,
      group: it.section === "domain" && it.track ? `Domain: ${TRACK_LABEL[it.track]}` : SECTION_LABEL[it.section],
      topic: it.topic,
      difficulty: it.difficulty,
      q: it.q,
      answered: s?.answered ?? 0,
      shown: a.exposure[it.id] ?? 0,
      pass_rate: s?.pass_rate ?? null,
      avg_time_s: s?.avg_time_s ?? null,
      discrimination: s?.discrimination ?? null,
      point_biserial: s?.point_biserial ?? null,
      flag: flagItem(s?.answered ?? 0, s?.pass_rate ?? null, s?.discrimination ?? null),
    };
  });
}

/** Bank size per section / track and difficulty (1 easy … 5 hard). */
export function bankCoverage() {
  const rows = new Map<string, number[]>();
  for (const it of [...APTITUDE_BANK, ...DOMAIN_BANK]) {
    const key = it.section === "domain" && it.track ? `Domain: ${TRACK_LABEL[it.track]}` : SECTION_LABEL[it.section];
    const r = rows.get(key) ?? [0, 0, 0, 0, 0];
    r[it.difficulty - 1]++;
    rows.set(key, r);
  }
  return [...rows].map(([group, byDifficulty]) => ({ group, byDifficulty, total: byDifficulty.reduce((x, y) => x + y, 0) }));
}

export async function loadAnalytics(supabase: Awaited<ReturnType<typeof createClient>>, days: number) {
  const { data, error } = await supabase.rpc("admin_analytics", { p_days: days });
  if (error) return { error: error.message, data: null };
  const a = data as Analytics;
  // Section names from the SQL heatmap use track ids: label them.
  a.heatmap = a.heatmap.map((h) => ({ ...h, section: h.section.replace(/^Domain: (\w+)$/, (_, t: keyof typeof TRACK_LABEL) => `Domain: ${TRACK_LABEL[t] ?? t}`) }));
  return { error: null, data: a };
}
