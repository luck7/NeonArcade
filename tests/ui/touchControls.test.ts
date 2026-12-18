/**
 * TouchControls multi-touch contract (M5 移动端触控走查):
 * - two pointers can hold two different zones at once (diagonals!)
 * - lifting one pointer must not release the other's action
 * - sliding a held pointer between zones transfers the action
 * - destroy() releases everything and unhooks listeners
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => {
  class Scene {}
  return {
    default: {
      Scene,
      Input: {
        Events: {
          POINTER_DOWN: "pointerdown",
          POINTER_UP: "pointerup",
          POINTER_OUT: "pointerout",
          POINTER_OVER: "pointerover",
        },
      },
      Scenes: { Events: { SHUTDOWN: "shutdown" } },
      Geom: { Circle: class { static Contains() { return false; } } },
    },
  };
});

import type { Action, InputService } from "../../src/services/input";
import { TouchControls } from "../../src/ui/touchControls";

type Handler = (pointer: { id: number; isDown: boolean }) => void;

function makeEmitter() {
  const handlers = new Map<string, Handler[]>();
  return {
    on(event: string, cb: Handler) {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event)!.push(cb);
      return this;
    },
    emit(event: string, pointer: { id: number; isDown: boolean }) {
      for (const cb of handlers.get(event) ?? []) cb(pointer);
      return this;
    },
    handlerCount(event: string) {
      return handlers.get(event)?.length ?? 0;
    },
  };
}

function makeZone() {
  const emitter = makeEmitter();
  const zone = {
    ...emitter,
    setDepth: vi.fn(() => zone),
    setInteractive: vi.fn(() => zone),
    destroy: vi.fn(),
  };
  return zone;
}

type Zone = ReturnType<typeof makeZone>;

function makeScene() {
  const zones: Zone[] = [];
  const inputHandlers: { event: string; cb: Handler; ctx?: unknown }[] = [];
  const eventHandlers: { event: string; cb: () => void; ctx?: unknown }[] = [];
  const scene = {
    add: {
      rectangle: vi.fn(() => {
        const zone = makeZone();
        zones.push(zone);
        return zone;
      }),
      text: vi.fn(() => {
        const label = {
          setOrigin: vi.fn(() => label),
          setDepth: vi.fn(() => label),
          setAlpha: vi.fn(() => label),
          destroy: vi.fn(),
        };
        return label;
      }),
      circle: vi.fn(() => makeZone()),
    },
    input: {
      on: vi.fn((event: string, cb: Handler, ctx?: unknown) => inputHandlers.push({ event, cb, ctx })),
      off: vi.fn(),
    },
    events: {
      once: vi.fn((event: string, cb: () => void, ctx?: unknown) => eventHandlers.push({ event, cb, ctx })),
      off: vi.fn(),
    },
    /** fire the globally registered POINTER_UP handler (per-pointer lift) */
    liftPointer(pointer: { id: number; isDown: boolean }) {
      for (const h of inputHandlers) if (h.event === "pointerup") h.cb.call(h.ctx, pointer);
    },
    zones,
  };
  return scene;
}

function makeInput(): InputService & { setVirtual: ReturnType<typeof vi.fn> } {
  return { setVirtual: vi.fn() } as unknown as InputService & { setVirtual: ReturnType<typeof vi.fn> };
}

/** DPad zones are created in DIRECTIONS order: up, down, left, right. */
function pad(scenes: ReturnType<typeof makeScene>) {
  const [up, down, left, right] = scenes.zones;
  return { up, down, left, right };
}

const p = (id: number, isDown = true) => ({ id, isDown });
const ALL_DIRS: Action[] = ["up", "down", "left", "right"];

