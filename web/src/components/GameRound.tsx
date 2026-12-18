"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { GAMES, GAME_ORDER, MAX_LEVEL, ROUND_MINUTES, type Card as RuleCard, type GameId, type Miss, type PublicPuzzle, type RulePuzzle, type Shape } from "@/lib/games";
import type { GameSummary, RoundView } from "@/lib/game-round";
import { useFocusMode } from "@/lib/use-focus-mode";
import { useWakeLock } from "@/lib/use-wake-lock";
import { Badge, Button, ButtonLink, Card, Notice, PageHeader, scoreTone } from "./ui";

/* ------------------------------------------------------------------ Round runner */

/**
 * The game round of the diagnostic. Every screen comes from the server (RoundView): instructions, the puzzle on screen,
 * results. The browser draws the puzzle and sends the answer; it never knows the answer itself.
 */
export default function GameRound({ initial, available }: { initial: RoundView; available: boolean }) {
  const [view, setView] = useState<RoundView>(initial);
  // Timed games: keep the phone screen on while a game is open.
  useWakeLock(view.status !== "none" && view.status !== "done");
  useFocusMode(view.status !== "none" && view.status !== "done");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<"ok" | "bad" | null>(null);

  const call = async (path: string, body: object = {}) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again.");
      return j;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network problem. Please try again.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    const v = await call("/api/games/start");
    if (v) setView(v as RoundView);
  };
  const begin = async (roundId: string) => {
    const v = await call("/api/games/begin", { roundId });
    if (v) setView(v as RoundView);
  };
  const submit = async (roundId: string, n: number, answer: unknown) => {
    const j = (await call("/api/games/answer", { roundId, n, answer })) as { correct: boolean | null; view: RoundView } | null;
    if (!j) return;
    if (j.correct != null) {
      setFlash(j.correct ? "ok" : "bad");
      setTimeout(() => setFlash(null), 350);
    }
    setView(j.view);
  };
  // Time up on screen: ask the server for the next screen (it closes the game a few seconds after the deadline).
  const sync = async (roundId: string) => {
    const j = (await call("/api/games/answer", { roundId })) as { view: RoundView } | null;
    if (j) setView(j.view);
  };

  if (view.status === "none") return <Landing available={available} busy={busy} error={error} onStart={start} />;
  if (view.status === "intro") return <Intro game={view.game} index={view.index} busy={busy} error={error} onBegin={() => begin(view.roundId)} />;
  if (view.status === "done") return <Done view={view} busy={busy} error={error} onRetake={start} />;
  return (
    <Play
      key={`${view.roundId}:${view.index}`}
      view={view}
      busy={busy}
      error={error}
      flash={flash}
      onSubmit={(n, a) => submit(view.roundId, n, a)}
      onTimeUp={() => sync(view.roundId)}
    />
  );
}

function Landing({ available, busy, error, onStart }: { available: boolean; busy: boolean; error: string | null; onStart: () => void }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Diagnostic"
        title="Game round"
        action={
          <ButtonLink href="/aptitude" variant="secondary">
            All stages
          </ButtonLink>
        }
      >
        Capgemini, Cognizant, P&amp;G and other recruiters now screen freshers with short puzzle games. This round has two, {GAMES["digit-lock"].seconds / 60}{" "}
        minutes each, and counts for 20% of your diagnostic score.
      </PageHeader>
      {!available && <Notice tone="warn">The game round is being set up and will open shortly.</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
      <ul className="grid gap-4 sm:grid-cols-2">
        {GAME_ORDER.map((g, i) => (
          <li key={g}>
            <Card className="flex h-full flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  {i + 1}. {GAMES[g].name}
                </h2>
                <span className="text-xs text-muted">{GAMES[g].seconds / 60} min</span>
              </div>
              <Preview id={g} />
              <p className="text-sm text-muted">{GAMES[g].measures}.</p>
            </Card>
          </li>
        ))}
      </ul>
      <Card className="space-y-3 text-sm text-muted">
        <ul className="space-y-2">
          <li>• You get instructions before each game. The clock starts only when you press Start, then it keeps running even if you close the tab.</li>
          <li>• Each game gets harder when you are right and easier when you are wrong, so it feels hard for everyone. That is normal.</li>
          <li>• Wrong answers cost points, so do not guess wildly. Accuracy first, then speed.</li>
          <li>• You can retake the round; your latest score counts.</li>
        </ul>
        <Button onClick={onStart} disabled={busy || !available}>
          {busy ? "Opening…" : `Start the game round (${ROUND_MINUTES} min)`}
        </Button>
      </Card>
    </div>
  );
}

