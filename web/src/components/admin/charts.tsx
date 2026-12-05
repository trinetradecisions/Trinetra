/**
 * Small, dependency-free SVG/HTML charts for the ops console. One hue (lapis) for magnitude; every mark has a hover
 * title, and each chart sits next to (or is) a table, so nothing depends on colour alone.
 */

const fmtDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Single-series daily bars with a quiet baseline, the peak labelled, and a hover title on every bar. */
export function DailyBars({ title, data, total }: { title: string; data: { d: string; v: number }[]; total?: string }) {
  const W = 320;
  const H = 96;
  const max = Math.max(1, ...data.map((x) => x.v));
  const bw = W / Math.max(data.length, 1);
  const peak = data.reduce((best, x) => (x.v > best.v ? x : best), data[0] ?? { d: "", v: 0 });
  return (
    <figure className="glass rounded-[22px] p-4">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{title}</span>
        <span className="font-display text-xl font-medium tabular-nums">{total ?? data.reduce((s, x) => s + x.v, 0)}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H + 16}`} className="mt-3 h-auto w-full" role="img" aria-label={`${title} per day`}>
        {data.map((x, i) => {
          const h = (x.v / max) * H;
          return (
            <g key={x.d}>
              {/* Full-height hit area: hovering anywhere in the column shows the value. */}
              <rect x={i * bw} y={0} width={bw} height={H} fill="transparent">
                <title>{`${fmtDay(x.d)}: ${x.v}`}</title>
              </rect>
              {x.v > 0 && (
                <rect x={i * bw + 1} y={H - h} width={Math.max(bw - 2, 1)} height={h} rx={Math.min(2, bw / 4)} className="pointer-events-none fill-brand" />
              )}
            </g>
          );
        })}
        <line x1={0} x2={W} y1={H + 0.5} y2={H + 0.5} className="stroke-ink/15" />
        <text x={0} y={H + 13} className="fill-muted text-[10px]">
          {data[0] ? fmtDay(data[0].d) : ""}
        </text>
        <text x={W} y={H + 13} textAnchor="end" className="fill-muted text-[10px]">
          {data.at(-1) ? fmtDay(data.at(-1)!.d) : ""}
        </text>
      </svg>
      {peak.v > 0 && <p className="mt-1 text-xs text-muted">Peak {peak.v} on {fmtDay(peak.d)}</p>}
    </figure>
  );
}

/** Lapis tint for a share 0–1 (one hue, light to dark). */
export const tint = (share: number) => `color-mix(in oklab, var(--color-brand) ${Math.round(8 + share * 80)}%, white)`;
