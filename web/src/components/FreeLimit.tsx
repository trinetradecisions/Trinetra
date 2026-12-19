import Link from "next/link";

/** What the page knows of a free-plan limit (lib/free-limits.ts Allowance, sent to the client). */
export interface Allow {
  unlimited: boolean;
  left: number;
  limit: number;
  /** Packs can be bought now (PAYMENTS_ENABLED): otherwise the note says they are coming, with no dead-end link. */
  canBuy: boolean;
}

/** One quiet line under an action: how many free uses are left, or how to get more. */
export function FreeLimitNote({ allow, what, more }: { allow: Allow; what: [string, string]; more: string }) {
  if (allow.unlimited) return null;
  if (allow.left > 0)
    return (
      <p className="text-xs text-muted">
        Free plan: {allow.left} {allow.left === 1 ? what[0] : what[1]} left.{" "}
        {allow.canBuy ? (
          <Link href="/billing" className="font-semibold text-brand">
            {more}
          </Link>
        ) : (
          <span>{more} (packs open soon).</span>
        )}
      </p>
    );
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-brand/15 bg-brand-soft px-4 py-3 text-sm">
      <span className="min-w-0 flex-1">
        You have used the free {what[0]}. {more}{allow.canBuy ? "." : ": packs open soon."}
      </span>
      {allow.canBuy && (
        <Link href="/billing" className="inline-flex min-h-10 items-center rounded-full bg-brand px-4 text-sm font-semibold text-white">
          See packs from ₹59
        </Link>
      )}
    </div>
  );
}
