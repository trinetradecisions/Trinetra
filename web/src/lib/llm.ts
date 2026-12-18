/**
 * Gemini layer (Google AI Studio key). Server-only.
 * - generateJson: text/JSON calls on a "fast" model (live turns) or a "smart" model (planning, report),
 *   each with a fallback chain for retired, rate-limited or overloaded models.
 * - streamSpeech: interviewer voice (Sarvam Bulbul first, Gemini TTS as backup), streamed as raw 16-bit PCM (24 kHz mono).
 * Without GEMINI_API_KEY the app runs in offline mode (callers catch the thrown error).
 */
import "server-only";
import { recordGemini, recordVoice } from "./meter";
import { DEFAULT_VOICE } from "./voices";

export type Provider = "gemini" | "offline";
/** fast = live turns, plan = interview planning (quick but longer output), smart = final report. */
export type Tier = "fast" | "plan" | "smart";

export function activeProvider(): Provider {
  return process.env.GEMINI_API_KEY ? "gemini" : "offline";
}

const API = "https://generativelanguage.googleapis.com/v1beta/models";

function chain(tier: Tier): string[] {
  const lists: Record<Tier, (string | undefined)[]> = {
    fast: [process.env.GEMINI_FAST_MODEL, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-lite-latest"],
    plan: [process.env.GEMINI_PLAN_MODEL, "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash"],
    smart: [process.env.GEMINI_MODEL, "gemini-3.5-flash", "gemini-3.8-flash", "gemini-flash-latest", "gemini-3.1-flash-lite"],
  };
  return [...new Set(lists[tier].filter((m): m is string => !!m))];
}
const TIMEOUT_MS: Record<Tier, number> = { fast: 8000, plan: 20000, smart: 45000 };

/** Models that failed recently (404 retired, 429 rate limit, 503 overloaded) are skipped for a while. */
const coolDown = new Map<string, number>();
const lastUsed: Record<Tier, string | null> = { fast: null, plan: null, smart: null };

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

interface JsonOptions {
  tier?: Tier;
  /** Extra parts sent before the user text, e.g. audio or a PDF. */
  parts?: Part[];
  temperature?: number;
  /** JSON Schema the reply must follow (Gemini structured output: the model cannot return invalid JSON). */
  schema?: Record<string, unknown>;
  /** Start the next model in parallel if no reply after this many ms (default: tier setting). */
  hedgeMs?: number;
  /** Give up after this many ms in total (callers fall back to offline logic). */
  deadlineMs?: number;
  /** Thinking effort (default: low on the smart tier, minimal otherwise). */
  thinking?: "minimal" | "low";
  /** Per-model time limit in ms (default: the tier's). */
  timeoutMs?: number;
}

interface CallCfg {
  thinking: "minimal" | "low";
  timeoutMs: number;
}

type GeminiReply = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    promptTokensDetails?: { modality?: string; tokenCount?: number }[];
  };
};

/** Count what a reply cost (the meter adds it to the request's total). */
function meterReply(model: string, data: GeminiReply) {
  const u = data.usageMetadata;
  if (!u) return;
  const audio = (u.promptTokensDetails ?? []).filter((d) => d.modality === "AUDIO").reduce((s, d) => s + (d.tokenCount ?? 0), 0);
  recordGemini(model, {
    input: Math.max(0, (u.promptTokenCount ?? 0) - audio),
    audio,
    output: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
  });
}

async function post(model: string, key: string, body: unknown, think: boolean, cfg: CallCfg, signal?: AbortSignal) {
  const b = body as { generationConfig: Record<string, unknown> };
  const generationConfig = think ? { ...b.generationConfig, thinkingConfig: { thinkingLevel: cfg.thinking } } : b.generationConfig;
  const timeout = AbortSignal.timeout(cfg.timeoutMs);
  return fetch(`${API}/${model}:generateContent`, {
    method: "POST",
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ ...b, generationConfig }),
  });
}

