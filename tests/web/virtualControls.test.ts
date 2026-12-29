// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearGlobalVirtualInput } from "../../src/services/input";
import { wireVirtualControls } from "../../src/web/virtualControls";

function state(): Record<string, boolean> | undefined {
  return (window as Window & { __neonVirtualInput?: Record<string, boolean> }).__neonVirtualInput;
}

function pointer(type: string, pointerId: number, clientX = 50, clientY = 50): PointerEvent {
  const event = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
  Object.assign(event, { pointerId, clientX, clientY });
  return event;
}

describe("DOM virtual controls", () => {
  let joystick: HTMLElement;
  let stick: HTMLElement;
  let action: HTMLButtonElement;
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="virtual-joystick"><div id="joystick-stick"></div></div>
      <button id="virtual-action-btn" type="button">A</button>`;
    joystick = document.getElementById("virtual-joystick")!;
    stick = document.getElementById("joystick-stick")!;
    action = document.getElementById("virtual-action-btn") as HTMLButtonElement;
    joystick.getBoundingClientRect = () => ({
      left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0,
      toJSON: () => ({}),
    });
    clearGlobalVirtualInput();
  });

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    clearGlobalVirtualInput();
    document.body.innerHTML = "";
  });

  it("keeps confirm held until the last action pointer lifts", () => {
    cleanup = wireVirtualControls(joystick, stick, action);
    action.dispatchEvent(pointer("pointerdown", 1));
    action.dispatchEvent(pointer("pointerdown", 2));
    expect(state()?.confirm).toBe(true);

    action.dispatchEvent(pointer("pointerup", 1));
    expect(state()?.confirm).toBe(true);
    expect(action.classList.contains("pressed")).toBe(true);

    action.dispatchEvent(pointer("pointerup", 2));
    expect(state()?.confirm).toBe(false);
    expect(action.classList.contains("pressed")).toBe(false);
  });

  it("ignores a second joystick pointer and releases only its owner", () => {
    cleanup = wireVirtualControls(joystick, stick, action);
    joystick.dispatchEvent(pointer("pointerdown", 1, 90, 50));
    joystick.dispatchEvent(pointer("pointerdown", 2, 10, 50));
    expect(state()?.right).toBe(true);

    joystick.dispatchEvent(pointer("pointerup", 2, 10, 50));
    expect(state()?.right).toBe(true);
    joystick.dispatchEvent(pointer("pointerup", 1, 90, 50));
    expect(state()?.right).toBe(false);
  });

  it("covers all directions, movement and pointer cancellation", () => {
    cleanup = wireVirtualControls(joystick, stick, action);
    const cases = [
      { x: 10, y: 50, direction: "left" },
      { x: 90, y: 50, direction: "right" },
      { x: 50, y: 10, direction: "up" },
      { x: 50, y: 90, direction: "down" },
    ] as const;

    cases.forEach(({ x, y, direction }, index) => {
      const id = index + 1;
      joystick.dispatchEvent(pointer("pointerdown", id, x, y));
      expect(state()?.[direction]).toBe(true);
      joystick.dispatchEvent(pointer("pointermove", id, x, y));
      joystick.dispatchEvent(pointer("pointercancel", id, x, y));
      expect(state()?.[direction]).toBe(false);
    });

    // Center movement exercises the zero-distance fallback and duplicate IDs.
    joystick.dispatchEvent(pointer("pointerdown", 20, 50, 50));
    joystick.dispatchEvent(pointer("pointermove", 20, 50, 50));
    joystick.dispatchEvent(pointer("pointerup", 20, 50, 50));
    action.dispatchEvent(pointer("pointerdown", 30));
    action.dispatchEvent(pointer("pointerdown", 30));
    action.dispatchEvent(pointer("pointerup", 99));
    action.dispatchEvent(pointer("pointerup", 30));
    expect(state()?.confirm).toBe(false);
  });

  it("tolerates pointer capture failures and idempotent cleanup", () => {
    joystick.setPointerCapture = () => {
      throw new Error("not active");
    };
    action.setPointerCapture = () => {
      throw new Error("not active");
    };
    joystick.hasPointerCapture = () => true;
    action.hasPointerCapture = () => true;
    joystick.releasePointerCapture = () => {
      throw new Error("already released");
    };
    action.releasePointerCapture = () => {
      throw new Error("already released");
    };

    const cleanupFn = wireVirtualControls(joystick, stick, action);
    cleanup = cleanupFn;
    joystick.dispatchEvent(pointer("pointerdown", 1, 90, 50));
    action.dispatchEvent(pointer("pointerdown", 2));
    cleanupFn();
    cleanupFn();
    cleanup = undefined;
    expect(state()).toEqual({});
  });

  it("cleanup removes listeners and clears held input", () => {
    cleanup = wireVirtualControls(joystick, stick, action);
    joystick.dispatchEvent(pointer("pointerdown", 1, 90, 50));
    action.dispatchEvent(pointer("pointerdown", 2));
    cleanup();
    cleanup = undefined;

    expect(state()).toEqual({});
    expect(action.classList.contains("pressed")).toBe(false);
    expect(stick.style.transform).toMatch(/^translate\(0px(?:, 0px)?\)$/);
    action.dispatchEvent(pointer("pointerdown", 3));
    expect(state()?.confirm).toBeUndefined();
  });

  it("blur releases stuck input", () => {
    cleanup = wireVirtualControls(joystick, stick, action);
    joystick.dispatchEvent(pointer("pointerdown", 1, 90, 50));
    action.dispatchEvent(pointer("pointerdown", 2));
    window.dispatchEvent(new Event("blur"));
    expect(state()).toEqual({});
    expect(action.classList.contains("pressed")).toBe(false);
  });
});
