/**
 * Recency-weighted average: the newest score counts most, each older one 0.6× the one after it.
 * With 5 interviews the weights are 1, 0.6, 0.36, 0.22, 0.13, so the latest is ~43% of the result
 * and the oldest ~6%. A student who improves sees it at once; one bad day long ago stops dragging them down.
 * `newestFirst` must be ordered newest → oldest. Returns null for an empty list.
 */
export const RECENCY_DECAY = 0.6;

export function recencyAvg(newestFirst: number[], decay = RECENCY_DECAY): number | null {
  let sum = 0;
  let weight = 0;
  newestFirst.forEach((x, i) => {
    if (!Number.isFinite(x)) return;
    const w = decay ** i;
    sum += w * x;
    weight += w;
  });
  return weight ? Math.round(sum / weight) : null;
}