/** One model, one try. Resolves with the reply text; throws (and cools the model down) on failure. */
async function tryModel(model: string, key: string, body: unknown, cfg: CallCfg, signal?: AbortSignal): Promise<string> {
  let res: Response;
  try {
    res = await post(model, key, body, true, cfg, signal);
    if (res.status === 400) {
      const txt = await res.text();
      if (!/thinking/i.test(txt)) throw new Error(`${model} 400: ${txt.slice(0, 200)}`);
      res = await post(model, key, body, false, cfg, signal);
    }
  } catch (e) {
    if (signal?.aborted) throw new Error(`${model}: cancelled`);
    if ((e as Error).message.startsWith(model)) throw e;
    // Timed out or network error.
    coolDown.set(model, Date.now() + 30_000);
    throw new Error(`${model}: ${(e as Error).name}`);
  }
  if (!res.ok) {
    const msg = `${model} ${res.status}: ${(await res.text()).slice(0, 200)}`;
    if ([404, 429, 500, 503, 504].includes(res.status)) coolDown.set(model, Date.now() + (res.status === 404 ? 3_600_000 : 60_000));
    throw new Error(msg);
  }
  const data = (await res.json()) as GeminiReply;
  meterReply(model, data);
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
}

/** Free-tier latency swings a lot: for live turns, if the first model is slow, ask a second one and take the first reply. */
const HEDGE_MS: Partial<Record<Tier, number>> = { fast: 2000 };

/** Ask Gemini for a JSON object. Throws on failure so callers can fall back to offline logic. */
export async function generateJson<T>(system: string, user: string, opts: JsonOptions = {}): Promise<T> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("no GEMINI_API_KEY");
  const tier = opts.tier ?? "smart";
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [...(opts.parts ?? []), { text: user }] }],
    generationConfig: {
      temperature: opts.temperature ?? 0.5,
      responseMimeType: "application/json",
      ...(opts.schema ? { responseJsonSchema: opts.schema } : {}),
    },
  };
  const now = Date.now();
  const ready = chain(tier).filter((m) => (coolDown.get(m) ?? 0) < now);
  const queue = ready.length ? ready : chain(tier);
  const t0 = Date.now();
  const tried: string[] = [];
  const errors: string[] = [];
  // Hedging starts a second model when the first is slow: good on the free tier, but on a paid key it can double
  // the bill for slow calls. GEMINI_HEDGE=off turns it off (live turns keep it unless set to "none").
  const hedgeEnv = process.env.GEMINI_HEDGE;
  const hedge = hedgeEnv === "none" || (hedgeEnv === "off" && tier !== "fast") ? undefined : (opts.hedgeMs ?? HEDGE_MS[tier]);
  const stop = new AbortController();
  const cfg: CallCfg = { thinking: opts.thinking ?? (tier === "smart" ? "low" : "minimal"), timeoutMs: opts.timeoutMs ?? TIMEOUT_MS[tier] };

  const result = await new Promise<{ value: T } | null>((resolve) => {
    let running = 0;
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const launch = () => {
      const model = queue.shift();
      if (!model || done) return false;
      tried.push(model);
      running++;
      tryModel(model, key, body, cfg, stop.signal).then(
        (t) => {
          if (done) return;
          let value: T;
          try {
            value = parseJson<T>(t);
          } catch {
            // Broken JSON (e.g. a long reply cut short): count it as a failed model and try the next one.
            running--;
            errors.push(`${model}: invalid JSON`);
            if (!launch() && running === 0) {
              done = true;
              clearTimeout(timer);
              resolve(null);
            }
            return;
          }
          done = true;
          clearTimeout(timer);
          lastUsed[tier] = model;
          stop.abort();
          resolve({ value });
        },
        (e: Error) => {
          running--;
          if (done) return;
          errors.push(e.message);
          if (!launch() && running === 0) {
            done = true;
            clearTimeout(timer);
            resolve(null);
          }
        },
      );
      return true;
    };
    launch();
    if (hedge) timer = setTimeout(() => !done && launch(), hedge);
    if (opts.deadlineMs)
      setTimeout(() => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        errors.push(`deadline ${opts.deadlineMs} ms`);
        stop.abort();
        resolve(null);
      }, opts.deadlineMs);
  });

  if (result === null) throw new Error(`Gemini failed: ${errors.join(" | ").slice(0, 400) || "no model tried"}`);
  if (process.env.NODE_ENV !== "production" || tried.length > 1)
    console.info(`[gemini] ${tier} ${tried.join(" + ")} -> ${lastUsed[tier]} ${Date.now() - t0} ms`);
  return result.value;
}

export function parseJson<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
    throw new Error("LLM did not return JSON");
  }
}

export function currentModels() {
  return { ...lastUsed, tts: ttsOrder().map((p) => (p === "sarvam" ? `sarvam:${sarvamSpeaker()}` : `gemini:${ttsModel()}`)) };
}

// ---------------------------------------------------------------- text-to-speech

