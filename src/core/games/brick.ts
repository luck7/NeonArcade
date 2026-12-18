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

function ballOverlapsRect(ball: Ball, x: number, y: number, w: number, h: number): boolean {
  const cx = clamp(ball.x, x, x + w);
  const cy = clamp(ball.y, y, y + h);
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  return dx * dx + dy * dy <= BALL_R * BALL_R;
}

export interface BrickUpdateResult {
  readonly state: BrickState;
  readonly events: readonly BrickEvent[];
}

/**
 * Advance the simulation by `dt` seconds with paddle input in [-1, 1].
 * Events drive audio/visual feedback in the scene layer.
 */
export function updateBrick(
  state: BrickState,
  input: number,
  dt: number,
): BrickUpdateResult {
  if (state.status !== "playing" || dt <= 0) return { state, events: [] };

  const events: BrickEvent[] = [];
  const move = clamp(Math.round(input), -1, 1);
  const paddleX = clamp(
    state.paddleX + move * PADDLE_SPEED * dt,
    FIELD.left + PADDLE_W / 2,
    FIELD.right - PADDLE_W / 2,
  );

  const ball: Ball = { ...state.ball, x: state.ball.x + state.ball.vx * dt, y: state.ball.y + state.ball.vy * dt };
  let bricks = state.bricks;
  let score = state.score;
  let lives = state.lives;
  let status: BrickState["status"] = "playing";

  // Walls
  if (ball.x - BALL_R < FIELD.left) {
    ball.x = FIELD.left + BALL_R;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x + BALL_R > FIELD.right) {
    ball.x = FIELD.right - BALL_R;
    ball.vx = -Math.abs(ball.vx);
  }
  if (ball.y - BALL_R < FIELD.top) {
    ball.y = FIELD.top + BALL_R;
    ball.vy = Math.abs(ball.vy);
  }

  // Bricks (first hit only per step)
  outer: for (let row = 0; row < BRICK_ROWS; row++) {
    for (let col = 0; col < BRICK_COLS; col++) {
      const index = row * BRICK_COLS + col;
      if (!bricks[index]) continue;
      const { x, y } = brickRect(row, col);
      if (!ballOverlapsRect(ball, x, y, BRICK_W, BRICK_H)) continue;

      bricks = bricks.map((alive, i) => (i === index ? false : alive));
      score += brickPoints(row);
      events.push("brick");

      // Bounce along the axis of least penetration.
      const rectCx = x + BRICK_W / 2;
      const rectCy = y + BRICK_H / 2;
      const overlapX = BALL_R + BRICK_W / 2 - Math.abs(ball.x - rectCx);
      const overlapY = BALL_R + BRICK_H / 2 - Math.abs(ball.y - rectCy);
      if (overlapX < overlapY) {
        ball.vx = ball.vx > 0 ? -Math.abs(ball.vx) : Math.abs(ball.vx);
        ball.x += ball.vx > 0 ? overlapX : -overlapX;
      } else {
        ball.vy = ball.vy > 0 ? -Math.abs(ball.vy) : Math.abs(ball.vy);
        ball.y += ball.vy > 0 ? overlapY : -overlapY;
      }
      break outer;
    }
  }

  // Win only when a brick was just broken and nothing remains — an
  // initially-empty field is not a win (matches real play, keeps tests sane).
  if (events.includes("brick") && bricks.every((alive) => !alive)) {
    status = "won";
    events.push("win");
  }

  // Paddle (only when descending)
  if (
    status === "playing" &&
    ball.vy > 0 &&
    ballOverlapsRect(ball, paddleX - PADDLE_W / 2, PADDLE_Y, PADDLE_W, PADDLE_H)
  ) {
    const offset = clamp((ball.x - paddleX) / (PADDLE_W / 2), -1, 1);
    const angle = offset * (Math.PI / 3); // ±60° from vertical
    ball.vx = BALL_SPEED * Math.sin(angle);
    ball.vy = -BALL_SPEED * Math.cos(angle);
    ball.y = PADDLE_Y - BALL_R;
    events.push("paddle");
  }

  // Bottom → lose a life
  if (status === "playing" && ball.y - BALL_R > FIELD.bottom) {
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
  }

  return {
    state: { ...state, paddleX, ball, bricks, score, lives, status },
    events,
  };
}
