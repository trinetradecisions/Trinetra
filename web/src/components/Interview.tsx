"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import Orb, { type OrbMode } from "./Orb";
import { Badge, Button, ButtonLink, Card, Logo } from "./ui";
import { LEVEL_LABEL } from "@/lib/db";
import { useWakeLock } from "@/lib/use-wake-lock";
import { AudioEngine, Transcriber, blobToBase64, recognitionSupported } from "@/lib/audio";
import { INTERVIEWER, LETS_START, greetingFor } from "@/lib/greeting";
import { DEFAULT_VOICE, voiceId } from "@/lib/voices";
import type { CodeSubmission } from "@/lib/code";
import type { Delivery, Notes, PastMemory, PlannedQuestion, Profile, Report, SavedInterview, Turn, TurnMetrics } from "@/lib/types";

// The editor and language packs load only when the code panel is first opened.
const CodePanel = dynamic(() => import("./CodePanel"), {
  ssr: false,
  loading: () => <div className="glass-strong h-72 w-full max-w-3xl animate-pulse rounded-[24px]" />,
});

/** Programming in the skills or a software track: the student can open the code panel any time. */
const CODES = /\b(python|java|c\+\+|javascript|typescript|programming|coding|dsa|golang|kotlin)\b/i;

type Phase = "ready" | "loading" | "speaking" | "listening" | "thinking" | "scoring" | "error";

interface Current {
  qid: string;
  kind: PlannedQuestion["kind"];
  topic: string;
  question: string;
  source: string;
  key_points: string[];
  isFollowUp: boolean;
}

interface Answer {
  text: string;
  durationSec: number;
  blob: Blob | null;
  typed: boolean;
  skipped: boolean;
  /** How long we waited in silence before deciding the answer was over (ms). */
  silenceMs: number;
  /** Mic level counted as voice in this room (for spotting the student starting again). */
  threshold?: number;
}

interface NextOut {
  action: "follow_up" | "next" | "repeat" | "clarify";
  say: string;
  question: string | null;
  notes: Notes;
  drop_topic?: boolean;
  /** The planned next question reworded to follow on from the answer. */
  next_question?: string | null;
}

// Short reactions recorded once in the interviewer's voice and reused (free after the first time).
const ACK_CLIPS = ["Hmm, okay.", "Okay.", "I see.", "Mm-hmm."];
const NUDGE = "Take your time, there's no hurry.";
const CLIP_KEY = "mockpanel.clips.v6"; // + the voice id, so each voice keeps its own clips
const ACK_LIKE = /^(ok(ay)?|hmm+|alright|right|fine|sure|got it|i see|mm-?hmm)[\s,.!]*((okay|fine|thank you|thanks)[.!]?)?$/i;
// If the student stops on one of these words they are probably still thinking: wait longer.
/** The student signs off ("that's it", "I'm done"): end the turn almost at once. */
const SIGN_OFF = /\b(that'?s it|that'?s all|that is all|i'?m done|i am done|that'?s my answer|that'?s about it|thank you|thanks)[\s.!]*$/i;
const TRAILING = /\b(and|so|because|but|like|then|the|a|an|of|to|with|which|that|um+|uh+|basically|actually|also|is|was)$/i;

/** A failed request; a 429 carries the server's own "please wait" message. */
class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) {
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    throw new HttpError(r.status, (r.status === 429 || r.status === 402) && j.error ? j.error : `${url} ${r.status}`);
  }
  return (await r.json()) as T;
}

const GENERIC = new Set(
  "what which when where why how your you about with have that this they them tell explain describe give example there their from into were was did does used using use project projects application app work worked working part role kind thing things some more just also okay data team those these through been would could should exact exactly specific specifically any all other like".split(" "),
);
/** Distinctive words of a question (for "same ground" checks after a skip). */
const keyWords = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9+# ]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !GENERIC.has(w))
      .map((w) => w.replace(/(ing|ed|es|s)$/, "")),
  );

/**
 * Close enough to reuse a reply prepared during a pause: speech recognition polishes its final text a little
 * (case, punctuation, a word or two), which does not change what the interviewer should say.
 */
const sameText = (a: string, b: string) => {
  const w = (x: string) => x.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
  const x = w(a);
  const y = w(b);
  if (!x.length || !y.length) return x.length === y.length;
  const inY = new Set(y);
  const inX = new Set(x);
  const missing = x.filter((t) => !inY.has(t)).length;
  const added = y.filter((t) => !inX.has(t)).length;
  return missing + added <= Math.max(2, Math.round(y.length * 0.08));
};

const bytesToB64 = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
const b64ToBytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export interface InterviewDone {
  /** Saved interview id (null if saving failed: then `saved` is shown inline). */
  id: string | null;
  saved: SavedInterview;
}

/**
 * The live voice interview. The profile shown here is read on the server from the database; the server plans and scores
 * from the database too, so nothing the browser sends can change who the student is.
 */
