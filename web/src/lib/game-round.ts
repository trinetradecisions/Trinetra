import "server-only";
import { GRACE_MS, diagnosticScore, interviewLevel } from "./aptitude";
import {
  GAMES,
  GAME_ORDER,
  checkDigits,
  gameScore,
  makeDigitPuzzle,
  makeRulePuzzle,
  netPoints,
  nextLevel,
  showEquation,
  type Card,
  type DigitPuzzle,
  type GameId,
  type Miss,
  type PublicPuzzle,
  type RulePuzzle,
} from "./games";
import type { createAdminClient } from "./supabase/server";

type Admin = ReturnType<typeof createAdminClient>;

/**
 * Game round lifecycle shared by /api/games/start, /begin and /answer.
 * The round is two games played one after the other. Instructions are untimed; pressing Start on a game starts its
 * strict clock, which keeps running if the tab is closed. Puzzles and answers stay in game_rounds.state (hidden from
 * students); the browser gets one puzzle at a time without its answer.
 */

/** Safety cap on puzzles per game (keeps the state small; nobody honest gets near it in 5 minutes). */
const MAX_PUZZLES = 120;
/** Fastest believable answer: quicker taps are still checked but count as misses (stops scripted tapping). */
const MIN_MS = 250;

type Stored = { kind: "digit"; p: DigitPuzzle } | { kind: "rule"; p: RulePuzzle };

interface GameRun {
  id: GameId;
  startedAt: number | null;
  deadline: number | null;
  level: number;
  current: Stored | null;
  askedAt: number;
  results: { level: number; correct: boolean; ms: number }[];
  misses: Miss[];
  done: boolean;
}
export interface RoundState {
  games: GameRun[];
}

export interface RoundRecord {
  id: string;
  user_id: string;
  status: "in_progress" | "completed";
  state: RoundState;
  digit_lock: number | null;
  rule_shift: number | null;
  overall: number | null;
  started_at: string;
  completed_at: string | null;
}
export const ROUND_SELECT = "id, user_id, status, state, digit_lock, rule_shift, overall, started_at, completed_at";

export interface GameSummary {
  id: GameId;
  score: number;
  solved: number;
  attempted: number;
  maxLevel: number;
  misses: Miss[];
}

export type RoundView =
  | { status: "none" }
  | { status: "intro"; roundId: string; index: number; game: GameId }
  | {
      status: "play";
      roundId: string;
      index: number;
      game: GameId;
      deadline: number;
      serverNow: number;
      level: number;
      n: number;
      solved: number;
      puzzle: PublicPuzzle;
    }
  | {
      status: "done";
      roundId: string;
      completedAt: string | null;
      overall: number;
      diagnostic: number | null;
      games: GameSummary[];
    };

export function newState(): RoundState {
  return {
    games: GAME_ORDER.map((id) => ({ id, startedAt: null, deadline: null, level: 1, current: null, askedAt: 0, results: [], misses: [], done: false })),
  };
}

const make = (g: GameRun): Stored =>
  g.id === "digit-lock" ? { kind: "digit", p: makeDigitPuzzle(g.level) } : { kind: "rule", p: makeRulePuzzle(g.level) };

const toPublic = (s: Stored): PublicPuzzle =>
  s.kind === "digit"
    ? { kind: "digit", left: s.p.left, target: s.p.target }
    : { kind: "rule", input: s.p.input, output: s.p.output, known: s.p.known, options: s.p.options };

const activeIndex = (st: RoundState) => st.games.findIndex((g) => !g.done);

/** Closes any game whose clock has run out (answers within the grace period were already counted). */
function expireGames(st: RoundState, now = Date.now()): boolean {
  let changed = false;
  for (const g of st.games) {
    if (!g.done && g.deadline != null && now > g.deadline + GRACE_MS) {
      g.done = true;
      g.current = null;
      changed = true;
    }
  }
  return changed;
}

/** Starts the clock on the next game and deals its first puzzle. */
export function beginGame(st: RoundState, now = Date.now()): boolean {
  const i = activeIndex(st);
  if (i < 0) return false;
  const g = st.games[i];
  if (g.startedAt != null) return false;
  g.startedAt = now;
  g.deadline = now + GAMES[g.id].seconds * 1000;
  g.current = make(g);
  g.askedAt = now;
  return true;
}

/**
 * Checks one answer for the puzzle on screen. `n` is the puzzle number the browser answered (stale answers are ignored).
 * Digit Lock: answer = digits for the blanks, in order. Rule Shift: answer = option index.
 */