function Preview({ id }: { id: GameId }) {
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

function Intro({ game, index, busy, error, onBegin }: { game: GameId; index: number; busy: boolean; error: string | null; onBegin: () => void }) {
  const info = GAMES[game];
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader eyebrow="Game round" title={`Game ${index + 1} of ${GAME_ORDER.length}: ${info.name}`}>
        {info.blurb}
      </PageHeader>
      {error && <Notice tone="bad">{error}</Notice>}
      <Card className="space-y-4">
        <Preview id={game} />
        <ul className="space-y-2 text-sm text-muted">
          {game === "digit-lock" ? (
            <>
              <li>• Tap a blank, then a digit. Tap a filled blank to clear it. On a keyboard, type the digits.</li>
              <li>• Normal maths order applies: × and ÷ before + and −, brackets first.</li>
              <li>• Any correct answer counts. Stuck? Skip: it counts as a miss.</li>
            </>
          ) : (
            <>
              <li>• Each card has four lines. A line carries the symbol at its top dot down to its bottom dot.</li>
              <li>• Pick the card that turns the top row into the bottom row. On a keyboard, press 1 to 4.</li>
              <li>• From level 4, one card is already placed, before or after the gap. Work through it step by step.</li>
            </>
          )}
          <li>
            • {info.seconds / 60} minutes. Right answers move you up a level (up to {MAX_LEVEL}) and earn more points at higher levels; wrong answers
            move you down and cost a little.
          </li>
        </ul>
        <Button onClick={onBegin} disabled={busy}>
          {busy ? "Starting…" : "Start"}
        </Button>
      </Card>
    </div>
  );
}

function Play({
  view,
  busy,
  error,
  flash,
  onSubmit,
  onTimeUp,
}: {
  view: Extract<RoundView, { status: "play" }>;
  busy: boolean;
  error: string | null;
  flash: "ok" | "bad" | null;
  onSubmit: (n: number, answer: unknown) => void;
  onTimeUp: () => void;
}) {
  const info = GAMES[view.game];
  // Server clock offset, so the countdown matches the server's deadline even if the phone's clock is off.
  const [offset] = useState(() => view.serverNow - Date.now());
  const left = useSecondsLeft(view.deadline, offset);
  const askedAt = useRef(-1);
  const timeUp = useRef(onTimeUp);
  useEffect(() => {
    timeUp.current = onTimeUp;
  });
  // At zero, ask the server for the next screen; repeat every 2 s until the server has closed the game.
  useEffect(() => {
    if (left > 0) return;
    const t = setInterval(() => timeUp.current(), 2000);
    if (askedAt.current !== view.n) {
      askedAt.current = view.n;
      timeUp.current();
    }
    return () => clearInterval(t);
  }, [left, view.n]);

  const pct = Math.max(0, (left / info.seconds) * 100);
  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold">
          {info.name} <span className="font-normal text-muted">· game {view.index + 1} of {GAME_ORDER.length}</span>
        </span>
        <span className="flex items-center gap-3">
          <Badge tone="brand">Level {view.level}</Badge>
          <span className={`font-mono font-semibold ${left <= 20 ? "text-bad" : "text-ink"}`}>
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </span>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-ink/10" aria-hidden>
        <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      <Card className={`transition-shadow duration-200 ${flash === "ok" ? "ring-4 ring-ok/30" : flash === "bad" ? "ring-4 ring-bad/30" : ""}`}>
        <p className="sr-only" aria-live="polite">
          {flash === "ok" ? "Correct" : flash === "bad" ? "Not right" : ""}
        </p>
        {left <= 0 ? (
          <p className="py-10 text-center text-sm text-muted">Time is up. Saving…</p>
        ) : view.puzzle.kind === "digit" ? (
          <DigitBoard key={view.n} puzzle={view.puzzle} disabled={busy} onSubmit={(a) => onSubmit(view.n, a)} />
        ) : (
          <RuleBoard key={view.n} puzzle={view.puzzle} disabled={busy} onSubmit={(a) => onSubmit(view.n, a)} />
        )}
      </Card>
      <p className="text-center text-xs text-muted">Solved so far: {view.solved}</p>
    </div>
  );
}

