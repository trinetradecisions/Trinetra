import { bankRows, getAdmin, loadAnalytics, notFoundResponse } from "@/lib/admin";

/**
 * Admin analytics. GET ?days=30 → JSON; GET ?days=30&format=csv&table=items|daily|cohorts → CSV download.
 * Admins only (404 for everyone else). Postgres re-checks the role inside admin_analytics().
 */
export async function GET(req: Request) {
  const admin = await getAdmin();
  if (!admin) return notFoundResponse();
  const url = new URL(req.url);
  const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 30, 7), 180);
  const { data, error } = await loadAnalytics(admin.supabase, days);
  if (!data) return Response.json({ error }, { status: 500 });
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

  if (url.searchParams.get("format") !== "csv") return Response.json(data, { headers });
  const table = url.searchParams.get("table") ?? "items";
  const rows: Record<string, unknown>[] =
    table === "daily" ? data.daily : table === "cohorts" ? data.cohorts : (bankRows(data) as unknown as Record<string, unknown>[]);
  if (!rows.length) return new Response("", { headers: { ...headers, "Content-Type": "text/csv" } });
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    const s = v == null ? "" : String(v);
    // Quote, and defuse spreadsheet formulas (CSV injection).
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
  return new Response(csv, {
    headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="trinetra-${table}-${days}d.csv"` },
  });
}