export default function Interview({
  profile,
  past,
  level,
  focus,
  dreamJob = null,
  creditsLeft = null,
  taster = false,
  onDone,
  onQuit,
}: {
  profile: Profile;
  past: PastMemory | null;
  level: 1 | 2 | 3;
  focus: string[];
  dreamJob?: { title: string; company: string } | null;
  creditsLeft?: number | null;
  taster?: boolean;
  onDone: (d: InterviewDone) => void;
  onQuit: () => void;
}) {
  const [phase, setPhaseState] = useState<Phase>("ready");
  // Keep the phone screen on for the whole interview.
  useWakeLock(phase !== "ready" && phase !== "error");
  const [needCredits, setNeedCredits] = useState(false);
  const isTaster = useRef(false);
  const [caption, setCaption] = useState("");
  const [live, setLive] = useState("");
  const [progress, setProgress] = useState({ i: 0, n: 0 });
  const [textMode, setTextMode] = useState(false);
  const [typed, setTyped] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [captions, setCaptions] = useState(true);
  const [orbSize, setOrbSize] = useState(320);
  const [micBlocked, setMicBlocked] = useState(false);
  const [answered, setAnswered] = useState(0);
  const [codeOpen, setCodeOpenState] = useState(false);
  const [codeMounted, setCodeMounted] = useState(false);
  const [codingAsked, setCodingAsked] = useState(false);

  const phaseRef = useRef<Phase>("ready");
  const engine = useRef<AudioEngine | null>(null);
  const plan = useRef<PlannedQuestion[]>([]);
  const mainIdx = useRef(0);
  const cur = useRef<Current | null>(null);
  const turns = useRef<Turn[]>([]);
  const notes = useRef<Notes>({ claims: [], weak: [], covered: [], revisit: [] });
  const fuThisQ = useRef(0);
  const fuTotal = useRef(0);
  const clips = useRef(new Map<string, AudioBuffer>());
  const prefetched = useRef(new Map<number, Promise<AudioBuffer | null>>());
  const analyses = useRef<Promise<void>[]>([]);
  const pendingGap = useRef<{ endAt: number; idx: number; silenceMs: number; replyMs: number; specHit: boolean; ack: boolean } | null>(
    null,
  );
  const stopped = useRef(false);
  const finishing = useRef(false);
  const skipNow = useRef(false);
  const textModeRef = useRef(false);
  const typedResolve = useRef<((t: string) => void) | null>(null);
  /** While the code panel is open, silence does not end the answer (the student is typing code). */
  const codingRef = useRef(false);
  const codeSubmitNow = useRef(false);
  const pendingCode = useRef<CodeSubmission | null>(null);
  /** "I wasn't finished": undo the reply and keep listening (button, or the student simply talking again). */
  const resumeNow = useRef(false);
  const wake = useRef<(() => void) | null>(null);
  const [canResume, setCanResume] = useState(false);

  const setCodeOpen = (open: boolean) => {
    codingRef.current = open;
    setCodeOpenState(open);
    if (open) setCodeMounted(true);
  };

  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };

  useEffect(() => {
    stopped.current = false; // React may mount twice in development; undo the first cleanup.
    const fit = () => setOrbSize(Math.max(200, Math.min(360, Math.floor(Math.min(window.innerWidth * 0.8, window.innerHeight * 0.4)))));
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      stopped.current = true;
      engine.current?.close();
    };
  }, []);

  const level0 = useCallback(() => {
    const e = engine.current;
    if (!e) return 0;
    return phaseRef.current === "listening" ? Math.min(1, e.micLevel() * 7) : e.outputLevel();
  }, []);

  // ------------------------------------------------------------ speaking

  const say = async (text: string, buffer?: AudioBuffer | null) => {
    if (stopped.current || !text.trim()) return;
    const e = engine.current!;
    setCaption(text);
    setPhase("speaking");
    const onStart = () => {
      const g = pendingGap.current;
      if (g && turns.current[g.idx]) {
        const gap = Date.now() - g.endAt;
        turns.current[g.idx] = { ...turns.current[g.idx], gapMs: gap };
        const line = `answer ${g.idx + 1}: silence wait ${g.silenceMs} ms, reply ready +${g.replyMs} ms (${g.specHit ? "prepared during pause" : "asked after answer"}), voice started +${gap} ms after the answer ended${g.ack ? ", filler clip played" : ""}`;
        console.info(`[latency] ${line}`);
        void fetch("/api/log", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ line }) }).catch(() => {});
      }
      pendingGap.current = null;
    };
    const ready = buffer ?? (await (e.cached(text) ?? Promise.resolve(null)));
    if (stopped.current || resumeNow.current) return;
    if (ready) await e.play(ready, onStart);
    else await e.speak(text, onStart);
  };

  const playClip = (text: string): Promise<void> => {
    const b = clips.current.get(text);
    return b && engine.current ? engine.current.play(b) : Promise.resolve();
  };

  const clipKey = () => `${CLIP_KEY}:${voiceId(DEFAULT_VOICE)}`;

  /** Load the short reaction clips, from browser storage if we already made them. */
  const loadClips = async () => {
    const e = engine.current!;
    let stored: Record<string, string> = {};
    try {
      stored = JSON.parse(localStorage.getItem(clipKey()) ?? "{}");
    } catch {
      /* ignore */
    }
    for (const text of [...ACK_CLIPS, NUDGE]) {
      if (stopped.current) return;
      try {
        let bytes: Uint8Array | null = stored[text] ? b64ToBytes(stored[text]) : null;
        if (!bytes) {
          const r = await fetch("/api/tts", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ text }),
          });
          if (!r.ok) continue;
          bytes = new Uint8Array(await r.arrayBuffer());
          if (bytes.length < 2000) continue;
          stored[text] = bytesToB64(bytes);
          try {
            // Keep only the current voice's clips (each voice is ~0.3 MB of browser storage).
            Object.keys(localStorage)
              .filter((k) => k.startsWith("mockpanel.clips") && k !== clipKey())
              .forEach((k) => localStorage.removeItem(k));
            localStorage.setItem(clipKey(), JSON.stringify(stored));
          } catch {
            /* storage full: keep in memory only */
          }
        }
        const buf = e.bufferFromPcm(bytes);
        if (buf) clips.current.set(text, buf);
      } catch {
        /* skip this clip */
      }
    }
  };

  // ------------------------------------------------------------ listening (no "I'm done" button)

  /** `onPause` fires when the student pauses mid-answer, so the reply can be prepared before they finish. */
  const listen = (onPause?: (text: string) => void): Promise<Answer> =>
    new Promise((resolve) => {
      const e = engine.current!;
      setLive("");
      setTyped("");
      setPhase("listening");
      skipNow.current = false;
      codeSubmitNow.current = false;
      if (textModeRef.current) {
        const started = Date.now();
        typedResolve.current = (t) =>
          resolve({ text: t, durationSec: (Date.now() - started) / 1000, blob: null, typed: true, skipped: !t, silenceMs: 0 });
        return;
      }
      const useRec = recognitionSupported();
      const tr = new Transcriber();
      tr.onChange = () => setLive(tr.text);
      if (useRec) tr.start();
      e.startRecording();
      const startAt = Date.now();
      let floorMin = Infinity;
      let threshold = 0.015;
      let hasSpoken = false;
      let firstVoice = 0;
      let lastVoice = 0;
      let nudged = false;
      let ignoreUntil = 0;
      let done = false;
      let lastSpec = "";
      let specs = 0;

      const finish = async (skipped = false) => {
        if (done) return;
        done = true;
        clearInterval(timer);
        // Don't wait long for recognition to "finalise": the words are already in the live text.
        const text = useRec ? await tr.stop(150) : "";
        const blob = await e.stopRecording();
        resolve({
          text: skipped ? "" : text,
          durationSec: hasSpoken ? Math.max(1, (lastVoice - firstVoice) / 1000) : 0,
          blob: skipped ? null : blob,
          typed: false,
          skipped,
          silenceMs: hasSpoken ? Date.now() - lastVoice : 0,
          threshold,
        });
      };

      const nudge = async () => {
        const clip = clips.current.get(NUDGE);
        if (!clip) return;
        if (useRec) await tr.stop();
        setCaption(NUDGE);
        ignoreUntil = Date.now() + clip.duration * 1000 + 600;
        await e.play(clip);
        if (!done && useRec) tr.start(false);
      };

      const timer = setInterval(() => {
        if (stopped.current) return void finish(true);
        if (skipNow.current) return void finish(true);
        if (codeSubmitNow.current) return void finish();
        const now = Date.now();
        const lv = e.micLevel();
        if (now - startAt < 400) {
          // The quietest moment is the room's noise. An average included the student's own voice when they started at
          // once, which set the bar so high that softer words counted as silence and answers were cut off.
          floorMin = Math.min(floorMin, lv);
          threshold = Math.min(0.03, Math.max(0.012, floorMin * 3));
          return;
        }
        if (now < ignoreUntil) return;
        if (lv > threshold) {
          if (!hasSpoken) firstVoice = now;
          hasSpoken = true;
          lastVoice = now;
        }
        // New words from recognition also mean they are still talking (it lags, which only makes us wait a bit longer).
        if (tr.lastResultAt > lastVoice) {
          if (!hasSpoken) firstVoice = now;
          hasSpoken = true;
          lastVoice = tr.lastResultAt;
        }
        if (hasSpoken) {
          const text = tr.text;
          const words = text ? text.split(/\s+/).length : 0;
          // Balance: 1.5 s cut people off, 2.5-4.5 s felt like waiting to be told "I'm done". Now: end quickly when the
          // sentence is complete (recognition closed it), wait longer only when it is clearly unfinished. Ending too
          // early is cheap: talking again takes the reply back (see watchForMore).
          const closed = useRec && !tr.interim && tr.lastFinalAt >= lastVoice - 300;
          let need = words < 6 ? 2000 : closed ? 900 : 1400;
          if (TRAILING.test(text)) need = 2600;
          if (useRec && !text) need = 3000;
          if (SIGN_OFF.test(text) && words >= 3) need = 500;
          // Start preparing the reply during the pause. A new guess only when 3+ new words came in (max 6 per answer).
          const specWords = lastSpec ? lastSpec.split(/\s+/).length : 0;
          if (onPause && words >= 2 && now - lastVoice > 700 && (!lastSpec || words - specWords >= 3) && specs < 6) {
            lastSpec = text;
            specs++;
            onPause(text);
          }
          if (now - lastVoice > need && !codingRef.current) void finish();
        } else if (!codingRef.current) {
          if (!nudged && now - startAt > 15000) {
            nudged = true;
            void nudge();
          }
          if (now - startAt > 45000) void finish();
        }
      }, 100);
    });

  // ------------------------------------------------------------ interview flow

  const analyze = async (blob: Blob | null, question: string): Promise<Delivery | null> => {
    if (!blob || blob.size < 1500 || blob.size > 6_000_000) return null;
    try {
      const audio = await blobToBase64(blob);
      const r = await post<{ delivery: Delivery | null }>("/api/interview/analyze", { audio, mime: blob.type || "audio/webm", question });
      return r.delivery;
    } catch {
      return null;
    }
  };

  /** Ask planned question `i`. A lead-in (bridge line) is spoken in the same breath, as one recording. */
  const askMain = async (i: number, lead = "") => {
    if (resumeNow.current) return;
    mainIdx.current = i;
    fuThisQ.current = 0;
    const p = plan.current[i];
    cur.current = { qid: p.id, kind: p.kind, topic: p.topic, question: p.q, source: p.source, key_points: p.key_points, isFollowUp: false };
    if (p.kind === "coding") {
      setCodingAsked(true);
      setCodeOpen(true);
    }
    setProgress({ i: i + 1, n: plan.current.length });
    const buf = lead ? null : await (prefetched.current.get(i) ?? Promise.resolve(null));
    const nxt = plan.current[i + 1];
    if (nxt && engine.current) prefetched.current.set(i + 1, engine.current.load(nxt.q));
    await say(lead ? `${lead} ${p.q}` : p.q, buf);
  };

  const finishInterview = async () => {
    if (finishing.current) return;
    finishing.current = true;
    stopped.current = true;
    engine.current?.stopSpeaking();
    if (!turns.current.length) return onQuit();
    setPhase("scoring");
    setCaption("Thank you. Give me a moment to put your feedback together.");
    await Promise.race([Promise.all(analyses.current), new Promise((r) => setTimeout(r, 12000))]);
    try {
      const data = await post<{ id: string | null; report: Report; metrics: TurnMetrics[] }>("/api/interview/report", {
        turns: turns.current,
        plan: plan.current,
      });
      engine.current?.close();
      onDone({
        id: data.id,
        saved: { id: data.id ?? `${Date.now()}`, createdAt: new Date().toISOString(), profile, turns: turns.current, metrics: data.metrics, report: data.report },
      });
    } catch {
      finishing.current = false;
      setErrorMsg("Scoring failed. Your answers are safe here: try again.");
      setPhase("error");
    }
  };

  const makeTurn = (q: Current, text: string, ans?: Answer): Turn => ({
    qid: q.qid,
    kind: q.kind,
    topic: q.topic,
    question: q.question,
    source: q.source,
    isFollowUp: q.isFollowUp,
    key_points: q.key_points,
    answer: text,
    durationSec: Math.round(ans?.durationSec ?? 0),
    answeredBy: ans?.typed ? "text" : "voice",
    delivery: null,
  });

  const askNext = (turn: Turn, skipped: boolean): Promise<NextOut> => {
    const nextPlanned = plan.current[mainIdx.current + 1];
    return post<NextOut>("/api/interview/next", {
      profile,
      notes: notes.current,
      turn,
      recent: turns.current.slice(-3).map((t) => ({ q: t.question, a: t.answer })),
      asked: turns.current.map((t) => t.question).slice(-14),
      nextQuestion: nextPlanned ? { q: nextPlanned.q, topic: nextPlanned.topic, source: nextPlanned.source } : null,
      followUpsThisQ: fuThisQ.current,
      followUpsTotal: fuTotal.current,
      taster: isTaster.current,
      skipped,
      level,
    });
  };

  /**
   * After a skip or "I don't know", drop the remaining planned questions on the same ground: same topic or source as the
   * current main question, or sharing two or more key words with the question that was skipped (e.g. a follow-up).
   * Returns true if the next question changed.
   */
  const dropTopic = (skippedQuestion: string): boolean => {
    const here = plan.current[mainIdx.current];
    if (!here) return false;
    const t = here.topic.toLowerCase();
    const src = here.source.toLowerCase();
    const skippedWords = keyWords(`${skippedQuestion} ${here.kind === "intro" ? "" : here.topic}`);
    const sameGround = (p: PlannedQuestion) => {
      if (p.topic.toLowerCase() === t || (p.kind === here.kind && p.source.toLowerCase() === src)) return true;
      const w = keyWords(`${p.topic} ${p.source} ${p.q}`);
      return [...skippedWords].filter((x) => w.has(x)).length >= 2;
    };
    const before = plan.current[mainIdx.current + 1];
    const keep = plan.current.filter((p, i) => i <= mainIdx.current || !sameGround(p));
    if (keep.length === plan.current.length) return false;
    plan.current = keep;
    prefetched.current.clear();
    const nxt = keep[mainIdx.current + 1];
    if (nxt && engine.current) prefetched.current.set(mainIdx.current + 1, engine.current.load(nxt.q));
    setProgress({ i: mainIdx.current + 1, n: keep.length });
    return nxt !== before;
  };

  /** What the interviewer will say for a reply (so its voice can be made in advance). Must match what the loop says. */
  const spokenLine = (r: NextOut): string | null => {
    if (r.action !== "next") return r.question ? (r.say ? `${r.say} ${r.question}` : r.question) : null;
    if (r.drop_topic) return null;
    const nq = r.next_question ?? plan.current[mainIdx.current + 1]?.q;
    return nq && r.say ? `${r.say} ${nq}` : null;
  };

  /** After an answer seems over: if the student starts talking again before the reply plays, keep listening. */
  const watchForMore = (threshold: number) => {
    let n = 0;
    let woke!: () => void;
    const promise = new Promise<null>((res) => (woke = () => res(null)));
    wake.current = () => {
      resumeNow.current = true;
      woke();
    };
    let spokeAt = 0;
    const t = setInterval(() => {
      const e = engine.current;
      if (!e) return;
      const lv = e.micLevel();
      if (phaseRef.current === "thinking") {
        n = lv > threshold * 1.3 ? n + 1 : 0;
        if (n >= 4) wake.current?.();
      } else if (phaseRef.current === "speaking") {
        // In the first 2 s of the reply too, with a higher bar so the interviewer's own voice (echo) can't trigger it.
        spokeAt ||= Date.now();
        if (Date.now() - spokeAt > 2000) return void (n = 0);
        n = lv > Math.max(threshold * 3, 0.045) ? n + 1 : 0;
        if (n >= 6) {
          wake.current?.();
          e.stopSpeaking();
        }
      } else n = 0;
    }, 100);
    return { promise, stop: () => clearInterval(t) };
  };

  const loop = async () => {
    // What the student said before "I wasn't finished": the next listen continues it.
    const held: { carry: { text: string; durationSec: number } | null } = { carry: null };
    while (!stopped.current) {
      const q = cur.current!;
      const carry = held.carry;
      const before = carry ? `${carry.text} ` : "";
      let spec: { text: string; p: Promise<NextOut> } | null = null;
      let voiced = 0;
      const heard = await listen((t) => {
        const text = before + t;
        const p = askNext(makeTurn(q, text), false);
        p.catch(() => {});
        spec = { text, p };
        // Also make the voice for that reply now, so it can play the moment the answer ends (at most 2 per answer).
        p.then((r) => {
          const e = engine.current;
          const latest = spec as { p: Promise<NextOut> } | null;
          if (!e || latest?.p !== p || phaseRef.current !== "listening" || voiced >= 2) return;
          const line = spokenLine(r);
          if (!line) return;
          voiced++;
          void e.load(line);
        }).catch(() => {});
      });
      if (stopped.current) return;
      const ans: Answer = carry
        ? { ...heard, text: heard.skipped ? "" : `${carry.text} ${heard.text}`.trim(), durationSec: carry.durationSec + heard.durationSec }
        : heard;
      held.carry = null;
      const endAt = Date.now();
      setPhase("thinking");

      // Everything below can be undone if the student was not finished.
      const snap = { cur: q, mainIdx: mainIdx.current, fu: fuThisQ.current, fuTotal: fuTotal.current, turns: turns.current.length, notes: notes.current, plan: plan.current };
      resumeNow.current = false;
      const resumable = !ans.typed && !ans.skipped;
      setCanResume(resumable);
      const watch = resumable ? watchForMore(ans.threshold ?? 0.015) : { promise: new Promise<null>(() => {}), stop: () => {} };
      const settle = () => {
        watch.stop();
        wake.current = null;
        setCanResume(false);
      };

      const deliveryP = analyze(heard.blob, q.question);
      let text = ans.text;
      if (!text && heard.blob && !recognitionSupported()) text = (await deliveryP)?.verbatim ?? "";
      const code = ans.skipped ? null : pendingCode.current;
      pendingCode.current = null;
      if (code && !text.trim()) text = "(I answered with code.)";

      const undo = () => {
        settle();
        resumeNow.current = false;
        engine.current?.stopSpeaking();
        cur.current = snap.cur;
        mainIdx.current = snap.mainIdx;
        fuThisQ.current = snap.fu;
        fuTotal.current = snap.fuTotal;
        turns.current.length = snap.turns;
        setAnswered(snap.turns);
        notes.current = snap.notes;
        plan.current = snap.plan;
        setProgress({ i: snap.mainIdx + 1, n: snap.plan.length });
        pendingCode.current = code;
        pendingGap.current = null;
        held.carry = { text: ans.text, durationSec: ans.durationSec };
        setCaption("Go on, I'm listening.");
      };
      const sayOr = async (line: string) => {
        if (!resumeNow.current) await say(line);
        return resumeNow.current;
      };

      const turn: Turn = { ...makeTurn(q, text, ans), code };
      const guess = spec as { text: string; p: Promise<NextOut> } | null;
      // Use the reply prepared during the last pause if the answer did not really change after it.
      const specHit = !!guess && !ans.skipped && !code && sameText(guess.text, text);
      const replyP: Promise<NextOut> = (specHit ? guess!.p : askNext(turn, ans.skipped)).catch(() => ({
        action: "next" as const,
        say: "Okay.",
        question: null,
        notes: notes.current,
      }));
      // Only fill the silence with a short "Hmm, okay." if the reply is slow (each extra clip is a separate recording).
      const quick = await Promise.race([replyP.then(() => true), watch.promise.then(() => true), new Promise<false>((res) => setTimeout(() => res(false), 700))]);
      if (resumeNow.current) {
        undo();
        continue;
      }
      const ackText = ACK_CLIPS[Math.floor(Math.random() * ACK_CLIPS.length)];
      const hasAck = !quick && clips.current.has(ackText) && !ans.typed && !ans.skipped;
      if (hasAck) setPhase("speaking");
      const ackDone = hasAck ? playClip(ackText).then(() => phaseRef.current === "speaking" && setPhase("thinking")) : Promise.resolve();
      const r = await Promise.race([replyP, watch.promise]);
      const replyMs = Date.now() - endAt;
      if (stopped.current) return;
      if (!r || resumeNow.current) {
        undo();
        continue;
      }
      notes.current = r.notes ?? notes.current;
      let sayLine = r.say && !(hasAck && ACK_LIKE.test(r.say.trim())) ? r.say : "";

      if ((r.action === "repeat" || r.action === "clarify") && r.question) {
        await ackDone;
        cur.current = { ...q, question: r.question };
        if (await sayOr(sayLine ? `${sayLine} ${r.question}` : r.question)) {
          undo();
          continue;
        }
        settle();
        continue;
      }

      const idx = turns.current.push(turn) - 1;
      setAnswered(turns.current.length);
      pendingGap.current = { endAt, idx, silenceMs: ans.silenceMs, replyMs, specHit, ack: hasAck };
      analyses.current.push(
        deliveryP.then((d) => {
          // Skip if this turn was taken back ("I wasn't finished") and the slot now holds the longer answer.
          if (d && turns.current[idx]?.qid === turn.qid && turns.current[idx].answer === turn.answer) turns.current[idx] = { ...turns.current[idx], delivery: d };
        }),
      );

      if (r.action === "follow_up" && r.question) {
        fuThisQ.current++;
        fuTotal.current++;
        await ackDone;
        cur.current = { ...q, question: r.question, isFollowUp: true, qid: `${q.qid}-f${fuThisQ.current}` };
        // Recap and question in one breath: one recording, so the voice stays the same.
        if (await sayOr(sayLine ? `${sayLine} ${r.question}` : r.question)) {
          undo();
          continue;
        }
        settle();
        continue;
      }

      // If the planned next question was on the same ground, it is gone now: don't announce it in the bridge.
      if (r.drop_topic && dropTopic(q.question) && sayLine) sayLine = "Okay, no problem. Let's move on to something else.";
      const ni = mainIdx.current + 1;
      await ackDone;
      if (ni >= plan.current.length) {
        const first = profile.name.split(/\s+/)[0];
        if (await sayOr(`${sayLine && !ACK_LIKE.test(sayLine) ? sayLine + " " : ""}That's all from my side${first ? `, ${first}` : ""}. Thank you, and all the best.`)) {
          undo();
          continue;
        }
        settle();
        await finishInterview();
        return;
      }
      // The next planned question, reworded to follow on from what they just said (same topic and intent).
      if (r.next_question && !r.drop_topic) plan.current = plan.current.map((p, i) => (i === ni ? { ...p, q: r.next_question! } : p));
      await askMain(ni, sayLine);
      if (resumeNow.current) {
        undo();
        continue;
      }
      settle();
    }
  };

  const begin = async () => {
    setPhase("loading");
    setCaption("Getting your interview ready…");
    const e = new AudioEngine();
    engine.current = e;
    await e.init();
    const micP = e.initMic();
    try {
      // Greet while the plan is generated (planning takes several seconds).
      const planP = post<{ plan: PlannedQuestion[]; taster?: boolean }>("/api/interview/start", dreamJob ? { dream: true } : {});
      planP.catch(() => {});
      const clipsP = new Promise<void>((r) => setTimeout(() => void loadClips().finally(r), 300));
      await say(greetingFor(profile, past));
      // Small talk first, like a real interviewer: the plan is prepared meanwhile.
      setPhase("thinking");
      setCaption("Please allow the microphone so I can hear you.");
      if (!(await micP)) {
        textModeRef.current = true;
        setTextMode(true);
        setMicBlocked(true);
      }
      if (stopped.current) return;
      setCaption(greetingFor(profile, past));
      let warm: { text: string; p: Promise<{ say: string }> } | null = null;
      const askWarm = (answer: string) =>
        post<{ say: string }>("/api/interview/warmup", { profile, past, answer }).catch(() => ({ say: LETS_START }));
      const hello = await listen((text) => {
        warm = { text, p: askWarm(text) };
      });
      if (stopped.current) return;
      setPhase("thinking");
      const w = warm as { text: string; p: Promise<{ say: string }> } | null;
      const reply = await (w && sameText(w.text, hello.text) ? w.p : askWarm(hello.text));
      await say(reply.say || LETS_START);
      setPhase("thinking");
      const data = await planP;
      if (!data.plan?.length) throw new Error("empty plan");
      plan.current = data.plan;
      isTaster.current = data.taster === true;
      setProgress({ i: 0, n: data.plan.length });
      prefetched.current.set(0, e.load(data.plan[0].q));
      void clipsP;
      await askMain(0);
      await loop();
    } catch (err) {
      if (stopped.current) return;
      setErrorMsg(err instanceof HttpError && (err.status === 429 || err.status === 402) ? err.message : "Could not start the interview. Check your internet connection and try again.");
      setNeedCredits(err instanceof HttpError && err.status === 402);
      setPhase("error");
    }
  };

  const toggleTextMode = () => {
    const next = !textModeRef.current;
    textModeRef.current = next;
    setTextMode(next);
    if (phaseRef.current === "listening") skipNow.current = false;
  };

  /** Hand the code in as (part of) the current answer: ends the answer the way a pause would. */
  const submitCode = (c: CodeSubmission) => {
    if (phaseRef.current !== "listening") return;
    pendingCode.current = c;
    if (textModeRef.current && typedResolve.current) {
      const f = typedResolve.current;
      typedResolve.current = null;
      f(typed.trim() || "(I answered with code.)");
    } else codeSubmitNow.current = true;
  };
  const codeAvailable = codingAsked || profile.track === "software" || CODES.test(`${profile.skills} ${profile.targetRole}`);

  const orbMode: OrbMode =
    phase === "speaking" ? "speaking" : phase === "listening" ? "listening" : phase === "ready" || phase === "error" ? "idle" : "thinking";
  const status =
    phase === "speaking"
      ? `${INTERVIEWER} is speaking`
      : phase === "listening"
        ? codeOpen
          ? "Write your code (talk it through if you like), then press Submit code"
          : textMode
          ? "Your turn: type your answer"
          : "Listening… just talk, I'll know when you're done"
        : phase === "thinking"
          ? "Thinking…"
          : phase === "loading"
            ? "Preparing your interview…"
            : phase === "scoring"
              ? "Preparing your feedback…"
              : "";
  const statusTone = phase === "speaking" ? "text-brand" : phase === "listening" ? "text-ok" : "text-violet";
  const first = profile.name.split(" ")[0];

  // ───────────────────────────── Before the interview: a normal page inside the app shell
  if (phase === "ready")
    return (
      <div className="grid items-center gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div className="flex justify-center">
          <Orb mode="idle" level={level0} size={Math.min(orbSize, 300)} />
        </div>
        <div className="space-y-6">
          <div>
            <p className="text-sm font-medium text-muted">Voice mock interview</p>
            <h1 className="mt-1 text-2xl font-medium sm:text-3xl">Ready when you are{first ? `, ${first}` : ""}</h1>
            <p className="mt-2 text-muted">
              {INTERVIEWER} will ask about your profile and projects for about 15 minutes. Just talk naturally: there&apos;s no button to press after
              each answer.
            </p>
          </div>
          <Card className="space-y-3 text-sm">
            {dreamJob && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Practising for</span>
                <span className="text-right font-medium">
                  {dreamJob.title}
                  {dreamJob.company ? ` at ${dreamJob.company}` : ""}
                </span>
              </div>
            )}
            {taster && (
              <div className="flex items-center justify-between">
                <span className="text-muted">This one</span>
                <span>Free taster · 3 questions, about 5 minutes</span>
              </div>
            )}
            {creditsLeft != null && !taster && (
              <div className="flex items-center justify-between">
                <span className="text-muted">Interviews left</span>
                <span>
                  {creditsLeft}
                  <span className="text-muted"> · this one uses 1</span>
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-muted">Difficulty</span>
              <Badge tone="violet">{LEVEL_LABEL[level]}</Badge>
            </div>
            {focus.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted">Focus</span>
                {focus.slice(0, 4).map((f) => (
                  <Badge key={f} tone="warn">
                    {f}
                  </Badge>
                ))}
              </div>
            )}
            {past && (
              <div className="flex items-center justify-between">
                <span className="text-muted">Past interviews</span>
                <span>
                  {past.interviews}
                  {past.lastScore != null && <span className="text-muted"> · last score {past.lastScore}</span>}
                </span>
              </div>
            )}
          </Card>
          <ul className="space-y-1.5 text-sm text-muted">
            <li>• Sit somewhere quiet and allow the microphone. Headphones help.</li>
            <li>• Say &ldquo;I don&apos;t know&rdquo; or press Skip if a question is not for you.</li>
            <li>• You can switch to typing at any time.</li>
          </ul>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void begin()} className="px-6">
              Start interview
            </Button>
            <Button variant="secondary" onClick={onQuit}>
              Back
            </Button>
          </div>
        </div>
      </div>
    );

  // ───────────────────────────── During the interview: full-screen room in the same design language
  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden overscroll-none bg-paper text-ink">
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse at 50% 36%, rgba(51,64,196,0.16), transparent 55%), radial-gradient(ellipse at 85% 100%, rgba(232,72,59,0.10), transparent 50%), radial-gradient(ellipse at 10% 90%, rgba(15,154,133,0.10), transparent 50%)" }}
      />
      <header className="relative z-10 flex items-center justify-between gap-4 glass rounded-none border-x-0 border-t-0 px-5 pt-[calc(0.875rem+env(safe-area-inset-top))] pb-3.5">
        <Logo />
        <div className="hidden flex-1 items-center justify-center gap-3 sm:flex">
          {progress.n > 0 && (
            <>
              <div className="h-1.5 w-48 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(Math.max(1, progress.i) / progress.n) * 100}%` }} />
              </div>
              <span className="font-mono text-xs text-muted">
                {Math.max(1, progress.i)} / {progress.n}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="violet" className="hidden sm:inline-flex">
            {LEVEL_LABEL[level]}
          </Badge>
          <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => setCaptions(!captions)}>
            {captions ? "Hide captions" : "Captions"}
          </Button>
          <Button variant="danger" className="px-3 py-1.5 text-xs" onClick={() => void finishInterview()} disabled={phase === "scoring"}>
            End
          </Button>
        </div>
      </header>

      <section className="relative z-10 flex flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-6">
        <Orb mode={orbMode} level={level0} size={codeOpen ? Math.min(140, orbSize) : orbSize} />
        <p className={`mt-1 flex h-6 items-center gap-2 text-sm ${statusTone}`} aria-live="polite">
          {status && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />}
          {status}
        </p>

        {phase === "error" && (
          <Card className="mt-6 max-w-md text-center">
            <p className="font-medium text-bad">{errorMsg}</p>
            <div className="mt-4 flex justify-center gap-3">
              {answered > 0 && <Button onClick={() => void finishInterview()}>Try scoring again</Button>}
              {needCredits && <ButtonLink href="/billing">Get more interviews</ButtonLink>}
              <Button variant="secondary" onClick={onQuit}>
                Back
              </Button>
            </div>
          </Card>
        )}

        {captions && phase !== "error" && caption && (
          <div className="mt-5 w-full max-w-2xl rounded-2xl border border-line bg-card/70 px-5 py-4 text-center backdrop-blur-sm">
            <p className="text-xs font-medium text-brand">{INTERVIEWER}</p>
            <p className="mt-1 text-lg leading-snug sm:text-xl">{caption}</p>
            {phase === "listening" && !textMode && live && (
              <p className="mt-3 border-t border-line pt-3 text-base leading-relaxed text-ok/90">
                <span className="mr-1 text-xs font-medium text-muted">You</span>…{live.slice(-220)}
              </p>
            )}
          </div>
        )}

        {textMode && phase === "listening" && (
          <form
            className="mt-4 flex w-full max-w-2xl gap-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              const f = typedResolve.current;
              if (f && typed.trim()) {
                typedResolve.current = null;
                f(typed.trim());
              }
            }}
          >
            <textarea
              className="h-24 flex-1 rounded-2xl border border-line bg-card/80 p-3 text-sm text-ink outline-none placeholder:text-muted/70 focus:border-ok focus:ring-2 focus:ring-ok/20"
              placeholder="Type your answer…"
              value={typed}
              onChange={(ev) => setTyped(ev.target.value)}
              autoFocus
            />
            <Button className="self-end bg-ok">Send</Button>
          </form>
        )}

        {codeMounted && phase !== "scoring" && phase !== "error" && (
          <div className={codeOpen ? "mt-4 flex w-full justify-center" : "hidden"}>
            <CodePanel canSubmit={phase === "listening"} onSubmit={submitCode} onClose={() => setCodeOpen(false)} />
          </div>
        )}
      </section>

      {phase !== "scoring" && phase !== "error" && (
        <footer className="relative z-10 flex justify-center gap-3 px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {canResume && (phase === "thinking" || phase === "speaking") && (
            <Button
              variant="secondary"
              onClick={() => {
                wake.current?.();
                engine.current?.stopSpeaking();
              }}
            >
              I wasn&apos;t finished
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={phase !== "listening"}
            onClick={() => {
              if (textModeRef.current && typedResolve.current) {
                const f = typedResolve.current;
                typedResolve.current = null;
                f("");
              } else skipNow.current = true;
            }}
          >
            Skip question
          </Button>
          {!micBlocked && (
            <Button variant="ghost" disabled={phase === "listening"} onClick={toggleTextMode}>
              {textMode ? "Use voice" : "Type instead"}
            </Button>
          )}
          {codeAvailable && (
            <Button variant="ghost" onClick={() => setCodeOpen(!codeOpen)} aria-expanded={codeOpen}>
              {codeOpen ? "Hide editor" : "Write code"}
            </Button>
          )}
        </footer>
      )}
    </div>
  );
}