function useSecondsLeft(deadline: number, offset: number) {
  const calc = () => Math.max(0, Math.ceil((deadline - (Date.now() + offset)) / 1000));
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((deadline - (Date.now() + offset)) / 1000))), 250);
    return () => clearInterval(t);
  }, [deadline, offset]);
  return left;
}

function Done({ view, busy, error, onRetake }: { view: Extract<RoundView, { status: "done" }>; busy: boolean; error: string | null; onRetake: () => void }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Game round"
        title="Your game round"
        action={
          <ButtonLink href="/aptitude" variant="secondary">
            All stages
          </ButtonLink>
        }
      >
        This score counts for 20% of your diagnostic, next to general aptitude (45%) and your domain test (35%).
      </PageHeader>
      {error && <Notice tone="bad">{error}</Notice>}
      <Card className="flex flex-wrap items-center justify-between gap-6">
        <div>
          <span className="block font-mono text-5xl font-semibold">{view.overall}</span>
          <span className="text-sm text-muted">game round score, out of 100</span>
        </div>
        {view.diagnostic != null && (
          <div className="text-right">
            <span className="text-sm text-muted">Diagnostic score now </span>
            <Badge tone={scoreTone(view.diagnostic)}>{view.diagnostic}</Badge>
          </div>
        )}
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        {view.games.map((g) => (
          <GameCard key={g.id} g={g} />
        ))}
      </div>
      <Card className="space-y-2 text-sm text-muted">
        <h2 className="text-sm font-semibold text-ink">What to do next</h2>
        <p>{advice(view.games)}</p>
        <Button variant="secondary" onClick={onRetake} disabled={busy}>
          {busy ? "Opening…" : "Retake the game round"}
        </Button>
      </Card>
    </div>
  );
}