type TtsProvider = "sarvam" | "gemini";
/** Sarvam (Indian voices, fast, paid per character) first when its key is set; Gemini TTS as the backup. */
function ttsOrder(): TtsProvider[] {
  const pref = process.env.TTS_PROVIDER === "gemini" ? "gemini" : process.env.SARVAM_API_KEY ? "sarvam" : "gemini";
  const all: TtsProvider[] = pref === "sarvam" ? ["sarvam", "gemini"] : ["gemini", "sarvam"];
  return all.filter((p) => (p === "sarvam" ? !!process.env.SARVAM_API_KEY : !!process.env.GEMINI_API_KEY));
}
const ttsCoolDown = new Map<TtsProvider, number>();

/**
 * Stream speech for `text` as raw PCM (s16le, 24 kHz, mono), trying each voice provider in turn.
 * Resolves once a provider has accepted the request, so a failure can still become an HTTP error.
 */
export async function streamSpeech(text: string): Promise<ReadableStream<Uint8Array>> {
  const order = ttsOrder();
  const ready = order.filter((p) => (ttsCoolDown.get(p) ?? 0) < Date.now());
  let lastErr = "no voice provider configured";
  for (const p of ready.length ? ready : order) {
    try {
      const stream = p === "sarvam" ? await sarvamSpeech(text) : await geminiSpeech(text);
      if (p === "sarvam") recordVoice(text.length);
      return stream;
    } catch (e) {
      lastErr = (e as Error).message;
      // Out of quota / rate limited: stop trying this provider for a while.
      const status = Number(/\b(\d{3})\b/.exec(lastErr)?.[1]);
      ttsCoolDown.set(p, Date.now() + ([402, 429].includes(status) ? 10 * 60_000 : 30_000));
      console.warn(`TTS ${p} failed: ${lastErr.slice(0, 160)}`);
    }
  }
  throw new Error(lastErr);
}

const sarvamSpeaker = () => process.env.SARVAM_TTS_SPEAKER || DEFAULT_VOICE.speaker;

/** The single interviewer voice: DEFAULT_VOICE, or the SARVAM_TTS_* overrides from the environment. */
async function sarvamSpeech(text: string): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch("https://api.sarvam.ai/text-to-speech/stream", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json", "api-subscription-key": process.env.SARVAM_API_KEY ?? "" },
    body: JSON.stringify({
      text,
      language_code: "en-IN",
      model: process.env.SARVAM_TTS_MODEL || DEFAULT_VOICE.model,
      speaker: sarvamSpeaker(),
      pace: Number(process.env.SARVAM_TTS_PACE) || DEFAULT_VOICE.pace,
      // Low randomness keeps the voice the same from one sentence to the next.
      temperature: Number(process.env.SARVAM_TTS_TEMPERATURE) || 0.2,
      speech_sample_rate: 24000,
      output_audio_codec: "linear16",
    }),
  });
  if (!res.ok || !res.body) throw new Error(`Sarvam TTS ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.body;
}

const ttsModel = () => process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";
const ttsVoice = () => process.env.GEMINI_TTS_VOICE || "Achernar";
const ttsStyle = () => process.env.GEMINI_TTS_STYLE ?? "[calm, warm, professional Indian English accent, natural pace]";

async function geminiSpeech(text: string): Promise<ReadableStream<Uint8Array>> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("no GEMINI_API_KEY");
  const res = await fetch(`${API}/${ttsModel()}:streamGenerateContent?alt=sse`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${ttsStyle()} ${text}`.trim() }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: ttsVoice() } } },
      },
    }),
  });
  if (!res.ok || !res.body) throw new Error(`Gemini TTS ${res.status}: ${(await res.text()).slice(0, 200)}`);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        const nl = buffer.indexOf("\n");
        if (nl >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line.startsWith("data:")) continue;
          try {
            const d = JSON.parse(line.slice(5)) as {
              candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] } }[];
            };
            const chunks = (d.candidates?.[0]?.content?.parts ?? [])
              .map((p) => p.inlineData?.data)
              .filter((x): x is string => !!x)
              .map((b64) => new Uint8Array(Buffer.from(b64, "base64")));
            if (chunks.length) {
              chunks.forEach((c) => controller.enqueue(c));
              return;
            }
          } catch {
            /* ignore malformed event */
          }
          continue;
        }
        const { value, done } = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        buffer += value;
      }
    },
    cancel() {
      reader.cancel().catch(() => {});
    },
  });
}
