"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Track } from "@/lib/my-plan";

const MAX = 3;

/**
 * The student's target jobs as tabs: each job is its own track (plan, interview date, ticked tasks). Tapping another
 * job switches the whole app to it: plan, today's step, resume check and mock interviews follow the active job.
 */
export default function TrackSwitcher({ tracks, canAdd = true }: { tracks: Track[]; canAdd?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (!tracks.length) return null;

  const pick = async (id: string) => {
    setBusy(id);
    setError("");
    const r = await fetch("/api/dream-job/activate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    setBusy(null);
    if (!r?.ok) {
      setError("Could not switch. Please try again.");
      return;
    }
    router.refresh();
  };

  return (
    <div className="no-print mb-6">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-xs font-medium text-muted">
          Preparing for {tracks.length} {tracks.length === 1 ? "job" : "jobs"} · each has its own plan
        </p>
        {tracks.length < MAX && canAdd && (
          <Link href="/dream-job?add=1" className="text-xs font-semibold text-brand">
            + Add a target job
          </Link>
        )}
      </div>
      <div role="tablist" aria-label="Target jobs" className="-mx-4 mt-2 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {tracks.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.active}
            disabled={!!busy}
            onClick={() => !t.active && void pick(t.id)}
            className={`min-h-11 max-w-[15rem] shrink-0 snap-start rounded-2xl border px-4 py-2 text-left transition ${
              t.active ? "border-brand/40 bg-white text-ink shadow-[0_6px_18px_-12px_rgba(51,64,196,0.6)]" : "border-white/70 bg-white/45 text-muted hover:bg-white/70"
            }`}
          >
            <span className="block truncate text-sm font-semibold">{busy === t.id ? "Switching…" : t.title}</span>
            {t.company && <span className="block truncate text-xs">{t.company}</span>}
          </button>
        ))}
      </div>
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  );
}
