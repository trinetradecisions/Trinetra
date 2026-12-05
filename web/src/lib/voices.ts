/**
 * The interviewer's voice. ONE voice system-wide, chosen on the server: students cannot pick or change it
 * (the old /voices picker was removed). Sarvam Bulbul v4-flash, about ₹2 per 1,000 characters (excluding GST).
 * To change it for everyone, edit DEFAULT_VOICE or set SARVAM_TTS_MODEL / SARVAM_TTS_SPEAKER / SARVAM_TTS_PACE in .env.local.
 */

export interface Voice {
  model: "bulbul:v4-flash" | "bulbul:v3";
  speaker: string;
  /** Speaking speed, 0.8 to 1.4 (1 = normal). */
  pace: number;
}

/** "Simran (calm)": soft female voice the owner chose after trialling the Bulbul voices. */
export const DEFAULT_VOICE: Voice = { model: "bulbul:v4-flash", speaker: "simran_en_therapist", pace: 1.1 };

export const voiceId = (v: Voice) => `${v.model}/${v.speaker}/${v.pace}`;
