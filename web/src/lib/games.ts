/**
 * Practice games for game-based aptitude rounds (Capgemini, Cognizant, P&G and others use this style of test).
 * Original TRINETRA puzzles in two common genres; pure functions, safe on client and server.
 *
 * - Digit Lock: fill the blanks of an equation with digits 1-9, each digit at most once.
 * - Rule Shift: find the card that rearranges the top row of symbols into the bottom row.
 *
 * Both run for a fixed time, get harder after a correct answer and easier after a miss (levels 1-6),
 * and score points = the level of each puzzle solved.
 */

export type GameId = "digit-lock" | "rule-shift";

export const GAMES: Record<GameId, { name: string; seconds: number; blurb: string; trains: string }> = {
  "digit-lock": {
    name: "Digit Lock",
    seconds: 240,
    blurb: "Fill the blanks so the equation is true. Each digit 1-9 can be used only once per equation.",
    trains: "Quick mental maths under time pressure, like the digit puzzles in game-based aptitude rounds.",
  },
  "rule-shift": {
    name: "Rule Shift",
    seconds: 240,
    blurb: "Pick the card that turns the top row of symbols into the bottom row. Each card moves symbols along its lines.",
    trains: "Spotting a rule from an example and switching rules fast, like the symbol-order puzzles in game-based rounds.",
  },
};

export const MAX_LEVEL = 6;
export const nextLevel = (level: number, correct: boolean) => Math.max(1, Math.min(MAX_LEVEL, level + (correct ? 1 : -1)));

const rand = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(a: readonly T[]): T => a[rand(a.length)];
function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ------------------------------------------------------------------ Digit Lock */

export type Op = "+" | "-" | "×" | "÷";
/** Equation left side: "_" is a blank, the rest are operators or brackets. */
export type Tok = "_" | Op | "(" | ")";
export interface DigitPuzzle {
  left: Tok[];
  target: number;
  /** One valid answer (blanks in order), shown after a miss. */
  example: number[];
}

// Templates by level: more blanks and harder operators as the level rises.
const TEMPLATES: Tok[][][] = [
  /* 1 */ [["_", "+", "_"], ["_", "-", "_"]],
  /* 2 */ [["_", "×", "_"], ["_", "+", "_", "-", "_"]],
  /* 3 */ [["_", "×", "_", "+", "_"], ["_", "×", "_", "-", "_"], ["_", "+", "_", "×", "_"]],
  /* 4 */ [["(", "_", "+", "_", ")", "×", "_"], ["_", "×", "_", "÷", "_"], ["_", "×", "_", "-", "_", "-", "_"]],
  /* 5 */ [["_", "×", "_", "+", "_", "×", "_"], ["(", "_", "-", "_", ")", "×", "_", "+", "_"], ["_", "×", "_", "÷", "_", "+", "_"]],
  /* 6 */ [["_", "×", "_", "-", "_", "×", "_"], ["(", "_", "+", "_", ")", "×", "(", "_", "-", "_", ")"], ["_", "×", "_", "×", "_", "÷", "_"]],
];

const PREC: Record<Op, number> = { "+": 1, "-": 1, "×": 2, "÷": 2 };

/** Evaluates the left side with the digits filled in, normal precedence. Null if a division is not exact. */
export function evaluate(left: Tok[], digits: number[]): number | null {
  const out: number[] = [];
  const ops: (Op | "(")[] = [];
  let d = 0;
  const apply = (): boolean => {
    const op = ops.pop() as Op;
    const b = out.pop()!;
    const a = out.pop()!;
    if (op === "÷") {
      if (b === 0 || a % b !== 0) return false;
      out.push(a / b);
    } else out.push(op === "+" ? a + b : op === "-" ? a - b : a * b);
    return true;
  };
  for (const t of left) {
    if (t === "_") out.push(digits[d++]);
    else if (t === "(") ops.push(t);
    else if (t === ")") {
      while (ops.length && ops[ops.length - 1] !== "(") if (!apply()) return null;
      ops.pop();
    } else {
      while (ops.length && ops[ops.length - 1] !== "(" && PREC[ops[ops.length - 1] as Op] >= PREC[t]) if (!apply()) return null;
      ops.push(t);
    }
  }
  while (ops.length) if (!apply()) return null;
  return out[0] ?? null;
}

export const blanks = (left: Tok[]) => left.filter((t) => t === "_").length;

/** A filled equation is right when every blank has a different digit 1-9 and the value equals the target. */
export function checkDigits(p: DigitPuzzle, digits: (number | null)[]): boolean {
  if (digits.length !== blanks(p.left) || digits.some((x) => x == null || x < 1 || x > 9)) return false;
  if (new Set(digits).size !== digits.length) return false;
  return evaluate(p.left, digits as number[]) === p.target;
}

