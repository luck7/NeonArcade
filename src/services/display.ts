/**
 * Integer scaling display adapter (DESIGN.md §7 像素渲染).
 * Keeps the canvas backing store at the native base resolution and sizes
 * its CSS box to a uniform scale. Math lives in core/display.ts.
 *
 * Phaser is type-only here so the DOM shell does not pull Phaser into the
 * initial home-page bundle. Event names are Phaser's public Core events.
 */
import type Phaser from "phaser";
import { BASE_WIDTH, BASE_HEIGHT, computeDisplaySize } from "../core/display";

const READY_EVENT = "ready";
const DESTROY_EVENT = "destroy";

/**
 * Apply display scaling now and whenever the viewport or parent changes.
 * Returns an idempotent cleanup function for hosts that destroy games manually.
 */
export function setupIntegerScaling(game: Phaser.Game): () => void {
  let observer: ResizeObserver | null = null;
  let disposed = false;

  const apply = (): void => {
    if (disposed) return;
    const canvas = game.canvas;
    if (!canvas) return;
    const parent = canvas.parentElement;
    const rect = parent?.getBoundingClientRect();
    const vw = rect && rect.width > 0 ? rect.width : window.innerWidth;
    const vh = rect && rect.height > 0 ? rect.height : window.innerHeight;
    const size = computeDisplaySize(vw, vh, BASE_WIDTH, BASE_HEIGHT);
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;
    // The adapter, rather than CSS max-constraints, owns the uniform fit.
    canvas.style.maxWidth = "none";
    canvas.style.maxHeight = "none";
    canvas.dataset.displayScale = String(size.scale);
    canvas.dataset.integerScale = String(size.integer);
  };

  const attachObserver = (): void => {
    if (disposed) return;
    const parent = game.canvas?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return;
    observer?.disconnect();
    observer = new ResizeObserver(apply);
    observer.observe(parent);
  };

  const onReady = (): void => {
    apply();
    attachObserver();
  };

  const cleanup = (): void => {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    observer = null;
    window.removeEventListener("resize", apply);
    game.events.off(READY_EVENT, onReady);
    game.events.off(DESTROY_EVENT, cleanup);
  };

  game.events.once(READY_EVENT, onReady);
  game.events.once(DESTROY_EVENT, cleanup);
  window.addEventListener("resize", apply);

  if (game.canvas) {
    apply();
    attachObserver();
  }

  return cleanup;
}
