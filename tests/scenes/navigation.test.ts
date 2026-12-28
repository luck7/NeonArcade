import { afterEach, describe, expect, it, vi } from "vitest";
import { navigateFromScene, returnToArcadeMenu } from "../../src/scenes/navigation";

type Scene = Parameters<typeof navigateFromScene>[0];

function fakeScene(): { scene: Scene; start: ReturnType<typeof vi.fn> } {
  const start = vi.fn();
  return {
    scene: { scene: { start } } as unknown as Scene,
    start,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("scene hash navigation", () => {
  it("uses the Phaser scene directly when there is no DOM app", () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);
    const { scene, start } = fakeScene();

    returnToArcadeMenu(scene);

    expect(start).toHaveBeenCalledWith("Menu");
  });

  it("emits hashchange after the current callback when the hash is already current", () => {
    vi.useFakeTimers();
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", {
      location: { hash: "#/leaderboard" },
      dispatchEvent,
      setTimeout: globalThis.setTimeout,
    });
    vi.stubGlobal("document", { getElementById: () => ({}) });
    const { scene, start } = fakeScene();

    navigateFromScene(scene, "/leaderboard", "Leaderboard");

    expect(dispatchEvent).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(dispatchEvent).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
  });

  it("updates the hash when navigating to a different route", () => {
    const windowMock = {
      location: { hash: "#/menu" },
      dispatchEvent: vi.fn(),
      setTimeout: globalThis.setTimeout,
    };
    vi.stubGlobal("window", windowMock);
    vi.stubGlobal("document", { getElementById: () => ({}) });
    const { scene } = fakeScene();

    navigateFromScene(scene, "/settings", "Settings");

    expect(windowMock.location.hash).toBe("#/settings");
    expect(windowMock.dispatchEvent).not.toHaveBeenCalled();
  });

  it("does not emit a stale hashchange after another route wins", () => {
    vi.useFakeTimers();
    const dispatchEvent = vi.fn();
    const windowMock = {
      location: { hash: "#/menu" },
      dispatchEvent,
      setTimeout: globalThis.setTimeout,
    };
    vi.stubGlobal("window", windowMock);
    vi.stubGlobal("document", { getElementById: () => ({}) });
    const { scene } = fakeScene();

    navigateFromScene(scene, "/menu", "Menu");
    windowMock.location.hash = "#/settings";
    vi.runAllTimers();

    expect(dispatchEvent).not.toHaveBeenCalled();
  });
});
