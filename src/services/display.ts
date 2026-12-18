/**
 * Integer scaling display adapter (DESIGN.md §7 像素渲染).
 * Keeps the canvas backing store at the native base resolution and sizes
 * its CSS box to an integer multiple — crisp pixels on any viewport.
 * Math lives in core/display.ts (unit-tested); this file only touches the DOM.
 */
import Phaser from "phaser";
import { BASE_WIDTH, BASE_HEIGHT, computeIntegerScale } from "../core/display";

/**
 * Apply integer scaling now and on every window resize.
 * Safe to call once at boot (main.ts).
 */
export function setupIntegerScaling(game: Phaser.Game): void {
  const apply = (): void => {
    const canvas = game.canvas;
    if (!canvas) return;
    const parent = canvas.parentElement;
    const rect = parent?.getBoundingClientRect();
    const vw = rect && rect.width > 0 ? rect.width : window.innerWidth;
    const vh = rect && rect.height > 0 ? rect.height : window.innerHeight;
    const zoom = computeIntegerScale(vw, vh);
    canvas.style.width = `${BASE_WIDTH * zoom}px`;
    canvas.style.height = `${BASE_HEIGHT * zoom}px`;
  };

  if (game.canvas) {
    apply();
  } else {
    game.events.once(Phaser.Core.Events.READY, apply);
  }
  window.addEventListener("resize", apply);

  const attachObserver = () => {
    const p = game.canvas?.parentElement;
    if (p && typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => apply());
      ro.observe(p);
      game.events.once(Phaser.Core.Events.DESTROY, () => {
        ro.disconnect();
        window.removeEventListener("resize", apply);
      });
      return;
    }
    game.events.once(Phaser.Core.Events.DESTROY, () => {
      window.removeEventListener("resize", apply);
    });
  };

  if (game.canvas?.parentElement) {
    attachObserver();
  } else {
    game.events.once(Phaser.Core.Events.READY, attachObserver);
  }
}
