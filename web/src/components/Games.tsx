"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  GAMES,
  MAX_LEVEL,
  blanks,
  checkDigits,
  makeDigitPuzzle,
  makeRulePuzzle,
  nextLevel,
  showEquation,
  type Card as RuleCard,
  type DigitPuzzle,
  type GameId,
  type GameResult,
  type RulePuzzle,
  type Shape,
} from "@/lib/games";
import { Badge, Button, ButtonLink, Card, Notice, PageHeader } from "./ui";

export interface GameStats {
  best: number | null;
  last: number | null;
  plays: number;
}

/* ------------------------------------------------------------------ Hub */

/** Practice games page: a card per game; the chosen game takes over the page until it ends. */
export default function Games({ stats, saving }: { stats: Record<GameId, GameStats>; saving: boolean }) {
  const [game, setGame] = useState<GameId | null>(null);
  const [scores, setScores] = useState(stats);

  if (game) {
    return (
      <GameRun
        id={game}
        best={scores[game].best}
        saving={saving}
        onSaved={(points) =>
          setScores((s) => ({
            ...s,
            [game]: { best: Math.max(points, s[game].best ?? 0), last: points, plays: s[game].plays + 1 },
          }))
        }
        onExit={() => setGame(null)}
      />
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Aptitude"
        title="Practice games"
        action={
          <ButtonLink href="/aptitude" variant="secondary">
            Back to diagnostic
          </ButtonLink>
        }
      >
        Capgemini, Cognizant, P&amp;G and other recruiters now screen freshers with short puzzle games instead of only multiple-choice
        questions. These are our own practice versions of the most common kinds. Each run is 4 minutes and gets harder as you get answers right.
      </PageHeader>

      {!saving && <Notice tone="warn">Scores are not being saved yet. You can still play; your best score will appear here once saving is switched on.</Notice>}

      <ul className="grid gap-4 md:grid-cols-2">
        {(Object.keys(GAMES) as GameId[]).map((id) => (
          <li key={id}>
            <Card className="flex h-full flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{GAMES[id].name}</h2>
                <span className="text-xs text-muted">{GAMES[id].seconds / 60} min</span>
              </div>
              <GamePreview id={id} />
              <p className="text-sm text-muted">{GAMES[id].trains}</p>
              <div className="mt-auto flex items-end justify-between gap-3">
                <Button onClick={() => setGame(id)}>{scores[id].plays ? "Play again" : "Play"}</Button>
                <span className="text-right text-xs text-muted">
                  {scores[id].best != null ? (
                    <>
                      <span className="block font-mono text-2xl font-semibold text-ink">{scores[id].best}</span>
                      best of {scores[id].plays} {scores[id].plays === 1 ? "run" : "runs"}
                    </>
                  ) : (
                    "Not played yet"
                  )}
                </span>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      <Card className="space-y-2 text-sm text-muted">
        <h2 className="text-sm font-semibold text-ink">How the real rounds work</h2>
        <p>
          In a game-based round you usually get a few games of 5 to 9 minutes each. They adapt to you, so they feel hard for everyone: that is
          normal. Accuracy matters as much as speed, so do not guess wildly. Practise until the rules feel automatic, then the real round is
          only about speed.
        </p>
      </Card>
    </div>
  );
}

function GamePreview({ id }: { id: GameId }) {
  if (id === "digit-lock")
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl bg-white/55 py-5 font-mono text-xl" aria-hidden>
        <Slot>4</Slot>×<Slot>3</Slot>+<Slot empty />=<span className="font-semibold">17</span>
      </div>
    );
  return (
    <div className="flex items-center justify-center gap-4 rounded-2xl bg-white/55 py-4" aria-hidden>
      <div className="space-y-1.5">
        <Row shapes={["circle", "triangle", "square", "star"]} size={22} />
        <Row shapes={["star", "triangle", "square", "circle"]} size={22} />
      </div>
      <Wiring card={[3, 1, 2, 0]} />
    </div>
  );
}

/* ------------------------------------------------------------------ Shared run frame */

interface Tally {
  points: number;
  correct: number;
  attempted: number;
  maxLevel: number;
  solveMs: number[];
}
const EMPTY: Tally = { points: 0, correct: 0, attempted: 0, maxLevel: 1, solveMs: [] };

interface Miss {
  key: number;
  node: ReactNode;
}

/** One timed run: intro → play → results. The game itself reports each answer through `answer`. */
function GameRun({
  id,
  best,
  saving,
  onSaved,
  onExit,
}: {
  id: GameId;
  best: number | null;
  saving: boolean;
  onSaved: (points: number) => void;
  onExit: () => void;
}) {
  const info = GAMES[id];
  const [phase, setPhase] = useState<"intro" | "play" | "done">("intro");
  const [left, setLeft] = useState(info.seconds);
  const [level, setLevel] = useState(1);
  const [tally, setTally] = useState<Tally>(EMPTY);
  const [misses, setMisses] = useState<Miss[]>([]);
  const [flash, setFlash] = useState<"ok" | "bad" | null>(null);
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const deadline = useRef(0);
  const started = useRef(0);
  const shownAt = useRef(0);
  // The running tally also lives in a ref, so the timer can finish the run with the latest numbers.
  const live = useRef<Tally>(EMPTY);
  const ended = useRef(true);

  const start = () => {
    live.current = EMPTY;
    ended.current = false;
    setTally(EMPTY);
    setMisses([]);
    setLevel(1);
    setLeft(info.seconds);
    setSave("idle");
    started.current = Date.now();
    deadline.current = Date.now() + info.seconds * 1000;
    shownAt.current = Date.now();
    setPhase("play");
  };

  const toResult = (t: Tally, durationS: number): GameResult => ({
    game: id,
    points: t.points,
    correct: t.correct,
    attempted: t.attempted,
    maxLevel: t.maxLevel,
    avgMs: t.solveMs.length ? Math.round(t.solveMs.reduce((a, b) => a + b, 0) / t.solveMs.length) : 0,
    durationS,
  });

  /** Ends the run once (time up or "End now") and saves the score. */
  const finishRef = useRef<() => void>(() => {});
  const finish = () => {
    if (ended.current) return;
    ended.current = true;
    deadline.current = Date.now();
    setPhase("done");
    const r = toResult(live.current, Math.min(info.seconds, Math.round((Date.now() - started.current) / 1000)));
    if (!saving || r.attempted === 0) return;
    setSave("saving");
    fetch("/api/games/score", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r) })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((j: { ok?: boolean }) => {
        if (!j.ok) throw new Error("not saved");
        setSave("saved");
        onSaved(r.points);
      })
      .catch(() => setSave("failed"));
  };
  useEffect(() => {
    finishRef.current = finish;
  });

  useEffect(() => {
    if (phase !== "play") return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) finishRef.current();
    }, 250);
    return () => clearInterval(t);
  }, [phase]);

  /** Records an answer and returns the level for the next puzzle. */
  const answer = useCallback(
    (correct: boolean, miss?: ReactNode): number => {
      if (Date.now() >= deadline.current) return level;
      const ms = Date.now() - shownAt.current;
      const t = live.current;
      live.current = {
        points: t.points + (correct ? level : 0),
        correct: t.correct + (correct ? 1 : 0),
        attempted: t.attempted + 1,
        maxLevel: Math.max(t.maxLevel, correct ? level : t.maxLevel),
        solveMs: correct ? [...t.solveMs, ms] : t.solveMs,
      };
      setTally(live.current);
      if (!correct && miss) setMisses((m) => (m.length >= 5 ? m : [...m, { key: Date.now(), node: miss }]));
      setFlash(correct ? "ok" : "bad");
      setTimeout(() => setFlash(null), 350);
      const nl = nextLevel(level, correct);
      setLevel(nl);
      shownAt.current = Date.now();
      return nl;
    },
    [level],
  );

  const result = toResult(tally, info.seconds);

  if (phase === "intro") {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeader eyebrow="Practice game" title={info.name}>
          {info.blurb}
        </PageHeader>
        <Card className="space-y-4">
          <GamePreview id={id} />
          <ul className="space-y-2 text-sm text-muted">
            {id === "digit-lock" ? (
              <>
                <li>• Tap a blank, then a digit. Tap a filled blank to clear it. On a keyboard, type the digits and press Enter.</li>
                <li>• Normal maths order applies: × and ÷ before + and −, brackets first.</li>
                <li>• Any correct answer counts, not just one. Stuck? Skip, it costs one level.</li>
              </>
            ) : (
              <>
                <li>• Each card has four lines. A line carries the symbol at its top dot down to its bottom dot.</li>
                <li>• Pick the card that turns the top row into the bottom row. On a keyboard, press 1 to 4.</li>
                <li>• From level 4, one card is already placed, before or after the gap. Work through it step by step.</li>
              </>
            )}
            <li>• {info.seconds / 60} minutes. A right answer moves you up a level (up to {MAX_LEVEL}), a wrong one down. Points = the level of each puzzle you solve.</li>
          </ul>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button onClick={start}>Start</Button>
            <Button variant="ghost" onClick={onExit}>
              Back
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (phase === "done") {
    const acc = tally.attempted ? Math.round((tally.correct / tally.attempted) * 100) : 0;
    const newBest = best == null || tally.points > best;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeader eyebrow="Practice game" title={`${info.name}: your run`} />
        <Card className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="block font-mono text-5xl font-semibold">{tally.points}</span>
              <span className="text-sm text-muted">points</span>
            </div>
            {tally.attempted > 0 && newBest && <Badge tone="ok">{best == null ? "First score" : "New best"}</Badge>}
            {!newBest && best != null && <span className="text-sm text-muted">Your best: {best}</span>}
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Stat label="Solved" value={`${tally.correct} of ${tally.attempted}`} />
            <Stat label="Accuracy" value={`${acc}%`} />
            <Stat label="Time per solve" value={result.avgMs ? `${(result.avgMs / 1000).toFixed(1)} s` : "–"} />
            <Stat label="Highest level" value={`${tally.maxLevel} of ${MAX_LEVEL}`} />
          </dl>
          <p className="text-sm text-muted">{advice(acc, tally.attempted, tally.maxLevel)}</p>
          {save === "saving" && <p className="text-xs text-muted">Saving your score…</p>}
          {save === "failed" && <Notice tone="warn">Your score could not be saved this time. Your practice still counts.</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={start}>Play again</Button>
            <Button variant="secondary" onClick={onExit}>
              All games
            </Button>
          </div>
        </Card>
        {misses.length > 0 && (
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold">Puzzles you missed</h2>
            <ul className="space-y-3">
              {misses.map((m) => (
                <li key={m.key} className="rounded-2xl bg-white/55 p-3 text-sm">
                  {m.node}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    );
  }

  const pct = (left / info.seconds) * 100;
  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold">{info.name}</span>
        <span className="flex items-center gap-3">
          <Badge tone="brand">Level {level}</Badge>
          <span className="font-mono text-muted">{tally.points} pts</span>
          <span className={`font-mono font-semibold ${left <= 20 ? "text-bad" : "text-ink"}`} aria-live="off">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </span>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-ink/10" aria-hidden>
        <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <Card
        className={`transition-shadow duration-200 ${flash === "ok" ? "ring-4 ring-ok/30" : flash === "bad" ? "ring-4 ring-bad/30" : ""}`}
      >
        <p className="sr-only" aria-live="polite">
          {flash === "ok" ? "Correct" : flash === "bad" ? "Not right" : ""}
        </p>
        {id === "digit-lock" ? <DigitLock level={level} onAnswer={answer} /> : <RuleShift level={level} onAnswer={answer} />}
      </Card>
      <div className="text-center">
        <Button variant="ghost" onClick={finish}>
          End now
        </Button>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/55 p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-mono text-base font-semibold">{value}</dd>
    </div>
  );
}

function advice(acc: number, attempted: number, maxLevel: number) {
  if (attempted === 0) return "No answers this time. Start with the easy puzzles: the level rises as soon as you get one right.";
  if (acc < 60) return "Accuracy is low. Slow down a little: in real rounds a wrong answer drops the difficulty and costs more than a slow right one.";
  if (maxLevel < 4) return "Good accuracy. Now try to keep it while moving faster, so you reach the harder levels where points are bigger.";
  return "Strong run. Keep practising until the hardest levels feel routine.";
}

/* ------------------------------------------------------------------ Digit Lock */

function Slot({ children, empty, active, onClick, label }: { children?: ReactNode; empty?: boolean; active?: boolean; onClick?: () => void; label?: string }) {
  const cls = `inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 font-mono text-xl font-semibold sm:h-12 sm:w-12 ${
    active ? "border-brand bg-white" : empty ? "border-dashed border-ink/25 bg-white/60" : "border-transparent bg-white"
  }`;
  if (!onClick)
    return (
      <span className={cls} aria-hidden>
        {children}
      </span>
    );
  return (
    <button type="button" className={cls} onClick={onClick} aria-label={label}>
      {children}
    </button>
  );
}

type OnAnswer = (ok: boolean, miss?: ReactNode) => number;

function DigitLock({ level, onAnswer }: { level: number; onAnswer: OnAnswer }) {
  const [p, setP] = useState<DigitPuzzle>(() => makeDigitPuzzle(level));
  const [vals, setVals] = useState<(number | null)[]>(() => Array(blanks(p.left)).fill(null));
  const [sel, setSel] = useState(0);

  const next = (lv: number) => {
    const np = makeDigitPuzzle(lv);
    setP(np);
    setVals(Array(blanks(np.left)).fill(null));
    setSel(0);
  };

  const missNode = (pz: DigitPuzzle, got: (number | null)[]) => (
    <>
      <span className="font-mono">{showEquation(pz.left, got)} = {pz.target}</span>
      <span className="mt-1 block text-xs text-muted">
        One right answer: <span className="font-mono text-ink">{showEquation(pz.left, pz.example)} = {pz.target}</span>
      </span>
    </>
  );

  const submit = (v = vals) => {
    if (v.some((x) => x == null)) return;
    const ok = checkDigits(p, v);
    next(onAnswer(ok, ok ? undefined : missNode(p, v)));
  };

  const put = (d: number) => {
    if (vals.includes(d)) return;
    const v = [...vals];
    v[sel] = d;
    setVals(v);
    const empty = v.findIndex((x) => x == null);
    if (empty === -1) submit(v);
    else setSel(empty);
  };

  const clear = (i: number) => {
    const v = [...vals];
    v[i] = null;
    setVals(v);
    setSel(i);
  };

  const keys = useRef({ put, clear, vals });
  useEffect(() => {
    keys.current = { put, clear, vals };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = keys.current;
      if (/^[1-9]$/.test(e.key)) k.put(Number(e.key));
      else if (e.key === "Backspace") {
        const last = k.vals.map((x, i) => (x != null ? i : -1)).filter((i) => i >= 0).pop();
        if (last != null) k.clear(last);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  let b = 0;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-center gap-1.5 py-3 font-mono text-xl sm:gap-2">
        {p.left.map((t, i) => {
          if (t !== "_") return <span key={i} className="px-0.5">{t === "-" ? "−" : t}</span>;
          const idx = b++;
          const v = vals[idx];
          return (
            <Slot
              key={i}
              empty={v == null}
              active={sel === idx}
              onClick={() => (v == null ? setSel(idx) : clear(idx))}
              label={v == null ? `Blank ${idx + 1}, empty` : `Blank ${idx + 1}, ${v}. Tap to clear`}
            >
              {v ?? ""}
            </Slot>
          );
        })}
        <span className="px-0.5">=</span>
        <span className="font-semibold">{p.target}</span>
      </div>
      <div className="mx-auto grid max-w-64 grid-cols-3 gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <button
            key={d}
            type="button"
            disabled={vals.includes(d)}
            onClick={() => put(d)}
            className="h-14 rounded-2xl bg-white font-mono text-xl font-semibold shadow-[0_1px_2px_rgba(22,27,74,0.08)] transition hover:bg-brand-soft active:translate-y-px disabled:opacity-30"
          >
            {d}
          </button>
        ))}
      </div>
      <div className="text-center">
        <Button
          variant="ghost"
          onClick={() => {
            next(onAnswer(false, missNode(p, vals)));
          }}
        >
          Skip
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Rule Shift */

const SHAPE_COLOR: Record<Shape, string> = {
  circle: "#3340C4",
  triangle: "#E8483B",
  square: "#1F9D74",
  diamond: "#D98A0B",
  star: "#7B4FD6",
  hexagon: "#161B4A",
};

function ShapeIcon({ shape, size = 36 }: { shape: Shape; size?: number }) {
  const c = SHAPE_COLOR[shape];
  const el = {
    circle: <circle cx="20" cy="20" r="14" />,
    triangle: <path d="M20 5 35 33H5Z" />,
    square: <rect x="7" y="7" width="26" height="26" rx="3" />,
    diamond: <path d="M20 3 37 20 20 37 3 20Z" />,
    star: <path d="M20 3l4.6 10.6 11.4 1-8.7 7.5 2.7 11.2L20 27.4 10 33.3l2.7-11.2L4 14.6l11.4-1z" />,
    hexagon: <path d="M12 5h16l8 15-8 15H12L4 20z" />,
  }[shape];
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} fill={c} role="img" aria-label={shape}>
      {el}
    </svg>
  );
}

function Row({ shapes, size = 36 }: { shapes: Shape[]; size?: number }) {
  return (
    <div className="flex justify-center gap-2">
      {shapes.map((s, i) => (
        <span key={i} className="inline-flex rounded-xl bg-white p-1.5">
          <ShapeIcon shape={s} size={size} />
        </span>
      ))}
    </div>
  );
}

/** A card drawn as wiring: the line from top dot `from` goes to bottom dot `i`. */
function Wiring({ card, muted }: { card: RuleCard; muted?: boolean }) {
  const x = (i: number) => 12 + i * 20;
  return (
    <svg viewBox="0 0 84 60" className="h-14 w-20" aria-hidden>
      {card.map((from, i) => (
        <line key={i} x1={x(from)} y1={9} x2={x(i)} y2={51} stroke={muted ? "var(--muted)" : "var(--brand)"} strokeWidth="2.6" strokeLinecap="round" />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <g key={i} fill="var(--ink)">
          <circle cx={x(i)} cy={9} r={3.4} />
          <circle cx={x(i)} cy={51} r={3.4} />
        </g>
      ))}
    </svg>
  );
}

const describe = (card: RuleCard) => card.map((from) => from + 1).join(" ");

function RuleShift({ level, onAnswer }: { level: number; onAnswer: OnAnswer }) {
  const [p, setP] = useState<RulePuzzle>(() => makeRulePuzzle(level));

  const choose = (i: number) => {
    const ok = i === p.answer;
    const miss = ok ? undefined : (
      <div className="flex flex-wrap items-center gap-3">
        <div className="space-y-1">
          <Row shapes={p.input} size={20} />
          <Row shapes={p.output} size={20} />
        </div>
        <span className="text-xs text-muted">
          {p.known ? `With the placed card ${p.known.at === "before" ? "first" : "second"}, the` : "The"} right card was
        </span>
        <Wiring card={p.options[p.answer]} />
      </div>
    );
    setP(makeRulePuzzle(onAnswer(ok, miss)));
  };

  const keys = useRef(choose);
  useEffect(() => {
    keys.current = choose;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[1-4]$/.test(e.key)) keys.current(Number(e.key) - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const gap = (
    <span className="inline-flex h-14 w-20 items-center justify-center rounded-xl border-2 border-dashed border-brand/50 text-lg font-semibold text-brand">
      ?
    </span>
  );
  // On chained levels, show the middle row only implicitly: the placed card sits before or after the gap.
  const middle = p.known ? (
    p.known.at === "before" ? (
      <div className="flex items-center gap-2">
        <Wiring card={p.known.card} muted />
        <span className="text-muted">then</span>
        {gap}
      </div>
    ) : (
      <div className="flex items-center gap-2">
        {gap}
        <span className="text-muted">then</span>
        <Wiring card={p.known.card} muted />
      </div>
    )
  ) : (
    gap
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center gap-2">
        <Row shapes={p.input} />
        {middle}
        <Row shapes={p.output} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {p.options.map((c, i) => (
          <button
            key={i}
            type="button"
            onClick={() => choose(i)}
            className="flex flex-col items-center gap-1 rounded-2xl bg-white py-2 shadow-[0_1px_2px_rgba(22,27,74,0.08)] transition hover:bg-brand-soft active:translate-y-px"
            aria-label={`Card ${i + 1}: new order takes positions ${describe(c)}`}
          >
            <Wiring card={c} />
            <span className="text-xs text-muted">{i + 1}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
