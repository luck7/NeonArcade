/**
 * Regression test for the DodgeScene freeze: syncStars() created star
 * rectangles in a while-loop but never pushed them into `starRects`, so the
 * loop never terminated — the first star spawn (0.3–0.9s into a run) froze
 * the main thread and exhausted memory (「进入游戏后卡死」).
 *
 * Phaser itself is mocked; the scene's prototype method is exercised with a
 * hand-built `this`, which is enough to cover the pool-sync contract.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => {
  class Scene {}
  return {
    default: {
      Scene,
      Input: {
        Keyboard: {
          KeyCodes: { UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39, W: 87, A: 65, S: 83, D: 68, SPACE: 32, ENTER: 13, ESC: 27 },
        },
        Events: { POINTER_UP: "pointerup", POINTER_DOWN: "pointerdown" },
      },
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Circle: class { static Contains() { return false; } } },
      GameObjects: {},
    },
  };
});

import { DodgeScene } from "../../src/games/dodge/DodgeScene";

interface FakeRect {
  setPosition: ReturnType<typeof vi.fn>;
  setDepth: ReturnType<typeof vi.fn>;
  setAngle: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
}

function makeRect(): FakeRect {
  const rect = {
    setPosition: vi.fn(() => rect),
    setDepth: vi.fn(() => rect),
    setAngle: vi.fn(() => rect),
    destroy: vi.fn(),
  };
  return rect;
}

function makeStar(x: number, y: number) {
  return { x, y, w: 6, h: 6 };
}

/** Minimal stand-in for the scene instance used by syncStars. */
function makeCtx(stars: ReturnType<typeof makeStar>[]) {
  const created: FakeRect[] = [];
  const starRects: FakeRect[] = [];
  const tweensAdded: unknown[] = [];
  const ctx = {
    state: { stars },
    starRects,
    add: {
      rectangle: vi.fn(() => {
        // Runaway guard: the historical bug created rects without bound.
        if (created.length >= 1000) {
          throw new Error(`syncStars runaway: created ${created.length} rects without growing starRects`);
        }
        const rect = makeRect();
        created.push(rect);
        return rect;
      }),
    },
    tweens: {
      add: vi.fn((config: unknown) => {
        tweensAdded.push(config);
      }),
    },
  };
  return { ctx, created, starRects, tweensAdded };
}

const syncStars = (DodgeScene.prototype as unknown as { syncStars: (this: unknown) => void }).syncStars;

describe("DodgeScene.syncStars — first-star freeze regression", () => {
  it("registers exactly one rect per star and terminates", () => {
    const { ctx, created, starRects, tweensAdded } = makeCtx([makeStar(10, 20)]);
    syncStars.call(ctx);

    expect(created).toHaveLength(1);
    expect(starRects).toHaveLength(1);
    expect(tweensAdded).toHaveLength(1);
    // centred on the star: x + w/2, y + h/2
    expect(created[0].setPosition).toHaveBeenCalledWith(13, 23);
  });

  it("grows from empty to three stars", () => {
    const { ctx, created, starRects } = makeCtx([makeStar(0, 0), makeStar(30, 0), makeStar(60, 0)]);
    syncStars.call(ctx);

    expect(created).toHaveLength(3);
    expect(starRects).toHaveLength(3);
    expect(starRects[2].setPosition).toHaveBeenCalledWith(63, 3);
  });

  it("shrinks back when stars are collected, destroying surplus rects", () => {
    const { ctx, created, starRects } = makeCtx([makeStar(0, 0), makeStar(30, 0), makeStar(60, 0)]);
    syncStars.call(ctx);

    // Two of three stars collected → sync must pop+destroy the surplus.
    ctx.state = { stars: [makeStar(0, 0)] };
    syncStars.call(ctx);

    expect(starRects).toHaveLength(1);
    expect(created[1].destroy).toHaveBeenCalled();
    expect(created[2].destroy).toHaveBeenCalled();
    expect(created[0].destroy).not.toHaveBeenCalled();
  });

  it("is a no-op with no stars", () => {
    const { ctx, created, tweensAdded } = makeCtx([]);
    syncStars.call(ctx);

    expect(created).toHaveLength(0);
    expect(tweensAdded).toHaveLength(0);
  });

  it("stays stable across repeated grow/shrink cycles (no leak)", () => {
    const { ctx, created, starRects } = makeCtx([]);
    syncStars.call(ctx);
    for (let i = 0; i < 5; i++) {
      ctx.state = { stars: [makeStar(i, i), makeStar(i + 10, i)] };
      syncStars.call(ctx);
      expect(starRects).toHaveLength(2);
      ctx.state = { stars: [] };
      syncStars.call(ctx);
      expect(starRects).toHaveLength(0);
    }
    // 2 rects per cycle, all destroyed at cycle end → no accumulation.
    expect(created).toHaveLength(10);
    expect(created.every((r) => r.destroy.mock.calls.length > 0)).toBe(true);
  });
});
