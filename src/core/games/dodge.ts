/**
 * Dodge core rules — pure TypeScript, no Phaser (DESIGN.md §5).
 * Falling obstacles + collectible stars; difficulty ramps with elapsed time.
 * All randomness flows through an injected RNG (deterministic tests).
 */

export type DodgeEvent = "star" | "crash";

export interface FallingRect {
  x: number; // top-left
  y: number;
  w: number;
  h: number;
  vy: number;
}

export interface DodgeState {
  /** Player centre. */
  readonly playerX: number;
  readonly playerY: number;
  readonly obstacles: readonly FallingRect[];
  readonly stars: readonly FallingRect[];
  readonly score: number;
  /** Milliseconds survived (difficulty ramp + survival score). */
  readonly elapsed: number;
  readonly obstacleTimer: number;
  readonly starTimer: number;
  readonly status: "playing" | "over";
}

export interface DodgeInput {
  x: number; // -1..1 (clamped/rounded internally)
  y: number;
}

export const ARENA = { left: 8, right: 312, top: 26, bottom: 174 } as const;
export const PLAYER_SIZE = 10;
export const PLAYER_SPEED = 130; // px/s
export const OBSTACLE_W = [8, 10, 12] as const;
export const STAR_SIZE = 6;

/** ms between obstacle spawns — shrinks over time, floored. */
export function obstacleInterval(elapsedMs: number): number {
  return Math.max(350, 900 - elapsedMs / 40);
}

/** Obstacle fall speed (px/s) — grows over time, capped. */
export function obstacleSpeed(elapsedMs: number, rng: () => number): number {
  return 45 + Math.min(70, elapsedMs / 200) + rng() * 25;
}

/** ms between star spawns — shrinks slowly, floored. */
export function starInterval(elapsedMs: number): number {
  return Math.max(900, 1600 - elapsedMs / 60);
}

export function createDodgeState(rng: () => number = Math.random): DodgeState {
  return {
    playerX: (ARENA.left + ARENA.right) / 2,
    playerY: ARENA.bottom - 20,
    obstacles: [],
    stars: [],
    score: 0,
    elapsed: 0,
    obstacleTimer: obstacleInterval(0) * (0.6 + rng() * 0.4),
    starTimer: starInterval(0) * (0.5 + rng() * 0.5),
    status: "playing",
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function overlaps(
  ax: number, ay: number, aw: number, ah: number,
  bx: number, by: number, bw: number, bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function spawnObstacle(elapsedMs: number, rng: () => number): FallingRect {
  const w = OBSTACLE_W[Math.floor(rng() * OBSTACLE_W.length) % OBSTACLE_W.length];
  const x = ARENA.left + rng() * (ARENA.right - ARENA.left - w);
  return { x, y: ARENA.top - 12, w, h: w, vy: obstacleSpeed(elapsedMs, rng) };
}

function spawnStar(rng: () => number): FallingRect {
  const x = ARENA.left + rng() * (ARENA.right - ARENA.left - STAR_SIZE);
  return { x, y: ARENA.top - 8, w: STAR_SIZE, h: STAR_SIZE, vy: 55 + rng() * 20 };
}

export interface DodgeUpdateResult {
  readonly state: DodgeState;
  readonly events: readonly DodgeEvent[];
}

/**
 * Advance by `dtMs` milliseconds with normalised movement input.
 * Score: +10 per star, +1 per whole second survived.
 */
export function updateDodge(
  state: DodgeState,
  input: DodgeInput,
  dtMs: number,
  rng: () => number = Math.random,
): DodgeUpdateResult {
  if (state.status !== "playing" || dtMs <= 0) return { state, events: [] };

  const events: DodgeEvent[] = [];
  const ix = clamp(Math.round(input.x), -1, 1);
  const iy = clamp(Math.round(input.y), -1, 1);
  const dt = dtMs / 1000;

  const elapsed = state.elapsed + dtMs;
  const secondsGained = Math.floor(elapsed / 1000) - Math.floor(state.elapsed / 1000);
  let score = state.score + secondsGained;

  const half = PLAYER_SIZE / 2;
  const playerX = clamp(
    state.playerX + ix * PLAYER_SPEED * dt,
    ARENA.left + half,
    ARENA.right - half,
  );
  const playerY = clamp(
    state.playerY + iy * PLAYER_SPEED * dt,
    ARENA.top + half,
    ARENA.bottom - half,
  );

  // Timers & spawning
  let obstacleTimer = state.obstacleTimer - dtMs;
  let starTimer = state.starTimer - dtMs;
  let obstacles = [...state.obstacles];
  let stars = [...state.stars];
  if (obstacleTimer <= 0) {
    obstacles.push(spawnObstacle(elapsed, rng));
    obstacleTimer = obstacleInterval(elapsed) * (0.7 + rng() * 0.6);
  }
  if (starTimer <= 0) {
    stars.push(spawnStar(rng));
    starTimer = starInterval(elapsed) * (0.7 + rng() * 0.6);
  }

  // Fall
  obstacles = obstacles
    .map((o) => ({ ...o, y: o.y + o.vy * dt }))
    .filter((o) => o.y <= ARENA.bottom + o.h);
  stars = stars.map((s) => ({ ...s, y: s.y + s.vy * dt }));

  // Star pickup
  const kept: FallingRect[] = [];
  for (const star of stars) {
    const picked =
      star.y > ARENA.bottom
        ? false
        : overlaps(
            playerX - half, playerY - half, PLAYER_SIZE, PLAYER_SIZE,
            star.x, star.y, star.w, star.h,
          );
    if (picked) {
      score += 10;
      events.push("star");
    } else if (star.y <= ARENA.bottom + star.h) {
      kept.push(star);
    }
  }
  stars = kept;

  // Crash
  let status: DodgeState["status"] = "playing";
  for (const obstacle of obstacles) {
    if (
      overlaps(
        playerX - half, playerY - half, PLAYER_SIZE, PLAYER_SIZE,
        obstacle.x, obstacle.y, obstacle.w, obstacle.h,
      )
    ) {
      status = "over";
      events.push("crash");
      break;
    }
  }

  return {
    state: {
      ...state,
      playerX,
      playerY,
      obstacles,
      stars,
      score,
      elapsed,
      obstacleTimer,
      starTimer,
      status,
    },
    events,
  };
}
