import { describe, it, expect } from "vitest";
import {
  createDodgeState,
  updateDodge,
  obstacleInterval,
  obstacleSpeed,
  starInterval,
  ARENA,
  PLAYER_SIZE,
  PLAYER_SPEED,
  type DodgeState,
} from "../../../src/core/games/dodge";

/** Deterministic rng cycling through values. */
function scripted(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

const NO_INPUT = { x: 0, y: 0 };
const dt = 16; // ms

describe("dodge core", () => {
  it("初始状态：无障碍、计时器已预热、0 分", () => {
    const s = createDodgeState(scripted(0.5));
    expect(s.obstacles).toHaveLength(0);
    expect(s.stars).toHaveLength(0);
    expect(s.score).toBe(0);
    expect(s.elapsed).toBe(0);
    expect(s.status).toBe("playing");
    expect(s.obstacleTimer).toBeGreaterThan(0);
    expect(s.starTimer).toBeGreaterThan(0);
  });

  it("移动并钳制在场地内", () => {
    let s = createDodgeState(scripted(0.5));
    // 向右上移动很久 → 顶到右上角
    for (let i = 0; i < 600 && s.status === "playing"; i++) {
      s = updateDodge(s, { x: 1, y: -1 }, dt, scripted(0.5)).state;
      // 清掉可能生成的障碍避免撞死
      s = { ...s, obstacles: [] };
    }
    const half = PLAYER_SIZE / 2;
    expect(s.playerX).toBeCloseTo(ARENA.right - half, 5);
    expect(s.playerY).toBeCloseTo(ARENA.top + half, 5);

    // 向左下移动很久 → 顶到左下角
    for (let i = 0; i < 600 && s.status === "playing"; i++) {
      s = updateDodge(s, { x: -1, y: 1 }, dt, scripted(0.5)).state;
      s = { ...s, obstacles: [], stars: [] };
    }
    expect(s.playerX).toBeCloseTo(ARENA.left + half, 5);
    expect(s.playerY).toBeCloseTo(ARENA.bottom - half, 5);
  });

  it("移动速度按 PLAYER_SPEED 计算", () => {
    const s = createDodgeState(scripted(0.5));
    const next = updateDodge(s, { x: 1, y: 0 }, 1000, scripted(0.5)).state;
    expect(next.playerX - s.playerX).toBeCloseTo(PLAYER_SPEED, 5);
    expect(next.playerY).toBe(s.playerY);
  });

  it("输入越界被钳制为 -1/0/1", () => {
    const s = createDodgeState(scripted(0.5));
    const next = updateDodge(s, { x: 5, y: -3 }, 16, scripted(0.5)).state;
    expect(next.playerX).toBeGreaterThan(s.playerX);
    // 反复后仍不会超出场地
    expect(next.playerX).toBeLessThanOrEqual(ARENA.right - PLAYER_SIZE / 2);
  });

  it("存活每秒 +1 分", () => {
    let s = createDodgeState(scripted(0.5));
    for (let i = 0; i < 100; i++) {
      // 不断清场保证存活
      s = updateDodge({ ...s, obstacles: [], stars: [] }, NO_INPUT, dt, scripted(0.5)).state;
      s = { ...s, obstacles: [], stars: [] };
    }
    expect(s.elapsed).toBeGreaterThanOrEqual(1000);
    expect(s.score).toBeGreaterThanOrEqual(1);
  });

  it("计时器到期生成障碍与星星（使用注入的 rng）", () => {
    const base = createDodgeState(scripted(0.9));
    const s: DodgeState = { ...base, obstacleTimer: 1, starTimer: 1 };
    const rng = scripted(0.5, 0.25, 0.75, 0.1, 0.9, 0.3);
    const { state } = updateDodge(s, NO_INPUT, dt, rng);
    expect(state.obstacles).toHaveLength(1);
    expect(state.stars).toHaveLength(1);
    expect(state.obstacleTimer).toBeGreaterThan(1);
    expect(state.starTimer).toBeGreaterThan(1);
    // 障碍从顶部上方生成
    expect(state.obstacles[0].y).toBeLessThan(ARENA.top);
    // x 在场地内
    const o = state.obstacles[0];
    expect(o.x).toBeGreaterThanOrEqual(ARENA.left);
    expect(o.x + o.w).toBeLessThanOrEqual(ARENA.right + 1e-9);
  });

  it("障碍落到场地外被移除", () => {
    const base = createDodgeState(scripted(0.5));
    const s: DodgeState = {
      ...base,
      obstacles: [{ x: 50, y: ARENA.bottom + 20, w: 10, h: 10, vy: 50 }],
      obstacleTimer: 99999,
      starTimer: 99999,
    };
    const { state } = updateDodge(s, NO_INPUT, dt, scripted(0.5));
    expect(state.obstacles).toHaveLength(0);
  });

  it("吃到星星：+10 分、star 事件、星星移除", () => {
    const base = createDodgeState(scripted(0.5));
    const s: DodgeState = {
      ...base,
      stars: [{ x: base.playerX - 3, y: base.playerY - 3, w: 6, h: 6, vy: 0 }],
      obstacleTimer: 99999,
      starTimer: 99999,
    };
    const { state, events } = updateDodge(s, NO_INPUT, dt, scripted(0.5));
    expect(events).toContain("star");
    expect(state.score).toBe(base.score + 10);
    expect(state.stars).toHaveLength(0);
  });

  it("撞到障碍：over + crash，之后更新为无操作", () => {
    const base = createDodgeState(scripted(0.5));
    const s: DodgeState = {
      ...base,
      obstacles: [{ x: base.playerX - 5, y: base.playerY - 5, w: 10, h: 10, vy: 0 }],
      obstacleTimer: 99999,
      starTimer: 99999,
    };
    const { state, events } = updateDodge(s, NO_INPUT, dt, scripted(0.5));
    expect(events).toContain("crash");
    expect(state.status).toBe("over");
    const idle = updateDodge(state, { x: 1, y: 1 }, dt, scripted(0.5));
    expect(idle.state).toBe(state);
    expect(idle.events).toEqual([]);
  });

  it("dt<=0 直接返回原状态", () => {
    const s = createDodgeState(scripted(0.5));
    expect(updateDodge(s, NO_INPUT, 0).state).toBe(s);
  });

  it("难度随时间递增且有下限/上限", () => {
    expect(obstacleInterval(0)).toBe(900);
    expect(obstacleInterval(100_000)).toBe(350); // 下限
    expect(obstacleInterval(100_000)).toBeLessThan(obstacleInterval(0));

    expect(starInterval(0)).toBe(1600);
    expect(starInterval(100_000)).toBe(900); // 下限

    const speed0 = obstacleSpeed(0, () => 0);
    const speedLate = obstacleSpeed(100_000, () => 0);
    expect(speedLate).toBeGreaterThan(speed0);
    expect(obstacleSpeed(1_000_000, () => 0)).toBeCloseTo(45 + 70, 5); // 增幅封顶
    expect(obstacleSpeed(0, () => 1)).toBeCloseTo(speed0 + 25, 5); // rng 部分
  });
});
