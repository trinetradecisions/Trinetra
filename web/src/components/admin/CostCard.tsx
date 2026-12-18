import { Card, Notice } from "@/components/ui";
import { sarvamRate, usdInr } from "@/lib/ai-cost";
import { COSTS } from "@/lib/pricing";
import type { createClient } from "@/lib/supabase/server";

type Supa = Awaited<ReturnType<typeof createClient>>;
interface Row {
  feature: string | null;
  requests: number;
  students: number;
  gemini_calls: number;
  input_tokens: number;
  audio_tokens: number;
  output_tokens: number;
  voice_chars: number;
  cost_inr: number;
}

const LABEL: Record<string, string> = {
  "interview-start": "Interview: planning",
  "interview-warmup": "Interview: small talk",
  "interview-turn": "Interview: replies",
  "interview-audio": "Interview: listening to answers",
  "interview-report": "Interview: report",
  voice: "Interview: Emma's voice (Sarvam)",
  "resume-parse": "Resume reading",
  "resume-check": "Resume check",
  review: "Honest review",
  "dream-job": "Dream job reading",
  other: "Other",
};
const INTERVIEW = ["interview-start", "interview-warmup", "interview-turn", "interview-audio", "interview-report", "voice"];
const rs = (n: number, d = 2) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d })}`;

/** Ops console: what the AI services cost, measured by the meter (lib/meter.ts). */
export default async function CostCard({ supabase, days }: { supabase: Supa; days: number }) {
  const { data, error } = await supabase.rpc("ai_usage_summary", { p_days: days });
  if (error)
    return (
      <Notice tone="warn">
        The cost meter is not set up: run <code>supabase/migrations/20261222000000_ai_usage.sql</code> in the Supabase SQL Editor.
      </Notice>
    );
  const rows = ((data as Row[] | null) ?? []).map((r) => ({ ...r, cost_inr: Number(r.cost_inr), requests: Number(r.requests), students: Number(r.students) }));
  const total = rows.find((r) => r.feature === null);
  const byFeature = rows.filter((r) => r.feature !== null).sort((a, b) => b.cost_inr - a.cost_inr);
  const reports = byFeature.find((r) => r.feature === "interview-report")?.requests ?? 0;
  const interviewCost = byFeature.filter((r) => INTERVIEW.includes(r.feature!)).reduce((s, r) => s + r.cost_inr, 0);
  const perInterview = reports ? interviewCost / reports : null;
  const freeCost = (total?.cost_inr ?? 0) - interviewCost;
  const over = perInterview != null && perInterview > COSTS.perInterview;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold">AI costs, last {days} days</h2>
        <p className="text-xs text-muted">
          Measured from each reply&apos;s token count · ₹{usdInr()}/$ · Sarvam ₹{sarvamRate()}/1,000 chars · GST included
        </p>
      </div>
      {!total ? (
        <p className="text-sm text-muted">Nothing measured yet. Costs appear after the first interview or resume check.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-line bg-white/60 p-4">
              <p className="text-xs text-muted">Total AI spend</p>
              <p className="font-display text-2xl font-medium">{rs(total.cost_inr, 0)}</p>
              <p className="text-xs text-muted">{total.students} students</p>
            </div>
            <div className={`rounded-2xl border p-4 ${over ? "border-bad/40 bg-bad/5" : "border-line bg-white/60"}`}>
              <p className="text-xs text-muted">Cost per completed interview</p>
              <p className="font-display text-2xl font-medium">{perInterview == null ? "–" : rs(perInterview)}</p>
              <p className="text-xs text-muted">
                {reports} reports · prices assume {rs(COSTS.perInterview, 0)}
                {over ? ": raise prices or cut cost" : ""}
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-white/60 p-4">
              <p className="text-xs text-muted">Free features (resume, review, dream job)</p>
              <p className="font-display text-2xl font-medium">{rs(freeCost, 0)}</p>
              <p className="text-xs text-muted">{rs(total.students ? freeCost / total.students : 0)} per student</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="py-2 font-medium">Feature</th>
                  <th className="py-2 text-right font-medium">Requests</th>
                  <th className="py-2 text-right font-medium">Students</th>
                  <th className="py-2 text-right font-medium">Tokens in / out</th>
                  <th className="py-2 text-right font-medium">Voice chars</th>
                  <th className="py-2 text-right font-medium">Cost</th>
                  <th className="py-2 text-right font-medium">Per request</th>
                </tr>
              </thead>
              <tbody>
                {byFeature.map((r) => (
                  <tr key={r.feature} className="border-b border-line/60 tabular-nums">
                    <td className="py-2">{LABEL[r.feature!] ?? r.feature}</td>
                    <td className="py-2 text-right">{r.requests}</td>
                    <td className="py-2 text-right">{r.students}</td>
                    <td className="py-2 text-right">
                      {Math.round((Number(r.input_tokens) + Number(r.audio_tokens)) / 1000)}k / {Math.round(Number(r.output_tokens) / 1000)}k
                    </td>
                    <td className="py-2 text-right">{Number(r.voice_chars).toLocaleString("en-IN")}</td>
                    <td className="py-2 text-right">{rs(r.cost_inr)}</td>
                    <td className="py-2 text-right">{rs(r.requests ? r.cost_inr / r.requests : 0, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">
            List prices, not Google&apos;s or Sarvam&apos;s invoice: compare with their billing pages once a month. Replies a hedge cancelled are not
            counted.
          </p>
        </>
      )}
    </Card>
  );
}
