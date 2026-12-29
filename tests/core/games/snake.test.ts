import { describe, it, expect } from "vitest";
import {
  createSnakeState,
  queueDirection,
  stepSnake,
  spawnFood,
  type SnakeState,
} from "../../../src/core/games/snake";

/** Deterministic rng: cycles through the given values. */
function scripted(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

describe("snake core", () => {
  it("初始状态：3 节蛇身、朝右、有食物、0 分", () => {
    const s = createSnakeState(24, 13, scripted(0));
    expect(s.snake).toHaveLength(3);
    expect(s.dir).toBe("right");
    expect(s.status).toBe("playing");
    expect(s.score).toBe(0);
    expect(s.food).not.toBeNull();
    expect(s.snake[0]).toEqual({ x: 12, y: 6 });
  });

  it("食物不与蛇身重叠且在界内", () => {
    const s = createSnakeState(6, 4, scripted(0.99, 0.5, 0.1));
    expect(s.food).not.toBeNull();
    expect(s.food && s.snake.some((p) => p.x === s.food!.x && p.y === s.food!.y)).toBe(false);
    expect(s.food!.x).toBeGreaterThanOrEqual(0);
    expect(s.food!.x).toBeLessThan(6);
    expect(s.food!.y).toBeGreaterThanOrEqual(0);
    expect(s.food!.y).toBeLessThan(4);
  });

  it("每步前进一格，无事件", () => {
    const s = createSnakeState(24, 13, scripted(0));
    const { state, events } = stepSnake(s);
    expect(events).toEqual([]);
    expect(state.snake[0]).toEqual({ x: 13, y: 6 });
    expect(state.snake).toHaveLength(3); // 不吃则不长
    expect(state.score).toBe(0);
  });

  it("转向入队、下一步生效", () => {
    let s = createSnakeState(24, 13, scripted(0));
    s = queueDirection(s, "up");
    expect(s.queued).toBe("up");
    s = stepSnake(s).state;
    expect(s.dir).toBe("up");
    expect(s.queued).toBeNull();
    expect(s.snake[0]).toEqual({ x: 12, y: 5 });
  });

  it.each([
    ["right", "left"],
    ["left", "right"],
    ["up", "down"],
    ["down", "up"],
  ])("拒绝180° 掉头 (%s → %s)", (current, turn) => {
    // 从初始朝右出发，走合法路径抵达 current 方向
    // （right 无需走；left 需要 right→up→left 两步，一步掉头本身是非法的）
    const pathTo: Record<string, string[]> = {
      right: [],
      left: ["up", "left"],
      up: ["up"],
      down: ["down"],
    };
    let s = createSnakeState(24, 13, scripted(0));
    for (const d of pathTo[current]) {
      s = stepSnake(queueDirection(s, d as never)).state;
    }
    expect(s.dir).toBe(current);
    const turned = queueDirection(s, turn as never);
    expect(turned.queued).toBeNull();
    expect(turned.dir).toBe(current);
  });

  it("同向转向是无操作", () => {
    const s = createSnakeState(24, 13, scripted(0));
    expect(queueDirection(s, "right").queued).toBeNull();
  });

  it("排队的转向会覆盖前一个", () => {
    const s = createSnakeState(24, 13, scripted(0));
    const once = queueDirection(s, "up");
    const twice = queueDirection(once, "down"); // down 相对当前 dir(right) 合法
    expect(twice.queued).toBe("down");
  });

  it("吃食物：+10 分、身体变长、触发 eat、重新生成食物", () => {
    const base = createSnakeState(24, 13, scripted(0));
    // 把食物放到蛇头正前方
    const head = base.snake[0];
    const withFood: SnakeState = { ...base, food: { x: head.x + 1, y: head.y } };
    const { state, events } = stepSnake(withFood);
    expect(events).toEqual(["eat"]);
    expect(state.score).toBe(10);
    expect(state.snake).toHaveLength(4);
    expect(state.food).not.toBeNull();
    expect(state.snake.some((p) => p.x === state.food!.x && p.y === state.food!.y)).toBe(false);
  });

  it("撞墙 → over + die，且后续步进为无操作", () => {
    // scripted(0) → 食物固定在 (0,0)，向右走不会被食物挡住
    let result = stepSnake(createSnakeState(24, 13, scripted(0)));
    for (let i = 0; i < 20 && result.state.status === "playing"; i++) {
      result = stepSnake(result.state);
    }
    expect(result.state.status).toBe("over");
    expect(result.events).toEqual(["die"]);
    const idle = stepSnake(result.state);
    expect(idle.events).toEqual([]);
    expect(idle.state).toBe(result.state);
  });

  it("撞自己 → over + die", () => {
    const base = createSnakeState(24, 13, scripted(0));
    // 环形身体：头向右走一格会进入第四节所在位置
    const s: SnakeState = {
      ...base,
      snake: [
        { x: 5, y: 5 },
        { x: 5, y: 6 },
        { x: 6, y: 6 },
        { x: 6, y: 5 },
        { x: 6, y: 4 },
      ],
      dir: "left",
      queued: null,
      food: { x: 0, y: 0 },
    };
    // dir=left 时可以转向 down：头 (5,5) → (5,6)，该格是身体 → 撞自己
    const down = queueDirection(s, "down");
    expect(down.queued).toBe("down");
    const { state, events } = stepSnake(down);
    expect(state.status).toBe("over");
    expect(events).toEqual(["die"]);
  });

  it("吃到尾巴刚离开的格子不算撞身", () => {
    const base = createSnakeState(24, 13, scripted(0));
    const s: SnakeState = {
      ...base,
      snake: [
        { x: 5, y: 5 },
        { x: 6, y: 5 },
        { x: 7, y: 5 },
      ],
      dir: "left",
      queued: null,
      food: { x: 4, y: 5 },
    };
    // 向左 → (4,5) 是食物；尾巴 (7,5) 本步离开，(4,5) 不与保留身体冲突
    const { state, events } = stepSnake(s);
    expect(events).toEqual(["eat"]);
    expect(state.snake[0]).toEqual({ x: 4, y: 5 });
  });

  it("棋盘填满后食物为 null、状态为 won 并触发 win", () => {
    // 4×1 网格：初始占 3 格，唯一空格是食物
    const s = createSnakeState(4, 1, scripted(0.5));
    expect(s.food).toEqual({ x: 3, y: 0 });
    const { state, events } = stepSnake(s);
    expect(events).toEqual(["eat", "win"]);
    expect(state.snake).toHaveLength(4);
    expect(state.food).toBeNull();
    expect(state.status).toBe("won");

    const idle = stepSnake(state, () => {
      throw new Error("won states must not spawn food");
    });
    expect(idle.state).toBe(state);
    expect(idle.events).toEqual([]);
    expect(queueDirection(state, "down")).toBe(state);
  });

  it("吃食物时使用注入的 rng 生成下一颗食物", () => {
    const s: SnakeState = {
      cols: 3,
      rows: 2,
      snake: [{ x: 0, y: 0 }, { x: 0, y: 1 }],
      dir: "right",
      queued: null,
      food: { x: 1, y: 0 },
      score: 0,
      status: "playing",
    };

    const { state, events } = stepSnake(s, scripted(0.5));

    expect(events).toEqual(["eat"]);
    expect(state.score).toBe(10);
    expect(state.food).toEqual({ x: 1, y: 1 });
    expect(state.status).toBe("playing");
  });

  it("spawnFood 满棋盘返回 null、按 rng 选取空格", () => {
    expect(spawnFood(2, 1, [{ x: 0, y: 0 }, { x: 1, y: 0 }], scripted(0))).toBeNull();
    // 2×2 空网格按 y 序: (0,0),(1,0),(0,1),(1,1) → index floor(0.5*4)=2 → (0,1)
    expect(spawnFood(2, 2, [], scripted(0.5))).toEqual({ x: 0, y: 1 });
  });

  it("over 状态下转向是无操作", () => {
    const s: SnakeState = { ...createSnakeState(24, 13, scripted(0)), status: "over" };
    expect(queueDirection(s, "up")).toBe(s);
  });
});
