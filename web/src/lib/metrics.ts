import type { TurnMetrics } from "./types";

// Fillers that survive speech-to-text, including common Indian English ones.
// ("um"/"uh" are often dropped by browser speech recognition; Gemini's audio analysis counts those separately.)
const FILLERS = [
  "what to say",
  "how to say",
  "you know",
  "i mean",
  "like i said",
  "kind of",
  "sort of",
  "basically",
  "actually",
  "literally",
  "obviously",
  "umm",
  "um",
  "uhh",
  "uh",
  "hmm",
];

export function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

export function computeMetrics(answer: string, durationSec: number, byVoice: boolean): TurnMetrics {
  const lower = ` ${answer.toLowerCase().replace(/[^a-z0-9' ]+/g, " ")} `;
  const fillers: Record<string, number> = {};
  let rest = lower;
  for (const f of FILLERS) {
    const re = new RegExp(` ${f} `, "g");
    const n = (rest.match(re) ?? []).length;
    if (n) {
      fillers[f] = n;
      rest = rest.replace(re, " ");
    }
  }
  const words = wordCount(answer);
  const wpm = byVoice && durationSec >= 5 && words > 0 ? Math.round((words / durationSec) * 60) : null;
  return {
    words,
    wpm,
    fillers,
    fillerCount: Object.values(fillers).reduce((a, b) => a + b, 0),
  };
}