function GameCard({ g }: { g: GameSummary }) {
  const acc = g.attempted ? Math.round((g.solved / g.attempted) * 100) : 0;
  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{GAMES[g.id].name}</h2>
        <Badge tone={scoreTone(g.score)}>{g.score}</Badge>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <Stat label="Solved" value={`${g.solved} of ${g.attempted}`} />
        <Stat label="Accuracy" value={`${acc}%`} />
        <Stat label="Top level" value={g.maxLevel ? `${g.maxLevel} of ${MAX_LEVEL}` : "–"} />
      </dl>
      {g.misses.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-muted">Some puzzles you missed</h3>
          <ul className="space-y-2">
            {g.misses.map((m, i) => (
              <li key={i} className="rounded-2xl bg-white/55 p-3 text-sm">
                <MissView m={m} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function MissView({ m }: { m: Miss }) {
  if (m.kind === "digit")
    return (
      <>
        <span className="font-mono">
          {m.equation} = {m.target}
        </span>
        <span className="mt-1 block text-xs text-muted">
          One right answer: <span className="font-mono text-ink">{m.right} = {m.target}</span>
        </span>
      </>
    );
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="space-y-1">
        <Row shapes={m.input} size={20} />
        <Row shapes={m.output} size={20} />
      </div>
      {m.known ? (
        <span className="flex items-center gap-2 text-xs text-muted">
          {m.known.at === "before" ? <Wiring card={m.known.card} muted /> : <Wiring card={m.right} />}
          then
          {m.known.at === "before" ? <Wiring card={m.right} /> : <Wiring card={m.known.card} muted />}
          <span>(right card in blue, placed card in grey)</span>
        </span>
      ) : (
        <>
          <span className="text-xs text-muted">The right card was</span>
          <Wiring card={m.right} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/55 p-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-mono font-semibold">{value}</dd>
    </div>
  );
}

function advice(games: GameSummary[]) {
  const weak = [...games].sort((a, b) => a.score - b.score)[0];
  const acc = weak.attempted ? weak.solved / weak.attempted : 0;
  if (weak.attempted === 0) return `You did not answer any ${GAMES[weak.id].name} puzzles. Retake the round when you have ${ROUND_MINUTES} quiet minutes.`;
  if (acc < 0.6) return `${GAMES[weak.id].name} accuracy was low. Slow down: wrong answers cost points and drop the level, so a careful right answer is worth more.`;
  if (weak.score < 60) return `${GAMES[weak.id].name} is your weaker game. Accuracy is fine; aim to answer a little faster so you reach the higher levels.`;
  return "Strong round. Real game rounds are 5-9 minutes per game, so keep this pace for the full time.";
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


function DigitBoard({ puzzle, disabled, onSubmit }: { puzzle: Extract<PublicPuzzle, { kind: "digit" }>; disabled: boolean; onSubmit: (digits: number[]) => void }) {
  const count = puzzle.left.filter((t) => t === "_").length;
  const [vals, setVals] = useState<(number | null)[]>(() => Array(count).fill(null));
  const [sel, setSel] = useState(0);

  const put = (d: number) => {
    if (disabled || vals.includes(d)) return;
    const v = [...vals];
    v[sel] = d;
    setVals(v);
    const empty = v.findIndex((x) => x == null);
    if (empty === -1) onSubmit(v as number[]);
    else setSel(empty);
  };
  const clear = (i: number) => {
    if (disabled) return;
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
        {puzzle.left.map((t, i) => {
          if (t !== "_")
            return (
              <span key={i} className="px-0.5">
                {t === "-" ? "−" : t}
              </span>
            );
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
        <span className="font-semibold">{puzzle.target}</span>
      </div>
      <div className="mx-auto grid max-w-64 grid-cols-3 gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <button
            key={d}
            type="button"
            disabled={disabled || vals.includes(d)}
            onClick={() => put(d)}
            className="h-14 rounded-2xl bg-white font-mono text-xl font-semibold shadow-[0_1px_2px_rgba(22,27,74,0.08)] transition hover:bg-brand-soft active:translate-y-px disabled:opacity-30"
          >
            {d}
          </button>
        ))}
      </div>
      <div className="text-center">
        <Button variant="ghost" disabled={disabled} onClick={() => onSubmit(vals.map((x) => x ?? 0))}>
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

function RuleBoard({ puzzle, disabled, onSubmit }: { puzzle: Extract<PublicPuzzle, { kind: "rule" }>; disabled: boolean; onSubmit: (option: number) => void }) {
  const choose = useRef((i: number) => {
    if (!disabled) onSubmit(i);
  });
  useEffect(() => {
    choose.current = (i: number) => {
      if (!disabled) onSubmit(i);
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[1-4]$/.test(e.key)) choose.current(Number(e.key) - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const known: RulePuzzle["known"] = puzzle.known;
  const gap = (
    <span className="inline-flex h-14 w-20 items-center justify-center rounded-xl border-2 border-dashed border-brand/50 text-lg font-semibold text-brand">?</span>
  );
  const middle = known ? (
    <div className="flex items-center gap-2">
      {known.at === "before" ? <Wiring card={known.card} muted /> : gap}
      <span className="text-muted">then</span>
      {known.at === "before" ? gap : <Wiring card={known.card} muted />}
    </div>
  ) : (
    gap
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center gap-2">
        <Row shapes={puzzle.input} />
        {middle}
        <Row shapes={puzzle.output} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {puzzle.options.map((c, i) => (
          <button
            key={i}
            type="button"
            disabled={disabled}
            onClick={() => onSubmit(i)}
            className="flex flex-col items-center gap-1 rounded-2xl bg-white py-2 shadow-[0_1px_2px_rgba(22,27,74,0.08)] transition hover:bg-brand-soft active:translate-y-px disabled:opacity-60"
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