describe("TouchControls — multi-touch", () => {
  it("press and release a single zone", () => {
    const scene = makeScene();
    const input = makeInput();
    new TouchControls(scene as never, input, ALL_DIRS);
    const { left } = pad(scene);

    left.emit("pointerdown", p(1));
    expect(input.setVirtual).toHaveBeenCalledWith("left", true);

    scene.liftPointer(p(1));
    expect(input.setVirtual).toHaveBeenLastCalledWith("left", false);
  });

  it("holds two zones with two pointers (diagonal) and lifts independently", () => {
    const scene = makeScene();
    const input = makeInput();
    new TouchControls(scene as never, input, ALL_DIRS);
    const { up, left } = pad(scene);

    left.emit("pointerdown", p(1));
    up.emit("pointerdown", p(2));
    expect(input.setVirtual).toHaveBeenCalledWith("left", true);
    expect(input.setVirtual).toHaveBeenCalledWith("up", true);

    // Lifting the d-pad thumb must NOT release the other direction.
    scene.liftPointer(p(1));
    expect(input.setVirtual).toHaveBeenLastCalledWith("left", false);
    expect(input.setVirtual).not.toHaveBeenCalledWith("up", false);

    scene.liftPointer(p(2));
    expect(input.setVirtual).toHaveBeenLastCalledWith("up", false);
  });

  it("keeps an action held while a second pointer still claims the same zone", () => {
    const scene = makeScene();
    const input = makeInput();
    new TouchControls(scene as never, input, ALL_DIRS);
    const { left } = pad(scene);

    left.emit("pointerdown", p(1));
    left.emit("pointerdown", p(2));
    scene.liftPointer(p(1));
    expect(input.setVirtual).not.toHaveBeenCalledWith("left", false);
    scene.liftPointer(p(2));
    expect(input.setVirtual).toHaveBeenLastCalledWith("left", false);
  });

  it("releases when the pointer slides out of the zone", () => {
    const scene = makeScene();
    const input = makeInput();
    new TouchControls(scene as never, input, ALL_DIRS);
    const { left } = pad(scene);

    left.emit("pointerdown", p(1));
    left.emit("pointerout", p(1));
    expect(input.setVirtual).toHaveBeenLastCalledWith("left", false);
  });

  it("presses a zone when a held pointer slides into it (direction change)", () => {
    const scene = makeScene();
    const input = makeInput();
    new TouchControls(scene as never, input, ALL_DIRS);
    const { up, left } = pad(scene);

    left.emit("pointerdown", p(1));
    // Drag from left to up: out of left (transient release), over up while
    // still down (press) — net effect: direction transferred, pointer never lifted.
    left.emit("pointerout", p(1));
    up.emit("pointerover", p(1));
    expect(input.setVirtual).toHaveBeenNthCalledWith(1, "left", true);
    expect(input.setVirtual).toHaveBeenNthCalledWith(2, "left", false);
    expect(input.setVirtual).toHaveBeenLastCalledWith("up", true);
  });

  it("ignores pointerover when the pointer is not down", () => {
    const scene = makeScene();
    const input = makeInput();
    new TouchControls(scene as never, input, ALL_DIRS);
    const { up } = pad(scene);

    up.emit("pointerover", p(1, false));
    expect(input.setVirtual).not.toHaveBeenCalled();
  });

  it("destroy releases held actions, unhooks listeners and destroys zones", () => {
    const scene = makeScene();
    const input = makeInput();
    const controls = new TouchControls(scene as never, input, ALL_DIRS);
    const { left } = pad(scene);

    left.emit("pointerdown", p(1));
    controls.destroy();

    expect(input.setVirtual).toHaveBeenLastCalledWith("left", false);
    expect(scene.input.off).toHaveBeenCalledWith("pointerup", expect.any(Function), expect.any(Object));
    expect(scene.events.off).toHaveBeenCalledWith("shutdown", expect.any(Function), expect.any(Object));
    for (const zone of scene.zones) expect(zone.destroy).toHaveBeenCalledTimes(1);

    // Double-destroy is a no-op.
    controls.destroy();
    expect(left.destroy).toHaveBeenCalledTimes(1);
  });
});
