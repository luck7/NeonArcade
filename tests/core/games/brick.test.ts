import { describe, it, expect } from "vitest";
import {
  createBrickState,
  updateBrick,
  brickRect,
  brickPoints,
  BRICK_COLS,
  BRICK_ROWS,
  BRICK_W,
  BRICK_H,
  PADDLE_W,
  PADDLE_Y,
  BALL_R,
  BALL_SPEED,
  FIELD,
  type BrickState,
} from "../../../src/core/games/brick";

const dt = 1 / 60;

/** Run n fixed steps with no input. */
function run(state: BrickState, steps: number, input = 0): BrickState {
  let s = state;
  for (let i = 0; i < steps; i++) s = updateBrick(s, input, dt).state;
  return s;
}

describe("brick core", () => {
  it("初始状态：满砖、3 条命、球向上飞", () => {
    const s = createBrickState();
    expect(s.bricks.filter(Boolean)).toHaveLength(BRICK_ROWS * BRICK_COLS);
    expect(s.lives).toBe(3);
    expect(s.status).toBe("playing");
    expect(s.ball.vy).toBeLessThan(0);
    expect(Math.hypot(s.ball.vx, s.ball.vy)).toBeCloseTo(BALL_SPEED, 1);
  });

  it("挡板随输入移动且被钳制在场地内", () => {
    // 球悬在半空慢速上移，避免测试期间丢命干扰断言
    let s: BrickState = {
      ...createBrickState(),
      ball: { x: 160, y: 120, vx: 0, vy: -1 },
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false),
    };
    s = run(s, 60, 1); // 右移 1s → 应顶到右边界
    expect(s.paddleX).toBeCloseTo(FIELD.right - PADDLE_W / 2, 5);
    expect(s.status).toBe("playing");
    s = run(s, 120, -1); // 左移 2s → 顶到左边界
    expect(s.paddleX).toBeCloseTo(FIELD.left + PADDLE_W / 2, 5);
    // 无输入不动
    const before = s.paddleX;
    s = run(s, 30, 0);
    expect(s.paddleX).toBe(before);
  });

  it("左右墙反弹（vx 反向、不出界）", () => {
    const base = createBrickState();
    const s: BrickState = {
      ...base,
      ball: { x: FIELD.left + 1, y: 120, vx: -50, vy: -50 },
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false), // 清空砖避免干扰
    };
    const { state } = updateBrick(s, 0, dt);
    expect(state.ball.vx).toBeGreaterThan(0);
    expect(state.ball.x).toBeGreaterThanOrEqual(FIELD.left + BALL_R - 1e-9);
  });

  it("右墙反弹（vx 变为向左、不出界）", () => {
    const base = createBrickState();
    const s: BrickState = {
      ...base,
      ball: { x: FIELD.right - 1, y: 120, vx: 50, vy: -50 },
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false),
    };
    const { state } = updateBrick(s, 0, dt);
    expect(state.ball.vx).toBeLessThan(0);
    expect(state.ball.x).toBeLessThanOrEqual(FIELD.right - BALL_R + 1e-9);
  });

  it("从侧面击中砖块 → 横向反弹（overlapX 分支）", () => {
    const base = createBrickState();
    const { x, y } = brickRect(0, 0);
    const s: BrickState = {
      ...base,
      // 球贴着砖块左缘、垂直居中，向右运动 → x 轴穿透更小
      ball: { x: x - 1, y: y + BRICK_H / 2, vx: 60, vy: 0 },
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(true),
    };
    const { state, events } = updateBrick(s, 0, dt);
    expect(events).toContain("brick");
    expect(state.bricks[0]).toBe(false);
    expect(state.ball.vx).toBeLessThan(0); // 向右来 → 向左弹
  });

  it("顶墙反弹（vy 变为向下）", () => {
    const base = createBrickState();
    const s: BrickState = {
      ...base,
      ball: { x: 160, y: FIELD.top + 1, vx: 0, vy: -80 },
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false),
    };
    const { state } = updateBrick(s, 0, dt);
    expect(state.ball.vy).toBeGreaterThan(0);
  });

  it("挡板中路反弹 → 球垂直向上", () => {
    const base = createBrickState();
    const s: BrickState = {
      ...base,
      paddleX: 160,
      ball: { x: 160, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: BALL_SPEED },
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false),
    };
    const { state, events } = updateBrick(s, 0, dt);
    expect(events).toContain("paddle");
    expect(state.ball.vy).toBeLessThan(0);
    expect(Math.abs(state.ball.vx)).toBeLessThan(1e-9);
  });

  it("挡板边缘反弹 → 球获得横向速度", () => {
    const base = createBrickState();
    const s: BrickState = {
      ...base,
      paddleX: 160,
      ball: { x: 160 + PADDLE_W / 2 - 1, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: BALL_SPEED },
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false),
    };
    const { state, events } = updateBrick(s, 0, dt);
    expect(events).toContain("paddle");
    expect(state.ball.vx).toBeGreaterThan(0); // 打到右侧边缘 → 向右弹
  });

  it("击碎砖块：消失、得分、触发事件、球反弹", () => {
    const base = createBrickState();
    const { x, y } = brickRect(0, 0);
    const s: BrickState = {
      ...base,
      ball: { x: x + BRICK_W / 2, y: y + BRICK_H / 2, vx: 0, vy: -60 },
    };
    const { state, events } = updateBrick(s, 0, dt);
    expect(events).toContain("brick");
    expect(state.bricks[0]).toBe(false);
    expect(state.score).toBe(brickPoints(0));
    expect(state.ball.vy).toBeGreaterThan(0); // 从上方击中 → 向下弹
  });

  it("50 ms 高速球不会穿透砖块，且相邻砖只结算一次", () => {
    const base = createBrickState();
    const first = brickRect(1, 2);
    const bricks = new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false);
    bricks[1 * BRICK_COLS + 2] = true;
    bricks[1 * BRICK_COLS + 3] = true;
    const s: BrickState = {
      ...base,
      bricks,
      ball: { x: first.x - 20, y: first.y + BRICK_H / 2, vx: 3000, vy: 0 },
    };

    const { state, events } = updateBrick(s, 0, 0.05);

    expect(events).toEqual(["brick"]);
    expect(state.bricks[1 * BRICK_COLS + 2]).toBe(false);
    expect(state.bricks[1 * BRICK_COLS + 3]).toBe(true);
    expect(state.score).toBe(brickPoints(1));
    expect(state.status).toBe("playing");
    expect(state.ball.vx).toBeLessThan(0);
  });

  it("高速斜向轨迹会命中砖块角落", () => {
    const base = createBrickState();
    const target = brickRect(2, 4);
    const bricks = new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false);
    bricks[2 * BRICK_COLS + 4] = true;
    bricks[7] = true;
    const s: BrickState = {
      ...base,
      bricks,
      ball: { x: target.x - 20, y: target.y - 20, vx: 3000, vy: 3000 },
    };

    const { state, events } = updateBrick(s, 0, 0.05);

    expect(events).toContain("brick");
    expect(state.bricks[2 * BRICK_COLS + 4]).toBe(false);
    expect(state.score).toBe(brickPoints(2));
    expect(state.status).toBe("playing");
  });

  it("移动挡板在 50 ms 内救回高速下落球", () => {
    const s: BrickState = {
      ...createBrickState(),
      paddleX: 190,
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false),
      ball: { x: 160, y: PADDLE_Y - 20, vx: 0, vy: 800 },
    };

    const { state, events } = updateBrick(s, -1, 0.05);

    expect(events).toContain("paddle");
    expect(state.lives).toBe(3);
    expect(state.ball.vy).toBeLessThan(0);
  });

  it("挡板角落接触不因终点越过底界而丢命", () => {
    const s: BrickState = {
      ...createBrickState(),
      paddleX: 160,
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false),
      ball: { x: 160 + PADDLE_W / 2 + 2, y: PADDLE_Y - 2, vx: 0, vy: 500 },
    };

    const { state, events } = updateBrick(s, 0, 0.05);

    expect(events).toContain("paddle");
    expect(state.lives).toBe(3);
    expect(state.ball.vx).toBeGreaterThan(0);
  });

  it("50 ms 超高速下落不会跳过挡板", () => {
    const s: BrickState = {
      ...createBrickState(),
      paddleX: 160,
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false),
      ball: { x: 160, y: 100, vx: 0, vy: 3000 },
    };

    const { state, events } = updateBrick(s, 0, 0.05);

    expect(events).toContain("paddle");
    expect(state.lives).toBe(3);
    expect(state.ball.vy).toBeLessThan(0);
  });

  it("得分规则：越靠上的砖越值钱", () => {
    expect(brickPoints(0)).toBeGreaterThan(brickPoints(BRICK_ROWS - 1));
    expect(brickPoints(0)).toBe(20);
    expect(brickPoints(BRICK_ROWS - 1)).toBe(5);
  });

  it("丢命：掉底 → lives-1 + life 事件 + 球重置到挡板上方", () => {
    const base = createBrickState();
    const s: BrickState = {
      ...base,
      paddleX: 100,
      ball: { x: 40, y: FIELD.bottom + 10, vx: 0, vy: 100 },
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false),
    };
    const { state, events } = updateBrick(s, 0, dt);
    expect(events).toContain("life");
    expect(state.lives).toBe(2);
    expect(state.status).toBe("playing");
    expect(state.ball.x).toBe(100);
    expect(state.ball.vy).toBeLessThan(0);
  });

  it("最后一条命 → over + die，之后更新为无操作", () => {
    const base = createBrickState();
    const s: BrickState = {
      ...base,
      lives: 1,
      ball: { x: 40, y: FIELD.bottom + 10, vx: 0, vy: 100 },
      bricks: new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false),
    };
    const { state, events } = updateBrick(s, 0, dt);
    expect(events).toContain("die");
    expect(state.status).toBe("over");
    expect(state.lives).toBe(0);
    const idle = updateBrick(state, 1, dt);
    expect(idle.state).toBe(state);
    expect(idle.events).toEqual([]);
  });

  it("清空全部砖 → won + win 事件", () => {
    const base = createBrickState();
    const { x, y } = brickRect(BRICK_ROWS - 1, BRICK_COLS - 1);
    const bricks = new Array<boolean>(BRICK_ROWS * BRICK_COLS).fill(false);
    bricks[bricks.length - 1] = true; // 只剩最后一块
    const s: BrickState = {
      ...base,
      bricks,
      ball: { x: x + BRICK_W / 2, y: y + BRICK_H / 2, vx: 0, vy: -60 },
    };
    const { state, events } = updateBrick(s, 0, dt);
    expect(events).toContain("win");
    expect(state.status).toBe("won");
    const idle = updateBrick(state, 0, dt);
    expect(idle.state).toBe(state);
  });

  it("dt<=0 或非 playing 状态直接返回原状态", () => {
    const s = createBrickState();
    expect(updateBrick(s, 0, 0).state).toBe(s);
    expect(updateBrick(s, 0, Number.POSITIVE_INFINITY).state).toBe(s);
    expect(updateBrick(s, 0, Number.NaN).state).toBe(s);
    const over: BrickState = { ...s, status: "over" };
    expect(updateBrick(over, 0, dt).state).toBe(over);
    const won: BrickState = { ...s, status: "won" };
    expect(updateBrick(won, 0, dt).state).toBe(won);
  });

  it("砖块索引与坐标布局正确", () => {
    expect(brickRect(0, 0)).toEqual({ x: 16, y: 34 });
    expect(brickRect(1, 2).x).toBe(16 + 2 * (BRICK_W + 2));
    expect(brickRect(1, 2).y).toBeGreaterThan(brickRect(0, 0).y);
  });
});
