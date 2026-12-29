/**
 * Game scene chunking (M5, DESIGN.md §8 分包): every catalogue entry must
 * have a lazy loader, loaders must resolve to real scene classes, and no
 * game may be missing from the first-screen shell.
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
        Events: { POINTER_DOWN: "pointerdown", POINTER_UP: "pointerup", POINTER_OUT: "pointerout", POINTER_OVER: "pointerover" },
      },
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Circle: class { static Contains() { return false; } } },
    },
  };
});

import { GAME_ENTRIES } from "../../src/games/entries";
import { GAME_SCENE_LOADERS, loadGameScenes } from "../../src/games/scenes";

describe("GAME_SCENE_LOADERS", () => {
  it("has exactly one loader per catalogue entry", () => {
    const entryKeys = GAME_ENTRIES.map((e) => e.sceneKey).sort();
    const loaderKeys = Object.keys(GAME_SCENE_LOADERS).sort();
    expect(loaderKeys).toEqual(entryKeys);
    expect(new Set(loaderKeys).size).toBe(loaderKeys.length);
  });

  it("every loader is a function", () => {
    for (const key of Object.keys(GAME_SCENE_LOADERS)) {
      expect(typeof GAME_SCENE_LOADERS[key]).toBe("function");
    }
  });

  it.each(["snake", "brick", "dodge"])("loader %s resolves to a scene class", async (key) => {
    const scene = await GAME_SCENE_LOADERS[key]();
    expect(typeof scene).toBe("function");
    // Scene classes expose Phaser's lifecycle hooks on the prototype.
    const proto = (scene as unknown as { prototype: Record<string, unknown> }).prototype;
    expect(proto).toBeDefined();
  });

  it("system routes do not preload game chunks", async () => {
    const added: string[] = [];
    const game = {
      scene: {
        getScene: () => null,
        add: (key: string) => {
          added.push(key);
          return null;
        },
      },
    } as unknown as Parameters<typeof loadGameScenes>[0];

    await loadGameScenes(game, undefined, false);
    expect(added).toEqual([]);
  });

  it("web play route loads only the requested game chunk", async () => {
    const added: string[] = [];
    const game = {
      scene: {
        getScene: () => null,
        add: (key: string) => {
          added.push(key);
          return null;
        },
      },
    } as unknown as Parameters<typeof loadGameScenes>[0];

    await loadGameScenes(game, "snake", false);
    expect(added).toEqual(["snake"]);
  });

  it("queued scene additions count as loaded instead of failing the required check", async () => {
    const added: string[] = [];
    const game = {
      scene: {
        getScene: () => null,
        add: (key: string) => {
          added.push(key);
          return null;
        },
      },
    } as unknown as Parameters<typeof loadGameScenes>[0];

    await expect(loadGameScenes(game, "snake")).resolves.toBeUndefined();
    expect(added).toContain("snake");
  });
});
