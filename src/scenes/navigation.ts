import type Phaser from "phaser";
import { queueSceneTransition } from "./lifecycle";

/**
 * Navigate from a Phaser scene to a DOM hash route.
 *
 * Assigning the same `location.hash` does not emit `hashchange`. Dispatch the
 * event explicitly in that case so the web shell can reconcile its DOM and
 * Phaser scene instead of leaving the old scene on screen.
 */
export function navigateFromScene(
  scene: Phaser.Scene,
  path: string,
  fallbackSceneKey: string,
): void {
  const inDomApp =
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    document.getElementById("app");

  if (!inDomApp) {
    queueSceneTransition(scene, fallbackSceneKey);
    return;
  }

  const hash = path.startsWith("#") ? path : `#${path}`;
  if (window.location.hash === hash) {
    // Let the current Phaser input/scene callback finish before render()
    // destroys and replaces its game instance.
    window.setTimeout(() => {
      if (window.location.hash === hash) {
        window.dispatchEvent(new Event("hashchange"));
      }
    }, 0);
  } else {
    window.location.hash = hash;
  }
}

/** Return to the arcade lobby without relying on a same-hash event. */
export function returnToArcadeMenu(scene: Phaser.Scene): void {
  navigateFromScene(scene, "/menu", "Menu");
}
