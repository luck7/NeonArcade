/**
 * Breakout core rules — pure TypeScript, no Phaser (DESIGN.md §5).
 * Fixed-precision float positions; the scene feeds real deltas (dt seconds).
 */

export type BrickEvent = "paddle" | "brick" | "life" | "die" | "win";

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface BrickState {
  readonly paddleX: number; // paddle centre
  readonly ball: Ball;
  /** ROWS × COLS, true = alive, row 0 = top. */
  readonly bricks: readonly boolean[];
  readonly score: number;
  readonly lives: number;
  readonly status: "playing" | "over" | "won";
}

// --- geometry (matches the 320×180 base resolution) ---
export const FIELD = { left: 16, right: 304, top: 24, bottom: 176 } as const;
export const PADDLE_W = 48;
export const PADDLE_H = 6;
export const PADDLE_Y = 166;
export const PADDLE_SPEED = 200;
export const BALL_R = 3;
export const BALL_SPEED = 130;
export const BRICK_COLS = 8;
export const BRICK_ROWS = 4;
export const BRICK_W = 34;
export const BRICK_H = 10;
export const BRICK_GAP = 2;
export const BRICK_X0 = 16;
export const BRICK_Y0 = 34;

export function brickRect(row: number, col: number): { x: number; y: number } {
  return {
    x: BRICK_X0 + col * (BRICK_W + BRICK_GAP),
    y: BRICK_Y0 + row * (BRICK_H + BRICK_GAP),
  };
}

/** Points for breaking a brick: higher rows are worth more. */
export function brickPoints(row: number): number {
  return (BRICK_ROWS - row) * 5;
}

