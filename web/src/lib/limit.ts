import "server-only";

/*
 * Per-student limits on the routes that cost money (each call is one or more Gemini requests).
 * Counted in memory per server instance: on Vercel a busy student mostly hits the same warm instance, so this stops
 * runaway retries and button-mashing cheaply. It is not a hard global cap (that would need Redis, e.g. Upstash).
 */
const hits = new Map<string, number[]>();

/** Limits per action: [max calls, window in ms]. */
export const LIMITS = {
  ats: [6, 10 * 60_000],
  "interview-start": [8, 60 * 60_000],
  "interview-report": [8, 60 * 60_000],
  "interview-turn": [40, 60_000],
  review: [6, 60 * 60_000],
  "dream-job": [4, 60_000],
  "weekly-plan": [10, 10 * 60_000],
  pay: [6, 10 * 60_000],
} as const satisfies Record<string, readonly [number, number]>;

const WAIT: Record<keyof typeof LIMITS, string> = {
  ats: "You have run several resume checks in the last few minutes. Make some changes, then check again in a few minutes.",
  "interview-start": "You have started several interviews in the last hour. Please take a short break and try again later.",
  "interview-report": "Too many reports in the last hour. Please try again later.",
  "interview-turn": "That was a lot of answers in a minute. Please slow down a little.",
  review: "Your review was refreshed several times in the last hour. Please try again later.",
  "dream-job": "Please wait a minute before adding another job.",
  "weekly-plan": "You have rebuilt your plan several times. Please wait a few minutes.",
  pay: "Too many payment attempts. Please wait a few minutes and try again.",
};

/** null if allowed (and counts the call); otherwise a 429 response to return. */
export function overLimit(userId: string, action: keyof typeof LIMITS): Response | null {
  const [max, windowMs] = LIMITS[action];
  const key = `${action}:${userId}`;
  const now = Date.now();
  const mine = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (mine.length >= max) {
    console.warn(`[limit] ${action} limit reached`);
    return Response.json({ error: WAIT[action] }, { status: 429, headers: { "retry-after": String(Math.ceil((windowMs - (now - mine[0])) / 1000)) } });
  }
  mine.push(now);
  hits.set(key, mine);
  // Keep memory small on a long-lived instance.
  if (hits.size > 20_000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 3_600_000) hits.delete(k);
  return null;
}
