import {
  clearGlobalVirtualInput,
  setGlobalVirtualAction,
} from "../services/input";

export type VirtualAction = "up" | "down" | "left" | "right" | "confirm";

function dispatchKey(code: string, key: string, type: "keydown" | "keyup"): void {
  window.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true }));
}

function setVirtualAction(action: VirtualAction, pressed: boolean): void {
  // Keep the global state used by InputService and preserve the existing
  // synthetic-key fallback for browsers with different focus behavior.
  setGlobalVirtualAction(action, pressed);
  const type = pressed ? "keydown" : "keyup";
  switch (action) {
    case "up": dispatchKey("ArrowUp", "ArrowUp", type); break;
    case "down": dispatchKey("ArrowDown", "ArrowDown", type); break;
    case "left": dispatchKey("ArrowLeft", "ArrowLeft", type); break;
    case "right": dispatchKey("ArrowRight", "ArrowRight", type); break;
    case "confirm": dispatchKey("Enter", "Enter", type); break;
  }
}

function capture(element: HTMLElement, pointerId: number): void {
  try {
    element.setPointerCapture?.(pointerId);
  } catch {
    // Synthetic events and older browsers may not have an active pointer to
    // capture. The pointer ID tracking below still provides the safety net.
  }
}

function releaseCapture(element: HTMLElement, pointerId: number): void {
  try {
    if (element.hasPointerCapture?.(pointerId)) element.releasePointerCapture(pointerId);
  } catch {
    // Capture may already have been released by pointerup/lostpointercapture.
  }
}

/**
 * Bind the DOM virtual controls for one rendered play view.
 *
 * The returned cleanup aborts every listener (including window.blur), releases
 * all held actions, and resets the visual state. Joystick and action pointers
 * are tracked independently; in particular, releasing one action pointer does
 * not release another pointer still holding confirm.
 */
export function wireVirtualControls(
  joystick: HTMLElement,
  stick: HTMLElement,
  actionBtn: HTMLButtonElement,
): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const activeDirs = new Set<VirtualAction>();
  const actionPointers = new Set<number>();
  let joystickPointer: number | null = null;
  let cleanedUp = false;

  const applyDirs = (next: Set<VirtualAction>): void => {
    (["up", "down", "left", "right"] as VirtualAction[]).forEach((dir) => {
      const was = activeDirs.has(dir);
      const now = next.has(dir);
      if (was !== now) setVirtualAction(dir, now);
    });
    activeDirs.clear();
    next.forEach((dir) => activeDirs.add(dir));
  };

  const resetStick = (): void => {
    joystickPointer = null;
    stick.style.transform = "translate(0px, 0px)";
    applyDirs(new Set());
  };

  const updateFromPointer = (clientX: number, clientY: number): void => {
    const rect = joystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const max = rect.width * 0.28;
    const dist = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(dist, max);
    const nx = (dx / dist) * clamped;
    const ny = (dy / dist) * clamped;
    stick.style.transform = `translate(${nx}px, ${ny}px)`;

    const threshold = max * 0.35;
    const next = new Set<VirtualAction>();
    if (nx < -threshold) next.add("left");
    if (nx > threshold) next.add("right");
    if (ny < -threshold) next.add("up");
    if (ny > threshold) next.add("down");
    applyDirs(next);
  };

  const endJoystick = (event: PointerEvent): void => {
    if (joystickPointer !== event.pointerId) return;
    releaseCapture(joystick, event.pointerId);
    resetStick();
  };

  joystick.addEventListener("pointerdown", (event) => {
    if (joystickPointer !== null) return;
    event.preventDefault();
    joystickPointer = event.pointerId;
    capture(joystick, event.pointerId);
    updateFromPointer(event.clientX, event.clientY);
  }, { signal });
  joystick.addEventListener("pointermove", (event) => {
    if (joystickPointer !== event.pointerId) return;
    event.preventDefault();
    updateFromPointer(event.clientX, event.clientY);
  }, { signal });
  joystick.addEventListener("pointerup", endJoystick, { signal });
  joystick.addEventListener("pointercancel", endJoystick, { signal });
  joystick.addEventListener("lostpointercapture", endJoystick, { signal });

  const releaseAction = (event: PointerEvent): void => {
    if (!actionPointers.delete(event.pointerId)) return;
    event.preventDefault();
    releaseCapture(actionBtn, event.pointerId);
    if (actionPointers.size === 0) {
      actionBtn.classList.remove("pressed");
      setVirtualAction("confirm", false);
    }
  };

  actionBtn.addEventListener("pointerdown", (event) => {
    if (actionPointers.has(event.pointerId)) return;
    event.preventDefault();
    const firstPointer = actionPointers.size === 0;
    actionPointers.add(event.pointerId);
    capture(actionBtn, event.pointerId);
    actionBtn.classList.add("pressed");
    if (firstPointer) setVirtualAction("confirm", true);
  }, { signal });
  actionBtn.addEventListener("pointerup", releaseAction, { signal });
  actionBtn.addEventListener("pointercancel", releaseAction, { signal });
  actionBtn.addEventListener("lostpointercapture", releaseAction, { signal });

  const resetAll = (): void => {
    if (joystickPointer !== null) releaseCapture(joystick, joystickPointer);
    resetStick();
    for (const pointerId of [...actionPointers]) releaseCapture(actionBtn, pointerId);
    actionPointers.clear();
    actionBtn.classList.remove("pressed");
    setVirtualAction("confirm", false);
    clearGlobalVirtualInput();
  };

  // Safety net for focus loss. It is removed by cleanup with the other listeners.
  window.addEventListener("blur", resetAll, { passive: true, signal });

  return () => {
    if (cleanedUp) return;
    cleanedUp = true;
    controller.abort();
    resetAll();
  };
}
