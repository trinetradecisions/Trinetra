/**
 * What one AI call costs, in rupees. Used by the cost meter (lib/meter.ts) and the margin check.
 * Prices are list prices per 1M tokens in US dollars (Gemini API paid tier, checked 2026-12-18); unknown models are
 * charged at the dearest rate so the meter never under-reports. Foreign digital services bought by an unregistered
 * individual carry 18% GST, so it is added to Gemini too.
 *   USD_INR                  rupees per dollar (default 93)
 *   SARVAM_RATE_PER_1000     Sarvam Bulbul v4 Flash, ₹ per 1,000 characters before GST: 2.00 pay as you go (default),
 *                            1.85 Pro, 1.70 Growth, 1.60 Business (prepaid plans: ₹9,999 / ₹49,999 / ₹1,99,999 a month)
 */

interface Rate {
  input: number;
  audio: number;
  output: number;
}

const LITE: Rate = { input: 0.25, audio: 0.5, output: 1.5 };
const FLASH: Rate = { input: 1.5, audio: 1.5, output: 9 };
const TTS: Rate = { input: 0.5, audio: 0.5, output: 10 };

export function rateFor(model: string): Rate {
  if (/tts/.test(model)) return TTS;
  if (/flash-lite/.test(model)) return LITE;
  return FLASH;
}

export const GST = 0.18;
export const usdInr = () => Number(process.env.USD_INR) || 93;
export const sarvamRate = () => Number(process.env.SARVAM_RATE_PER_1000) || 2;

export interface GeminiUsage {
  /** Text and image input tokens. */
  input: number;
  /** Audio input tokens (25 per second). */
  audio: number;
  /** Reply tokens, thinking included (both are billed as output). */
  output: number;
}

/** Rupees, GST included. */
export function geminiCost(model: string, u: GeminiUsage) {
  const r = rateFor(model);
  return ((u.input * r.input + u.audio * r.audio + u.output * r.output) / 1e6) * usdInr() * (1 + GST);
}

/** Rupees, GST included. */
export const voiceCost = (chars: number, ratePer1000 = sarvamRate()) => (chars / 1000) * ratePer1000 * (1 + GST);