export function answer(st: RoundState, n: number, ans: unknown, now = Date.now()): { correct: boolean } | null {
  const i = activeIndex(st);
  if (i < 0) return null;
  const g = st.games[i];
  if (!g.current || g.deadline == null || now > g.deadline + GRACE_MS || n !== g.results.length) return null;
  const cur = g.current;
  let correct = false;
  if (cur.kind === "digit") {
    const digits = Array.isArray(ans) ? ans.map((x) => (Number.isInteger(x) ? (x as number) : null)) : [];
    correct = checkDigits(cur.p, digits);
    if (!correct && g.misses.length < 5)
      g.misses.push({
        kind: "digit",
        equation: showEquation(cur.p.left, digits.map((x) => (x != null && x >= 1 && x <= 9 ? x : null))),
        target: cur.p.target,
        right: showEquation(cur.p.left, cur.p.example),
      });
  } else {
    const k = Number.isInteger(ans) ? (ans as number) : -1;
    correct = k === cur.p.answer;
    if (!correct && g.misses.length < 5)
      g.misses.push({ kind: "rule", input: cur.p.input, output: cur.p.output, known: cur.p.known, right: cur.p.options[cur.p.answer] as Card });
  }
  const ms = now - g.askedAt;
  if (ms < MIN_MS) correct = false;
  g.results.push({ level: g.level, correct, ms });
  g.level = nextLevel(g.level, correct);
  if (g.results.length >= MAX_PUZZLES || now > g.deadline) {
    g.done = true;
    g.current = null;
  } else {
    g.current = make(g);
    g.askedAt = now;
  }
  return { correct };
}

export function summarise(st: RoundState): { games: GameSummary[]; overall: number } {
  const games = st.games.map((g) => ({
    id: g.id,
    score: gameScore(g.id, netPoints(g.results)),
    solved: g.results.filter((r) => r.correct).length,
    attempted: g.results.length,
    maxLevel: g.results.reduce((m, r) => (r.correct ? Math.max(m, r.level) : m), 0),
    misses: g.misses,
  }));
  return { games, overall: Math.round(games.reduce((s, g) => s + g.score, 0) / games.length) };
}

/** The screen to show for a round (expiring games first). Saves the round if that changed or finished it. */
export async function viewFor(admin: Admin, round: RoundRecord): Promise<RoundView> {
  const st = round.state;
  if (round.status === "completed") return doneView(admin, round);
  const changed = expireGames(st);
  const i = activeIndex(st);
  if (i < 0) return finishRound(admin, round, "timeout");
  if (changed) await admin.from("game_rounds").update({ state: st }).eq("id", round.id).eq("status", "in_progress");
  const g = st.games[i];
  if (g.startedAt == null || !g.current || g.deadline == null) return { status: "intro", roundId: round.id, index: i, game: g.id };
  return {
    status: "play",
    roundId: round.id,
    index: i,
    game: g.id,
    deadline: g.deadline,
    serverNow: Date.now(),
    level: g.level,
    n: g.results.length,
    solved: g.results.filter((r) => r.correct).length,
    puzzle: toPublic(g.current),
  };
}

async function doneView(admin: Admin, round: RoundRecord): Promise<RoundView> {
  const s = summarise(round.state);
  const { data } = await admin.from("readiness").select("diagnostic").eq("user_id", round.user_id).maybeSingle();
  return {
    status: "done",
    roundId: round.id,
    completedAt: round.completed_at,
    overall: round.overall ?? s.overall,
    diagnostic: (data?.diagnostic as number | null) ?? null,
    games: s.games,
  };
}

/** Scores the round, saves it, and folds it into readiness (20% of the diagnostic). */
export async function finishRound(admin: Admin, round: RoundRecord, endedBy: "completed" | "timeout"): Promise<RoundView> {
  const st = round.state;
  for (const g of st.games) {
    g.done = true;
    g.current = null;
  }
  const s = summarise(st);
  const now = new Date().toISOString();
  const score = (id: GameId) => s.games.find((g) => g.id === id)!.score;
  const { data: updated } = await admin
    .from("game_rounds")
    .update({
      state: st,
      status: "completed",
      digit_lock: score("digit-lock"),
      rule_shift: score("rule-shift"),
      overall: s.overall,
      ended_by: endedBy,
      completed_at: now,
    })
    .eq("id", round.id)
    .eq("status", "in_progress")
    .select("id");

  // Only the call that actually closed the round updates readiness (two tabs finishing at once count once).
  if (updated?.length) {
    const { data: prev } = await admin.from("readiness").select("aptitude, domain, interview_avg").eq("user_id", round.user_id).maybeSingle();
    const diagnostic = diagnosticScore((prev?.aptitude as number | null) ?? null, (prev?.domain as number | null) ?? null, s.overall);
    await admin.from("readiness").upsert({
      user_id: round.user_id,
      games: s.overall,
      diagnostic,
      interview_level: interviewLevel(diagnostic, (prev?.interview_avg as number | null) ?? null),
      updated_at: now,
    });
  }
  return doneView(admin, { ...round, status: "completed", completed_at: now, overall: s.overall });
}

/** The student's open round, else the latest finished one. */
export async function latestRound(admin: Admin, userId: string): Promise<RoundRecord | null> {
  const { data } = await admin.from("game_rounds").select(ROUND_SELECT).eq("user_id", userId).order("started_at", { ascending: false }).limit(1).maybeSingle();
  return (data as RoundRecord | null) ?? null;
}
