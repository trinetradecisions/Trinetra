/**
 * Shown the moment a student clicks between app pages (it is prefetched), while the page's data loads.
 * Same frame as a real page, so the switch feels instant instead of the click appearing to do nothing.
 */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="space-y-3">
        <div className="h-9 w-64 max-w-full animate-pulse rounded-full bg-white/70" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded-full bg-white/55" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="glass h-44 animate-pulse rounded-[26px]" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="glass h-72 animate-pulse rounded-[26px]" />
        <div className="glass h-72 animate-pulse rounded-[26px]" />
      </div>
    </div>
  );
}
