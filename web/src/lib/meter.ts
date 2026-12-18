import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { after } from "next/server";
import { geminiCost, voiceCost, type GeminiUsage } from "./ai-cost";
import { createAdminClient } from "./supabase/server";

/**
 * Cost meter: adds up what each request spends on Gemini and Sarvam, then writes one line per request (after the
 * response is sent, so it never slows a reply) into ai_usage_daily, summed per day, student and feature.
 * Call meter(feature, userId) in a route after the user is known; every Gemini call and voice request made while
 * handling that request is counted. Calls outside a metered route are counted under "other".
 * Not counted: requests a hedge cancelled before they answered (Google may still bill part of them).
 */

export type Feature =
  | "interview-start"
  | "interview-warmup"
  | "interview-turn"
  | "interview-audio"
  | "interview-report"
  | "voice"
  | "resume-parse"
  | "resume-check"
  | "review"
  | "dream-job"
  | "other";

interface Tally {
  feature: Feature;
  userId: string | null;
  calls: number;
  input: number;
  audio: number;
  output: number;
  chars: number;
  cost: number;
  flushed: boolean;
}

const store = new AsyncLocalStorage<Tally>();

const blank = (feature: Feature, userId: string | null): Tally => ({ feature, userId, calls: 0, input: 0, audio: 0, output: 0, chars: 0, cost: 0, flushed: false });

async function write(t: Tally) {
  if (t.flushed || (t.calls === 0 && t.chars === 0)) return;
  t.flushed = true;
  const { error } = await createAdminClient().rpc("add_ai_usage", {
    p_user: t.userId,
    p_feature: t.feature,
    p_calls: t.calls,
    p_input: t.input,
    p_audio: t.audio,
    p_output: t.output,
    p_chars: t.chars,
    p_cost: Math.round(t.cost * 10000) / 10000,
  });
  // Before migration 9 runs the function is missing: say so once in a while, never fail the request.
  if (error && Math.random() < 0.05) console.warn("[meter] could not save usage:", error.message);
  if (process.env.NODE_ENV !== "production")
    console.info(`[cost] ${t.feature}: ₹${t.cost.toFixed(2)} (${t.calls} Gemini calls, ${t.input}+${t.audio} audio in, ${t.output} out, ${t.chars} voice chars)`);
}

function schedule(t: Tally) {
  try {
    after(() => write(t));
  } catch {
    // Outside a request (scripts, tests): nothing to save.
  }
}

/** Start counting this request's AI spend under `feature`. */
export function meter(feature: Feature, userId: string | null) {
  const t = blank(feature, userId);
  store.enterWith(t);
  schedule(t);
}

function current(): Tally {
  const t = store.getStore();
  if (t && !t.flushed) return t;
  // Not inside a metered request: count it alone.
  const lone = blank("other", null);
  schedule(lone);
  return lone;
}

export function recordGemini(model: string, u: GeminiUsage) {
  const t = current();
  t.calls++;
  t.input += u.input;
  t.audio += u.audio;
  t.output += u.output;
  t.cost += geminiCost(model, u);
}

/** Characters sent to Sarvam (Gemini TTS is counted as a Gemini call). */
export function recordVoice(chars: number) {
  const t = current();
  t.chars += chars;
  t.cost += voiceCost(chars);
}
