/**
 * Browser audio engine for the interview (client-only; never import from server code).
 * - Interviewer voice: Sarvam / Gemini TTS streamed from /api/tts as 16-bit PCM @ 24 kHz, played progressively.
 *   Falls back to the browser's own voice if the API fails.
 * - Microphone: one stream for the whole interview, used for the orb level, silence detection and recording.
 * - Live transcript: the browser's speech recognition (Chrome/Edge), restarted automatically.
 */


const RATE = 24000;

type RecognitionResultList = ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: RecognitionResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function rms(analyser: AnalyserNode, buf: Float32Array<ArrayBuffer>): number {
  analyser.getFloatTimeDomainData(buf);
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

function pcmToFloat(bytes: Uint8Array): Float32Array<ArrayBuffer> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float32Array(bytes.byteLength >> 1);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 32768;
  return out;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export class AudioEngine {
  ctx: AudioContext | null = null;
  private out: AnalyserNode | null = null;
  private mic: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private sources = new Set<AudioBufferSourceNode>();
  private buf = new Float32Array(1024);
  private fakeLevel = 0;
  private cache = new Map<string, Promise<AudioBuffer | null>>();
  micError: string | null = null;
  ttsFailures = 0;

  /** Must be called from a click (browsers only allow audio after a user gesture). Does not wait for the mic. */
  async init(): Promise<void> {
    this.ctx = new AudioContext();
    await this.ctx.resume();
    this.out = this.ctx.createAnalyser();
    this.out.fftSize = 1024;
    this.out.connect(this.ctx.destination);
  }

  /** Ask for the microphone. Resolves true when it is ready, false if blocked or not answered within `timeoutMs`. */
  async initMic(timeoutMs = 20000): Promise<boolean> {
    if (this.mic) return true;
    const ask = (async () => {
      try {
        this.micStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (!this.ctx) return false;
        this.mic = this.ctx.createAnalyser();
        this.mic.fftSize = 1024;
        this.ctx.createMediaStreamSource(this.micStream).connect(this.mic);
        return true;
      } catch (e) {
        this.micError = (e as Error).name === "NotAllowedError" ? "not-allowed" : "unavailable";
        return false;
      }
    })();
    const timeout = new Promise<boolean>((r) => setTimeout(() => r(false), timeoutMs));
    const ok = await Promise.race([ask, timeout]);
    if (!ok && !this.micError) this.micError = "no-response";
    return ok;
  }

  outputLevel(): number {
    if (this.fakeLevel) return this.fakeLevel;
    return this.out ? Math.min(1, rms(this.out, this.buf) * 4) : 0;
  }

  micLevel(): number {
    return this.mic ? rms(this.mic, this.buf) : 0;
  }

  // ------------------------------------------------------------ speech playback

  private async fetchPcm(text: string): Promise<Response | null> {
    try {
      const r = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!r.ok || !r.body) return null;
      return r;
    } catch {
      return null;
    }
  }

  /** A line already downloaded or downloading (prefetched while the student was pausing), if any. */
  cached(text: string): Promise<AudioBuffer | null> | undefined {
    return this.cache.get(text);
  }

  /** Download the whole line first (for prefetching the next question and short clips). */
  load(text: string): Promise<AudioBuffer | null> {
    const hit = this.cache.get(text);
    if (hit) return hit;
    const p = (async () => {
      const r = await this.fetchPcm(text);
      if (!r || !this.ctx) return null;
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (bytes.length < 2000) return null;
      return this.bufferFromPcm(bytes);
    })();
    this.cache.set(text, p);
    p.then((b) => b || this.cache.delete(text));
    return p;
  }

  bufferFromPcm(bytes: Uint8Array): AudioBuffer | null {
    if (!this.ctx) return null;
    const even = bytes.subarray(0, bytes.length - (bytes.length % 2));
    const data = pcmToFloat(even);
    const b = this.ctx.createBuffer(1, data.length, RATE);
    b.copyToChannel(data, 0);
    return b;
  }

  private startSource(buffer: AudioBuffer, when: number): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = buffer;
    src.connect(this.out!);
    src.start(when);
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
    return src;
  }

  /** Play a downloaded line. Resolves when it finishes (or is stopped). */
  play(buffer: AudioBuffer, onStart?: () => void): Promise<void> {
    if (!this.ctx) return Promise.resolve();
    return new Promise((resolve) => {
      const src = this.startSource(buffer, this.ctx!.currentTime + 0.02);
      onStart?.();
      src.addEventListener("ended", () => resolve());
    });
  }

  /** Stream a line from the API and start playing as soon as the first audio arrives. */
  async speak(text: string, onStart?: () => void): Promise<void> {
    const gen = this.gen;
    const r = await this.fetchPcm(text);
    if (gen !== this.gen) return;
    if (!r || !this.ctx) {
      this.ttsFailures++;
      return this.browserSpeak(text, onStart);
    }
    const reader = r.body!.getReader();
    let pending = new Uint8Array(0);
    let nextTime = 0;
    let started = false;
    let last: AudioBufferSourceNode | null = null;
    const MIN_BYTES = RATE * 2 * 0.12; // schedule in ~120 ms pieces
    const flush = (force: boolean) => {
      if (pending.length < (force ? 2 : MIN_BYTES)) return;
      const usable = pending.length - (pending.length % 2);
      const buffer = this.bufferFromPcm(pending.subarray(0, usable));
      pending = pending.slice(usable);
      if (!buffer) return;
      const ctx = this.ctx!;
      nextTime = Math.max(nextTime, ctx.currentTime + 0.03);
      last = this.startSource(buffer, nextTime);
      nextTime += buffer.duration;
      if (!started) {
        started = true;
        onStart?.();
      }
    };
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (gen !== this.gen) {
          // Stopped (the student cut in): drop the rest of the line.
          reader.cancel().catch(() => {});
          return;
        }
        const merged = new Uint8Array(pending.length + value.length);
        merged.set(pending);
        merged.set(value, pending.length);
        pending = merged;
        flush(false);
      }
      flush(true);
    } catch {
      /* network cut: play what we have */
    }
    if (!started) {
      this.ttsFailures++;
      return this.browserSpeak(text, onStart);
    }
    const final = last as AudioBufferSourceNode | null;
    if (final) await new Promise<void>((res) => final.addEventListener("ended", () => res()));
  }

  /** Last resort: the browser's own voice, with a simulated level for the orb. */
  private browserSpeak(text: string, onStart?: () => void): Promise<void> {
    return new Promise((resolve) => {
      if (typeof speechSynthesis === "undefined") return resolve();
      const u = new SpeechSynthesisUtterance(text);
      const voices = speechSynthesis.getVoices();
      u.voice = voices.find((v) => v.lang === "en-IN") ?? voices.find((v) => v.lang.startsWith("en")) ?? null;
      u.lang = "en-IN";
      u.rate = 0.98;
      let t: ReturnType<typeof setInterval> | null = null;
      const done = () => {
        if (t) clearInterval(t);
        this.fakeLevel = 0;
        resolve();
      };
      u.onstart = () => {
        onStart?.();
        t = setInterval(() => (this.fakeLevel = 0.25 + Math.random() * 0.35), 90);
      };
      u.onend = done;
      u.onerror = done;
      speechSynthesis.speak(u);
      setTimeout(done, 4000 + text.length * 90);
    });
  }

  /** Bumped by stopSpeaking so a line that is still streaming stops adding audio. */
  private gen = 0;

  stopSpeaking() {
    this.gen++;
    this.sources.forEach((s) => {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    });
    this.sources.clear();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    this.fakeLevel = 0;
  }

  // ------------------------------------------------------------ recording

  startRecording() {
    if (!this.micStream || typeof MediaRecorder === "undefined") return;
    const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
    this.chunks = [];
    try {
      this.recorder = new MediaRecorder(this.micStream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
      this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
      this.recorder.start(1000);
    } catch {
      this.recorder = null;
    }
  }

  stopRecording(): Promise<Blob | null> {
    const rec = this.recorder;
    if (!rec || rec.state === "inactive") return Promise.resolve(null);
    return new Promise((resolve) => {
      rec.onstop = () => resolve(this.chunks.length ? new Blob(this.chunks, { type: rec.mimeType }) : null);
      rec.stop();
    });
  }

  close() {
    this.stopSpeaking();
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
  }
}

