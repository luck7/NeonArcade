/**
 * Scoreboard rules (DESIGN.md §5): pure functions, unit-tested without IO.
 * Storage lives in services/scoreService.ts.
 */

export interface ScoreRecord {
  /** Final score of one run. */
  score: number;
  /** Epoch ms when the run ended — breaks ties (earlier run ranks first). */
  at: number;
}

/** Leaderboard depth per game (DESIGN.md §7: local Top 10). */
export const MAX_SCORE_ENTRIES = 10;

export function isValidScoreRecord(value: unknown): value is ScoreRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<ScoreRecord>;
  return (
    typeof record.score === "number" &&
    Number.isFinite(record.score) &&
    record.score >= 0 &&
    typeof record.at === "number" &&
    Number.isFinite(record.at)
  );
}

function compare(a: ScoreRecord, b: ScoreRecord): number {
  if (b.score !== a.score) return b.score - a.score;
  return a.at - b.at;
}

/** Filter arbitrary stored data into a valid, sorted, capped scoreboard. */
export function sanitizeScoreboard(raw: unknown): ScoreRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isValidScoreRecord).sort(compare).slice(0, MAX_SCORE_ENTRIES);
}

export interface MergeResult {
  /** The resulting top-`MAX_SCORE_ENTRIES` board (entry included when it ranks). */
  list: ScoreRecord[];
  /** 1-based rank of the entry, or `null` when it did not make the board. */
  rank: number | null;
  /** True when the entry beats the previous best (or the board was empty). */
  isRecord: boolean;
}

/**
 * Insert `entry` into `list` and report its rank.
 * Throws on an invalid entry — callers validate user input at the boundary.
 */
export function mergeScoreboard(list: unknown, entry: ScoreRecord): MergeResult {
  if (!isValidScoreRecord(entry)) {
    throw new TypeError("mergeScoreboard: entry must be a valid ScoreRecord");
  }
  const base = sanitizeScoreboard(list);
  const isRecord = base.length === 0 || entry.score > base[0].score;
  const combined = [...base, entry].sort(compare);
  const index = combined.indexOf(entry);
  if (index >= MAX_SCORE_ENTRIES) {
    return { list: base, rank: null, isRecord };
  }
  return { list: combined.slice(0, MAX_SCORE_ENTRIES), rank: index + 1, isRecord };
}
