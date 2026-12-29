/**
 * Snake core rules — pure TypeScript, no Phaser (DESIGN.md §5).
 * Grid-based: head-first body, queued turns, injected RNG for food spawn.
 */

export type Point = { x: number; y: number };
export type Direction = "up" | "down" | "left" | "right";
export type SnakeEvent = "eat" | "die" | "win";

export type SnakeStatus = "playing" | "over" | "won";

export interface SnakeState {
  readonly cols: number;
  readonly rows: number;
  /** Head first. */
  readonly snake: readonly Point[];
  readonly dir: Direction;
  /** One pending turn, applied on the next step. */
  readonly queued: Direction | null;
  /** null once the board is completely full. */
  readonly food: Point | null;
  readonly score: number;
  readonly status: SnakeStatus;
}

const DELTA: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OPPOSITE: Record<Direction, Direction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

function inBounds(p: Point, cols: number, rows: number): boolean {
  return p.x >= 0 && p.x < cols && p.y >= 0 && p.y < rows;
}

function same(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

/** Pick a random free cell (excluding the snake). null when board is full. */
export function spawnFood(
  cols: number,
  rows: number,
  snake: readonly Point[],
  rng: () => number,
): Point | null {
  const free: Point[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!snake.some((s) => s.x === x && s.y === y)) free.push({ x, y });
    }
  }
  if (free.length === 0) return null;
  return free[Math.floor(rng() * free.length) % free.length];
}

export function createSnakeState(
  cols: number = 24,
  rows: number = 13,
  rng: () => number = Math.random,
): SnakeState {
  const cy = Math.floor(rows / 2);
  const head = { x: Math.floor(cols / 2), y: cy };
  const snake: Point[] = [head, { x: head.x - 1, y: cy }, { x: head.x - 2, y: cy }];
  return {
    cols,
    rows,
    snake,
    dir: "right",
    queued: null,
    food: spawnFood(cols, rows, snake, rng),
    score: 0,
    status: "playing",
  };
}

/**
 * Queue a turn. Rejects reversals against the *current* direction (so two
 * quick turns can't flip the snake into itself) and replaces any queued turn.
 */
export function queueDirection(state: SnakeState, dir: Direction): SnakeState {
  if (state.status !== "playing") return state;
  if (dir === state.dir || dir === OPPOSITE[state.dir]) return state;
  return { ...state, queued: dir };
}

export interface SnakeStepResult {
  readonly state: SnakeState;
  readonly events: readonly SnakeEvent[];
}

/** Advance one tick: apply queued turn, move, eat/collide. */
export function stepSnake(
  state: SnakeState,
  rng: () => number = Math.random,
): SnakeStepResult {
  if (state.status !== "playing") return { state, events: [] };

  const dir = state.queued ?? state.dir;
  const head = state.snake[0];
  const next: Point = { x: head.x + DELTA[dir].x, y: head.y + DELTA[dir].y };

  if (!inBounds(next, state.cols, state.rows)) {
    return { state: { ...state, dir, queued: null, status: "over" }, events: ["die"] };
  }

  const willGrow = state.food !== null && same(next, state.food);
  // The tail vacates its cell this tick unless we grow.
  const body = willGrow ? state.snake : state.snake.slice(0, -1);
  if (body.some((s) => same(s, next))) {
    return { state: { ...state, dir, queued: null, status: "over" }, events: ["die"] };
  }

  const snake = [next, ...(willGrow ? state.snake : state.snake.slice(0, -1))];
  const score = willGrow ? state.score + 10 : state.score;
  const food = willGrow
    ? spawnFood(state.cols, state.rows, snake, rng)
    : state.food;
  const won = willGrow && food === null;

  return {
    state: {
      ...state,
      dir,
      queued: null,
      snake,
      score,
      food,
      status: won ? "won" : "playing",
    },
    events: willGrow ? (won ? ["eat", "win"] : ["eat"]) : [],
  };
}