// ---------------------------------------------------------------- live transcript

export function recognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/** Browser speech recognition that keeps running until stop() and exposes final + interim text. */
export class Transcriber {
  private rec: Recognition | null = null;
  private active = false;
  final = "";
  interim = "";
  lastResultAt = 0;
  /** When recognition last closed a sentence with nothing pending: it heard the speaker finish. */
  lastFinalAt = 0;
  error: string | null = null;
  onChange: (() => void) | null = null;

  /** reset=false resumes after a pause and keeps the words heard so far. */
  start(reset = true) {
    if (reset) {
      this.final = "";
      this.interim = "";
    }
    this.error = null;
    this.active = true;
    this.spawn();
  }

  private spawn() {
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) this.final = `${this.final} ${r[0].transcript}`.trim();
        else interim += r[0].transcript;
      }
      this.interim = interim.trim();
      this.lastResultAt = Date.now();
      if (!this.interim) this.lastFinalAt = this.lastResultAt;
      this.onChange?.();
    };
    rec.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") this.error = e.error;
    };
    rec.onend = () => {
      // Chrome ends recognition on its own after silence or ~60 s; restart while we still want it.
      if (this.interim) {
        this.final = `${this.final} ${this.interim}`.trim();
        this.interim = "";
      }
      if (this.active && !this.error) setTimeout(() => this.active && this.spawn(), 50);
    };
    this.rec = rec;
    try {
      rec.start();
    } catch {
      /* already started */
    }
  }

  get text(): string {
    return `${this.final} ${this.interim}`.trim();
  }

  /** Stop and wait briefly (default 500 ms) for the last words to be finalised. */
  async stop(waitMs = 500): Promise<string> {
    this.active = false;
    const rec = this.rec;
    if (rec) {
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, waitMs);
        rec.onend = () => {
          clearTimeout(t);
          resolve();
        };
        try {
          rec.stop();
        } catch {
          resolve();
        }
      });
    }
    const text = this.text;
    this.rec = null;
    return text;
  }
}
