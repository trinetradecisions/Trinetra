import Link from "next/link";
import type { PlanBrief } from "@/lib/my-plan";

const PACE: Record<string, { label: string; tone: string }> = {
  ahead: { label: "Ahead", tone: "bg-ok/12 text-ok" },
  "on track": { label: "On track", tone: "bg-ok/12 text-ok" },
  behind: { label: "Behind", tone: "bg-warn/15 text-warn" },
  "not started": { label: "Not started", tone: "bg-ink/[0.06] text-muted" },
  finished: { label: "Finished", tone: "bg-brand/10 text-brand" },
};

const path = (href: string) => href.split("?")[0];
const mins = (m: number) => (m >= 60 ? `${Math.round(m / 6) / 10} h` : `${m} min`);

/** True when the page open now is where today's step happens. */
export function onTodaysPage(plan: PlanBrief | null, current: string) {
  const h = plan?.today ? path(plan.today.href) : null;
  return !!h && (current === h || current.startsWith(`${h}/`));
}

function Ring({ done, total, size = 34 }: { done: number; total: number; size?: number }) {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  const pct = total ? done / total : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="shrink-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth="3" className="text-ink/[0.08]" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct)}
        className="text-brand"
      />
    </svg>
  );
}

/** Sidebar card: progress, the interview countdown and today's step, on every page. */
export function PlanSidebarCard({ plan, current }: { plan: PlanBrief; current: string }) {
  const w = plan.weekly;
  const pace = w ? PACE[w.pace] : null;
  const here = onTodaysPage(plan, current);
  return (
    <div className="rounded-[22px] border border-white/70 bg-white/55 p-3.5 shadow-[0_10px_30px_-18px_rgba(22,27,74,0.35)]">
      <Link href="/plan" className="flex items-center gap-3 rounded-xl hover:opacity-90">
        <Ring done={plan.done} total={plan.total} />
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-ink">Your plan</span>
          <span className="block truncate text-xs text-muted">
            {plan.done} of {plan.total} steps{plan.dream ? ` · ${plan.dream}` : ""}
          </span>
        </span>
      </Link>
      {w && (
        <div className="mt-3 flex items-center justify-between gap-2 text-xs">
          <span className="text-muted">
            {w.daysLeft != null ? (w.daysLeft === 0 ? "Interview today" : `Interview in ${w.daysLeft} day${w.daysLeft === 1 ? "" : "s"}`) : `Week ${w.week} of ${w.weeks}`}
          </span>
          {pace && <span className={`rounded-full px-2 py-0.5 font-medium ${pace.tone}`}>{pace.label}</span>}
        </div>
      )}
      {plan.today ? (
        <Link
          href={plan.today.href}
          className={`mt-3 block rounded-2xl px-3 py-2.5 transition ${here ? "bg-brand/[0.08] ring-1 ring-brand/25" : "bg-white/80 hover:ring-1 hover:ring-brand/25"}`}
        >
          <span className="block text-[11px] font-medium text-brand">{here ? "You are on today's step" : "Today"}</span>
          <span className="mt-0.5 block truncate text-[13px] font-semibold text-ink">{plan.today.title}</span>
          <span className="block text-[11px] text-muted">{mins(plan.today.minutes)}</span>
        </Link>
      ) : (
        <p className="mt-3 rounded-2xl bg-ok/10 px-3 py-2.5 text-xs font-medium text-ok">Every step done</p>
      )}
    </div>
  );
}

/**
 * Top of every page except home and the plan itself (they show the full Today card):
 * on the page of today's step, a quiet marker; elsewhere on phones, a link to today's step.
 */
export function TodayStrip({ plan, current }: { plan: PlanBrief; current: string }) {
  if (!plan.today || current === "/dashboard" || current.startsWith("/plan")) return null;
  const here = onTodaysPage(plan, current);
  if (here)
    return (
      <div className="focus-hide no-print mb-5 flex items-center justify-between gap-3 rounded-2xl border border-brand/15 bg-brand/[0.05] px-4 py-2.5 text-sm">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="h-2 w-2 shrink-0 rounded-full bg-brand" aria-hidden />
          <span className="truncate">
            <span className="font-medium text-brand">Today&apos;s step in your plan:</span> {plan.today.title}
          </span>
        </span>
        <Link href="/plan" className="shrink-0 text-xs font-medium text-muted hover:text-ink">
          See plan
        </Link>
      </div>
    );
  return (
    <Link
      href={plan.today.href}
      className="focus-hide no-print mb-5 flex items-center gap-3 rounded-2xl border border-white/70 bg-white/60 px-3 py-2.5 shadow-[0_8px_24px_-18px_rgba(22,27,74,0.4)] lg:hidden"
    >
      <Ring done={plan.done} total={plan.total} size={30} />
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-medium text-brand">Today · {mins(plan.today.minutes)}</span>
        <span className="block truncate text-sm font-semibold">{plan.today.title}</span>
      </span>
      <span className="text-xs font-medium text-brand">{plan.today.cta}</span>
    </Link>
  );
}
