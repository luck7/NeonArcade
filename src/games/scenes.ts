/**
 * Lazy game-scene loading (DESIGN.md §8 分包): one dynamic `import()` per
 * game, so the bundler emits a separate chunk per game and the first screen
 * only ships the shell (Phaser + menu). BootScene awaits `loadGameScenes`
 * before handing over to the menu, so every registered game is guaranteed to
 * be addable when the player picks it.
 */
import type Phaser from "phaser";
import { GAME_ENTRIES } from "./entries";

/** sceneKey → dynamic import of its scene class (keys mirror GAME_ENTRIES). */
export const GAME_SCENE_LOADERS: Readonly<
  Record<string, () => Promise<Phaser.Types.Scenes.SceneType>>
> = {
  snake: async () => (await import("./snake/SnakeScene")).SnakeScene,
  brick: async () => (await import("./brick/BrickScene")).BrickScene,
  dodge: async () => (await import("./dodge/DodgeScene")).DodgeScene,
};

/**
 * Import every registered game's scene module and register it on the game
 * (dormant, `autoStart = false`). Individual failures are logged and skipped
 * — the rest of the arcade stays playable.
 */
export async function loadGameScenes(
  game: Phaser.Game,
  requiredSceneKey?: string,
): Promise<void> {
  // SceneManager may queue additions while a scene is being processed. Track
  // successful requests ourselves instead of treating a queued add as a failure.
  const loadedSceneKeys = new Set<string>();
  await Promise.all(
    GAME_ENTRIES.map(async (entry) => {
      const load = GAME_SCENE_LOADERS[entry.sceneKey];
      if (!load) {
        console.error(`[games] no scene loader for "${entry.sceneKey}"`);
        return;
      }
      try {
        const scene = await load();
        if (!game.scene.getScene(entry.sceneKey)) {
          game.scene.add(entry.sceneKey, scene, false);
        }
        loadedSceneKeys.add(entry.sceneKey);
      } catch (error) {
        console.error(`[games] failed to load scene "${entry.sceneKey}"`, error);
      }
    }),
  );

  // Other games may remain playable, but the requested game scene must have
  // been loaded or registered (including one queued by SceneManager).
  if (
    requiredSceneKey &&
    !loadedSceneKeys.has(requiredSceneKey) &&
    !game.scene.getScene(requiredSceneKey)
  ) {
    throw new Error(`Required scene "${requiredSceneKey}" could not be loaded`);
  }
}
