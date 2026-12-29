import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => {
  class Scene {}
  return {
    default: {
      Scene,
      Input: {
        Keyboard: {
          KeyCodes: { UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39, W: 87, A: 65, S: 83, D: 68, SPACE: 32, ENTER: 13, ESC: 27 },
        },
        Events: { POINTER_DOWN: "pointerdown", POINTER_UP: "pointerup" },
      },
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Circle: class { static Contains() { return false; } } },
      GameObjects: {},
    },
  };
});

vi.mock("../../src/services/audio", () => ({ playSfx: vi.fn() }));
vi.mock("../../src/scenes/finishGame", () => ({ finishGame: vi.fn() }));
vi.mock("../../src/ui/fx", () => ({ scorePopup: vi.fn(), shake: vi.fn() }));

import { SnakeScene } from "../../src/games/snake/SnakeScene";
import { playSfx } from "../../src/services/audio";
import type { SnakeState } from "../../src/core/games/snake";

const applyStep = (SnakeScene.prototype as unknown as {
  applyStep: (this: unknown) => void;
}).applyStep;

function makeContext(state: SnakeState, rng: () => number = () => 0) {
  const delayedCall = vi.fn();
  const syncVisuals = vi.fn();
  const finish = vi.fn();
  const ctx = {
    state,
    rng,
    time: { delayedCall },
    syncVisuals,
    finish,
  };
  return { ctx, delayedCall, syncVisuals, finish };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("SnakeScene win and RNG handling", () => {
  it("forwards the injected rng when eating food", () => {
    const rng = vi.fn(() => 0.5);
    const state: SnakeState = {
      cols: 3,
      rows: 2,
      snake: [{ x: 0, y: 0 }, { x: 0, y: 1 }],
      dir: "right",
      queued: null,
      food: { x: 1, y: 0 },
      score: 0,
      status: "playing",
    };
    const { ctx, syncVisuals } = makeContext(state, rng);

    applyStep.call(ctx);

    expect(rng).toHaveBeenCalledOnce();
    expect(ctx.state.food).toEqual({ x: 1, y: 1 });
    expect(syncVisuals).toHaveBeenCalledOnce();
  });

  it("plays win audio, syncs the final board, and settles after a delay", () => {
    const state: SnakeState = {
      cols: 4,
      rows: 1,
      snake: [{ x: 2, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }],
      dir: "right",
      queued: null,
      food: { x: 3, y: 0 },
      score: 30,
      status: "playing",
    };
    const { ctx, delayedCall, syncVisuals, finish } = makeContext(state);

    applyStep.call(ctx);

    expect(ctx.state.status).toBe("won");
    expect(ctx.state.food).toBeNull();
    expect(playSfx).toHaveBeenCalledWith(ctx, "win");
    expect(syncVisuals).toHaveBeenCalledOnce();
    expect(delayedCall).toHaveBeenCalledWith(700, expect.any(Function));
    expect(finish).not.toHaveBeenCalled();

    const settle = delayedCall.mock.calls[0][1] as () => void;
    settle();
    expect(finish).toHaveBeenCalledOnce();
  });
});
