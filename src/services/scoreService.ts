/**
 * Score persistence: localStorage IO + core/score.ts rules (DESIGN.md §5).
 * Schema: { version: 1, data: { [gameId]: ScoreRecord[] } } — corrupt
 * entries are sanitized on read, never crash the game.
 */
import { mergeScoreboard, sanitizeScoreboard, type ScoreRecord } from "../core/score";
import {
  createResilientBackend,
  defaultBackend,
  readEnvelope,
  writeEnvelope,
  type StorageBackend,
} from "./storage";

const STORAGE_KEY = "pixelarcade.scores";
const SCHEMA_VERSION = 1;

type ScoresData = Record<string, ScoreRecord[]>;

export interface AddScoreResult {
  /** 1-based rank after insertion, or null when outside the top board. */
  rank: number | null;
  /** True when the score beats the previous best for this game. */
  isRecord: boolean;
}

function sanitizeScoresData(raw: unknown): ScoresData {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const result: ScoresData = {};
  for (const [gameId, board] of Object.entries(raw as Record<string, unknown>)) {
    if (gameId.length === 0) continue;
    const sanitized = sanitizeScoreboard(board);
    if (sanitized.length > 0) result[gameId] = sanitized;
  }
  return result;
}

export class ScoreService {
  private readonly backend: StorageBackend;

  constructor(backend: StorageBackend = defaultBackend()) {
    this.backend = createResilientBackend(backend);
  }

  private load(): ScoresData {
    const raw = readEnvelope<unknown>(this.backend, STORAGE_KEY, SCHEMA_VERSION, {});
    return sanitizeScoresData(raw);
  }

  private save(data: ScoresData): boolean {
    return writeEnvelope(this.backend, STORAGE_KEY, SCHEMA_VERSION, data);
  }

  /** Top scores for one game, best first (max 10). */
  getScores(gameId: string): ScoreRecord[] {
    return sanitizeScoreboard(this.load()[gameId]);
  }

  /** Persist a finished run and report its rank / record status. */
  addScore(gameId: string, score: number, at: number = Date.now()): AddScoreResult {
    if (typeof gameId !== "string" || gameId.trim().length === 0) {
      throw new Error("addScore: gameId must be a non-empty string");
    }
    if (typeof score !== "number" || !Number.isFinite(score) || score < 0) {
      throw new Error("addScore: score must be a non-negative finite number");
    }
    const data = this.load();
    const { list, rank, isRecord } = mergeScoreboard(data[gameId] ?? [], { score, at });
    data[gameId] = list;
    this.save(data);
    return { rank, isRecord };
  }

  /** Wipe one game's leaderboard. Returns false when there was nothing to wipe. */
  clearGame(gameId: string): boolean {
    if (typeof gameId !== "string" || gameId.trim().length === 0) {
      throw new Error("clearGame: gameId must be a non-empty string");
    }
    const data = this.load();
    if (!(gameId in data)) return false;
    delete data[gameId];
    this.save(data);
    return true;
  }
}