export function makeDigitPuzzle(level: number): DigitPuzzle {
  const lv = Math.max(1, Math.min(MAX_LEVEL, level));
  for (;;) {
    const left = pick(TEMPLATES[lv - 1]);
    const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, blanks(left));
    const v = evaluate(left, digits);
    // Positive, not trivially small, and small enough to work out in your head.
    const max = lv <= 1 ? 17 : lv <= 3 ? 80 : 120;
    if (v != null && v >= 2 && v <= max) return { left, target: v, example: digits };
  }
}

export const showEquation = (left: Tok[], digits: (number | null)[]) => {
  let d = 0;
  return left.map((t) => (t === "_" ? String(digits[d++] ?? "_") : t === "-" ? "−" : t)).join(" ");
};

/* ------------------------------------------------------------------ Rule Shift */

/** A card rearranges four positions: output[i] = input[card[i]]. */
export type Card = [number, number, number, number];
export type Shape = "circle" | "triangle" | "square" | "diamond" | "star" | "hexagon";
export const SHAPES: Shape[] = ["circle", "triangle", "square", "diamond", "star", "hexagon"];

export interface RulePuzzle {
  input: Shape[];
  output: Shape[];
  /** Harder levels: a known card applied before or after the one to find. */
  known: { card: Card; at: "before" | "after" } | null;
  options: Card[];
  answer: number;
}

const ALL_CARDS: Card[] = (() => {
  const res: Card[] = [];
  const perm = (cur: number[], rest: number[]) => {
    if (!rest.length) return void res.push(cur as Card);
    rest.forEach((x, i) => perm([...cur, x], rest.filter((_, j) => j !== i)));
  };
  perm([], [0, 1, 2, 3]);
  return res.filter((c) => c.some((x, i) => x !== i)); // no "do nothing" card
})();
// Easy cards: one swap, or the whole row reversed.
const EASY = ALL_CARDS.filter((c) => c.filter((x, i) => x !== i).length === 2 || c.join("") === "3210");

export const applyCard = <T,>(row: T[], card: Card): T[] => card.map((from) => row[from]);
const sameCard = (a: Card, b: Card) => a.every((x, i) => x === b[i]);

export function makeRulePuzzle(level: number): RulePuzzle {
  const lv = Math.max(1, Math.min(MAX_LEVEL, level));
  for (;;) {
    const input = shuffle([...SHAPES]).slice(0, 4);
    const pool = lv <= 2 ? EASY : ALL_CARDS;
    const secret = pick(pool);
    let known: RulePuzzle["known"] = null;
    let output: Shape[];
    if (lv >= 4) {
      known = { card: pick(ALL_CARDS), at: Math.random() < 0.5 ? "before" : "after" };
      output = known.at === "before" ? applyCard(applyCard(input, known.card), secret) : applyCard(applyCard(input, secret), known.card);
    } else output = applyCard(input, secret);
    if (output.every((s, i) => s === input[i])) continue; // the answer must visibly change something

    const options: Card[] = [secret];
    // Distractors: from the same pool on low levels, so they look alike; any card later.
    while (options.length < 4) {
      const c = pick(lv <= 2 ? EASY : ALL_CARDS);
      if (!options.some((o) => sameCard(o, c))) options.push(c);
    }
    shuffle(options);
    return { input, output, known, options, answer: options.findIndex((o) => sameCard(o, secret)) };
  }
}

/* ------------------------------------------------------------------ Scores */

export interface GameResult {
  game: GameId;
  points: number;
  correct: number;
  attempted: number;
  maxLevel: number;
  /** Average time per correct answer, in milliseconds. */
  avgMs: number;
  durationS: number;
}

/** Server-side check of a posted score: shape and plausible bounds (a practice score, not a graded one). */
export function validResult(x: unknown): GameResult | null {
  if (!x || typeof x !== "object") return null;
  const r = x as Record<string, unknown>;
  const int = (v: unknown, lo: number, hi: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : null);
  const game = r.game === "digit-lock" || r.game === "rule-shift" ? r.game : null;
  const attempted = int(r.attempted, 0, 300);
  const correct = int(r.correct, 0, 300);
  const maxLevel = int(r.maxLevel, 1, MAX_LEVEL);
  const points = int(r.points, 0, 300 * MAX_LEVEL);
  const avgMs = int(r.avgMs, 0, 600_000);
  const durationS = int(r.durationS, 0, 600);
  if (!game || attempted == null || correct == null || maxLevel == null || points == null || avgMs == null || durationS == null) return null;
  if (correct > attempted || points > correct * MAX_LEVEL || points < correct) return null;
  return { game, points, correct, attempted, maxLevel, avgMs, durationS };
}
