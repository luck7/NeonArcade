import { afterEach, describe, expect, it, vi } from "vitest";
import type Phaser from "phaser";
import { queueSceneTransition, SCENE_TRANSITION_EVENT } from "../../src/scenes/lifecycle";

interface FakeScene {
  scene: {
    key: string;
    stop: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
  };
  sys: {
    game: unknown;
    getStatus: () => number;
  };
}

function makeGame(statuses: Record<string, number>) {
  const operations: string[] = [];
  const scenes: FakeScene[] = [];
  const game = {
    scene: {
      scenes,
      getScene: (key: string) => scenes.find((scene) => scene.scene.key === key) ?? null,
    },
  };

  for (const [key, status] of Object.entries(statuses)) {
    const scene: FakeScene = {
      scene: {
        key,
        stop: vi.fn(() => {
          operations.push(`stop:${key}`);
        }),
        start: vi.fn((target: string) => {
          // ScenePlugin.start queues a stop for its own key before starting the
          // requested key; mirror that ordering in this small test double.
          operations.push(`stop:${key}`, `start:${target}`);
        }),
      },
      sys: { game, getStatus: () => status },
    };
    scenes.push(scene);
  }

  return {
    game: game as unknown as Phaser.Game,
    scenes,
    operations,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("queueSceneTransition", () => {
  it("stops started scenes but leaves dormant scenes alone, then starts the target last", () => {
    const { game, scenes, operations } = makeGame({
      Menu: 0, // PENDING: never created
      GameOver: 5, // RUNNING
      __web_boot__: 2, // START: queued lifecycle must include it
      snake: 8, // SHUTDOWN target is restarted
      brick: 6, // PAUSED
    });
    const data = { score: 42 };

    expect(queueSceneTransition(game, "snake", data)).toBe(true);

    expect(operations).toEqual([
      "stop:GameOver",
      "stop:__web_boot__",
      "stop:brick",
      "stop:snake",
      "start:snake",
    ]);
    expect(scenes.find((scene) => scene.scene.key === "Menu")?.scene.stop).not.toHaveBeenCalled();
    expect(scenes.find((scene) => scene.scene.key === "snake")?.scene.start).toHaveBeenCalledWith(
      "snake",
      data,
    );
  });

  it("accepts a scene as the source for Game Over replay", () => {
    const { scenes, operations } = makeGame({ GameOver: 5, snake: 5, Menu: 0 });
    const source = scenes.find((scene) => scene.scene.key === "GameOver") as unknown as Phaser.Scene;

    expect(queueSceneTransition(source, "snake")).toBe(true);
    expect(operations).toEqual(["stop:GameOver", "stop:snake", "start:snake"]);
  });

  it("announces a queued transition to the DOM shell", () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", { dispatchEvent });
    vi.stubGlobal("document", { getElementById: () => ({}) });
    const { game } = makeGame({ snake: 8 });

    expect(queueSceneTransition(game, "snake")).toBe(true);

    expect(dispatchEvent).toHaveBeenCalledOnce();
    const event = dispatchEvent.mock.calls[0][0] as CustomEvent<{
      game: Phaser.Game;
      sceneKey: string;
    }>;
    expect(event.type).toBe(SCENE_TRANSITION_EVENT);
    expect(event.detail).toEqual({ game, sceneKey: "snake" });
  });

  it("retains the scene plugin fallback when the target is not registered", () => {
    const { game } = makeGame({ Menu: 0 });
    const start = vi.fn();
    const source = {
      sys: { game },
      scene: { start },
    } as unknown as Phaser.Scene;
    const data = { score: 7 };

    expect(queueSceneTransition(source, "snake", data)).toBe(false);
    expect(start).toHaveBeenCalledWith("snake", data);
  });
});