export function createBrickState(): BrickState {
  const speed = BALL_SPEED;
  return {
    paddleX: (FIELD.left + FIELD.right) / 2,
    ball: {
      x: (FIELD.left + FIELD.right) / 2,
      y: PADDLE_Y - 20,
      vx: speed * 0.5,
      vy: -speed * 0.866,
    },
    bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(true),
    score: 0,
    lives: 3,
    status: "playing",
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const CONTACT_EPSILON = 1e-7;
const TIME_EPSILON = 1e-12;

function ballOverlapsRect(
  ball: Pick<Ball, "x" | "y">,
  x: number,
  y: number,
  w: number,
  h: number,
  epsilon = 0,
): boolean {
  const cx = clamp(ball.x, x, x + w);
  const cy = clamp(ball.y, y, y + h);
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const radius = BALL_R + epsilon;
  return dx * dx + dy * dy <= radius * radius;
}

/** Entry time for a point moving linearly through an axis-aligned rectangle. */
function rayRectEntry(
  px: number,
  py: number,
  vx: number,
  vy: number,
  rect: Rect,
  maxT: number,
): number | null {
  let enter = 0;
  let exit = maxT;
  const axes = [
    [px, vx, rect.x, rect.x + rect.w],
    [py, vy, rect.y, rect.y + rect.h],
  ] as const;

  for (const [position, velocity, min, max] of axes) {
    if (Math.abs(velocity) <= TIME_EPSILON) {
      if (position < min - CONTACT_EPSILON || position > max + CONTACT_EPSILON) return null;
      continue;
    }
    const a = (min - position) / velocity;
    const b = (max - position) / velocity;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (enter > exit + CONTACT_EPSILON) return null;
  }

  if (enter < -TIME_EPSILON || enter > maxT + TIME_EPSILON) return null;
  return clamp(enter, 0, maxT);
}

/**
 * First contact between a moving circle and a rectangle. The rectangle is
 * expanded by the radius for side contacts; rounded corners are tested as
 * circles so a diagonal hit cannot tunnel through a corner.
 */
function sweptCircleRect(
  px: number,
  py: number,
  vx: number,
  vy: number,
  rect: Rect,
  maxT: number,
): number | null {
  if (ballOverlapsRect({ x: px, y: py }, rect.x, rect.y, rect.w, rect.h)) return 0;

  let best = Number.POSITIVE_INFINITY;
  const consider = (t: number | null): void => {
    if (t === null || t < -TIME_EPSILON || t > maxT + TIME_EPSILON) return;
    const time = clamp(t, 0, maxT);
    const x = px + vx * time;
    const y = py + vy * time;
    if (ballOverlapsRect({ x, y }, rect.x, rect.y, rect.w, rect.h, CONTACT_EPSILON)) {
      best = Math.min(best, time);
    }
  };

  // Centre regions for contacts with the four straight sides.
  const sideRegions: Rect[] = [
    { x: rect.x - BALL_R, y: rect.y, w: BALL_R, h: rect.h },
    { x: rect.x + rect.w, y: rect.y, w: BALL_R, h: rect.h },
    { x: rect.x, y: rect.y - BALL_R, w: rect.w, h: BALL_R },
    { x: rect.x, y: rect.y + rect.h, w: rect.w, h: BALL_R },
  ];
  for (const region of sideRegions) {
    consider(rayRectEntry(px, py, vx, vy, region, maxT));
  }

  // The four rounded corners of the circle/rectangle Minkowski sum.
  const corners = [
    { x: rect.x, y: rect.y, left: true, top: true },
    { x: rect.x + rect.w, y: rect.y, left: false, top: true },
    { x: rect.x, y: rect.y + rect.h, left: true, top: false },
    { x: rect.x + rect.w, y: rect.y + rect.h, left: false, top: false },
  ];
  const a = vx * vx + vy * vy;
  if (a > TIME_EPSILON) {
    for (const corner of corners) {
      const ox = px - corner.x;
      const oy = py - corner.y;
      const b = 2 * (ox * vx + oy * vy);
      const c = ox * ox + oy * oy - BALL_R * BALL_R;
      const discriminant = b * b - 4 * a * c;
      if (discriminant < -CONTACT_EPSILON) continue;
      const root = Math.sqrt(Math.max(0, discriminant));
      const denominator = 2 * a;
      for (const t of [(-b - root) / denominator, (-b + root) / denominator]) {
        if (t < -TIME_EPSILON || t > maxT + TIME_EPSILON) continue;
        const time = clamp(t, 0, maxT);
        const x = px + vx * time;
        const y = py + vy * time;
        const inCorner =
          (corner.left ? x <= corner.x + CONTACT_EPSILON : x >= corner.x - CONTACT_EPSILON) &&
          (corner.top ? y <= corner.y + CONTACT_EPSILON : y >= corner.y - CONTACT_EPSILON);
        if (inCorner) consider(time);
      }
    }
  }

  return best === Number.POSITIVE_INFINITY ? null : best;
}

interface Hit {
  t: number;
  kind: "wall" | "brick" | "paddle" | "bottom";
  priority: number;
  index?: number;
  side?: "left" | "right" | "top";
}

function earlierHit(candidate: Hit | null, current: Hit | null): Hit | null {
  if (!candidate) return current;
  if (!current) return candidate;
  if (candidate.t < current.t - TIME_EPSILON) return candidate;
  if (Math.abs(candidate.t - current.t) <= TIME_EPSILON && candidate.priority < current.priority) {
    return candidate;
  }
  return current;
}

function wallHit(ball: Ball, maxT: number): Hit | null {
  let best: Hit | null = null;
  const consider = (t: number, side: "left" | "right" | "top", priority: number): void => {
    if (t < -TIME_EPSILON || t > maxT + TIME_EPSILON) return;
    best = earlierHit({ t: clamp(t, 0, maxT), kind: "wall", priority, side }, best);
  };

  if (ball.x - BALL_R < FIELD.left) consider(0, "left", 0);
  else if (ball.vx < 0) consider((FIELD.left + BALL_R - ball.x) / ball.vx, "left", 0);

  if (ball.x + BALL_R > FIELD.right) consider(0, "right", 1);
  else if (ball.vx > 0) consider((FIELD.right - BALL_R - ball.x) / ball.vx, "right", 1);

  if (ball.y - BALL_R < FIELD.top) consider(0, "top", 2);
  else if (ball.vy < 0) consider((FIELD.top + BALL_R - ball.y) / ball.vy, "top", 2);

  return best;
}

function bottomHit(ball: Ball, maxT: number): Hit | null {
  if (ball.y - BALL_R > FIELD.bottom) return { t: 0, kind: "bottom", priority: 3 };
  if (ball.vy <= 0) return null;
  const t = (FIELD.bottom + BALL_R - ball.y) / ball.vy;
  if (t < -TIME_EPSILON || t > maxT + TIME_EPSILON) return null;
  return { t: clamp(t, 0, maxT), kind: "bottom", priority: 3 };
}

/** Bounce using the original least-penetration axis and scoring rules. */
function bounceOffBrick(ball: Ball, rect: Rect): void {
  const rectCx = rect.x + rect.w / 2;
  const rectCy = rect.y + rect.h / 2;
  const overlapX = BALL_R + rect.w / 2 - Math.abs(ball.x - rectCx);
  const overlapY = BALL_R + rect.h / 2 - Math.abs(ball.y - rectCy);
  if (overlapX < overlapY) {
    ball.vx = ball.vx > 0 ? -Math.abs(ball.vx) : Math.abs(ball.vx);
    ball.x += ball.vx > 0 ? overlapX : -overlapX;
  } else {
    ball.vy = ball.vy > 0 ? -Math.abs(ball.vy) : Math.abs(ball.vy);
    ball.y += ball.vy > 0 ? overlapY : -overlapY;
  }
}

export interface BrickUpdateResult {
  readonly state: BrickState;
  readonly events: readonly BrickEvent[];
}

/**
 * Advance the simulation by `dt` seconds with paddle input in [-1, 1].
 *
 * Collision times are computed against the whole frame trajectory rather than
 * just its final position. This covers fast balls, a moving paddle, and
 * circle/rectangle corners without depending on a frame-rate-sized substep.
 * A brick, life reset, or terminal event ends the old trajectory; subsequent
 * motion resumes on the next rendered frame, preserving one-hit event semantics.
 */
export function updateBrick(
  state: BrickState,
  input: number,
  dt: number,
): BrickUpdateResult {
  if (state.status !== "playing" || !Number.isFinite(dt) || dt <= 0) {
    return { state, events: [] };
  }

  const move = clamp(Math.round(input), -1, 1);
  const events: BrickEvent[] = [];
  const ball: Ball = { ...state.ball };
  let paddleX = state.paddleX;
  let bricks = state.bricks;
  let score = state.score;
  let lives = state.lives;
  let status: BrickState["status"] = "playing";
  let remaining = dt;

  const result = (): BrickUpdateResult => ({
    state: { ...state, paddleX, ball, bricks, score, lives, status },
    events,
  });

  while (remaining > 0) {
    // Paddle motion is linear until it reaches a field boundary. Using the
    // actual clamped displacement also gives the correct relative velocity.
    const paddleEnd = clamp(
      paddleX + move * PADDLE_SPEED * remaining,
      FIELD.left + PADDLE_W / 2,
      FIELD.right - PADDLE_W / 2,
    );
    const paddleVelocity = (paddleEnd - paddleX) / remaining;

    let hit = wallHit(ball, remaining);

    for (let row = 0; row < BRICK_ROWS; row++) {
      for (let col = 0; col < BRICK_COLS; col++) {
        const index = row * BRICK_COLS + col;
        if (!bricks[index]) continue;
        const { x, y } = brickRect(row, col);
        const t = sweptCircleRect(
          ball.x,
          ball.y,
          ball.vx,
          ball.vy,
          { x, y, w: BRICK_W, h: BRICK_H },
          remaining,
        );
        if (t !== null) {
          hit = earlierHit({ t, kind: "brick", priority: 1, index }, hit);
        }
      }
    }

    if (ball.vy > 0) {
      // Work in paddle-relative coordinates so horizontal paddle motion is
      // included in the swept collision test.
      const t = sweptCircleRect(
        ball.x - paddleX,
        ball.y,
        ball.vx - paddleVelocity,
        ball.vy,
        { x: -PADDLE_W / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H },
        remaining,
      );
      if (t !== null) hit = earlierHit({ t, kind: "paddle", priority: 2 }, hit);
    }

    hit = earlierHit(bottomHit(ball, remaining), hit);

    if (!hit) {
      ball.x += ball.vx * remaining;
      ball.y += ball.vy * remaining;
      paddleX = paddleEnd;
      break;
    }

    ball.x += ball.vx * hit.t;
    ball.y += ball.vy * hit.t;
    paddleX += paddleVelocity * hit.t;
    remaining = Math.max(0, remaining - hit.t);

    if (hit.kind === "wall") {
      if (hit.side === "left") {
        ball.x = FIELD.left + BALL_R;
        ball.vx = Math.abs(ball.vx);
      } else if (hit.side === "right") {
        ball.x = FIELD.right - BALL_R;
        ball.vx = -Math.abs(ball.vx);
      } else if (hit.side === "top") {
        ball.y = FIELD.top + BALL_R;
        ball.vy = Math.abs(ball.vy);
      }
      // A wall bounce does not consume the frame's gameplay event. Continue
      // with the reflected velocity and the remaining time.
      continue;
    }

    if (hit.kind === "brick" && hit.index !== undefined) {
      const index = hit.index;
      const row = Math.floor(index / BRICK_COLS);
      const { x, y } = brickRect(row, index % BRICK_COLS);
      bricks = bricks.map((alive, i) => (i === index ? false : alive));
      score += brickPoints(row);
      events.push("brick");
      bounceOffBrick(ball, { x, y, w: BRICK_W, h: BRICK_H });

      // Win only when a brick was just broken and nothing remains — an
      // initially-empty field is not a win (matches real play).
      if (bricks.every((alive) => !alive)) {
        status = "won";
        events.push("win");
      }
      return result();
    }

    if (hit.kind === "paddle") {
      const offset = clamp((ball.x - paddleX) / (PADDLE_W / 2), -1, 1);
      const angle = offset * (Math.PI / 3); // ±60° from vertical
      ball.vx = BALL_SPEED * Math.sin(angle);
      ball.vy = -BALL_SPEED * Math.cos(angle);
      ball.y = PADDLE_Y - BALL_R;
      events.push("paddle");
      // Keep the original wrapper's behaviour: a paddle bounce does not
      // discard the remaining frame trajectory. It cannot hit the paddle again
      // because the ball is now descending away from it.
      continue;
    }

    // Bottom → lose a life. This is deliberately after paddle contact so a
    // moving paddle can save a ball on the same frame.
    lives -= 1;
    if (lives <= 0) {
      status = "over";
      events.push("die");
    } else {
      events.push("life");
      ball.x = paddleX;
      ball.y = PADDLE_Y - 12;
      ball.vx = BALL_SPEED * 0.3;
      ball.vy = -Math.sqrt(BALL_SPEED * BALL_SPEED - ball.vx * ball.vx);
    }
    return result();
  }

  return result();
}
