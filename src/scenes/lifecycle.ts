import type Phaser from "phaser";

export const SCENE_TRANSITION_EVENT = "neonarcade:scene-transition";

// Phaser's public scene status values are ordered: PENDING=0, INIT=1,
// START=2, LOADING=3, CREATING=4, RUNNING=5, PAUSED=6, SLEEPING=7,
// SHUTDOWN=8, DESTROYED=9. In particular, isActive() only means RUNNING;
// starting scenes and paused/sleeping scenes still need to be stopped.
const PENDING = 0;
const SHUTDOWN = 8;

function hasLifecycle(scene: Phaser.Scene): boolean {
  if (!scene.sys) return true;
  const status = scene.sys.getStatus?.();
  if (typeof status === "number") return status > PENDING && status < SHUTDOWN;
  // Lightweight test doubles and older Phaser-compatible hosts may not expose
  // getStatus(); retain the public active/paused/sleeping signals as a fallback.
  return Boolean(
    scene.sys.settings?.active ||
      scene.sys.isActive?.() ||
      scene.sys.isPaused?.() ||
      scene.sys.isSleeping?.(),
  );
}

function isSceneSource(source: Phaser.Game | Phaser.Scene): source is Phaser.Scene {
  // A Scene has sys; a SceneManager has getScene. The second check also keeps
  // small scene-like test doubles from being mistaken for a Game.
  return "sys" in source || !("getScene" in source.scene);
}

function startScene(scene: Phaser.Scene, targetSceneKey: string, data?: object): void {
  if (data === undefined) scene.scene.start(targetSceneKey);
  else scene.scene.start(targetSceneKey, data);
}

function announceTransition(game: Phaser.Game, targetSceneKey: string): void {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    !document.getElementById("app")
  ) {
    return;
  }
  window.dispatchEvent(
    new CustomEvent(SCENE_TRANSITION_EVENT, { detail: { game, sceneKey: targetSceneKey } }),
  );
}

/**
 * Queue a scene transition through Phaser's ScenePlugin lifecycle.
 *
 * SceneManager.start/stop called directly can run before queued additions and
 * can no-op while a scene is START/CREATING. ScenePlugin operations are queued
 * in order instead. Stop every other started scene first, then start (and thus
 * restart, if necessary) the target last. Dormant scenes are left alone so their
 * SHUTDOWN cleanup is not emitted before create().
 *
 * A Scene can be supplied as the source for scene-initiated transitions. A
 * Game can be supplied by the DOM shell. Returns false when the target is not
 * registered; scene callers then retain Phaser's normal missing-scene fallback.
 */
export function queueSceneTransition(
  source: Phaser.Game | Phaser.Scene,
  targetSceneKey: string,
  data?: object,
): boolean {
  const fromScene = isSceneSource(source);
  const game = fromScene ? source.sys?.game : source;
  if (!game?.scene || typeof game.scene.getScene !== "function") {
    if (fromScene) startScene(source, targetSceneKey, data);
    return false;
  }

  game.loop?.wake?.();
  const target = game.scene.getScene(targetSceneKey);

  if (!target) {
    if (fromScene) startScene(source, targetSceneKey, data);
    return false;
  }

  for (const candidate of game.scene.scenes) {
    if (candidate !== target && hasLifecycle(candidate)) {
      candidate.scene.stop();
    }
  }

  // ScenePlugin.start(key, data) queues stop(target) followed by start(target),
  // which is also the correct restart operation for an already-running target.
  startScene(target, targetSceneKey, data);
  announceTransition(game, targetSceneKey);
  return true;
}
