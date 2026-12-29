/**
 * Lazy game-scene loading (DESIGN.md §8 分包): one dynamic `import()` per
 * game, so the bundler emits a separate chunk per game and the home screen
 * does not need Phaser or any game scene. BootScene awaits `loadGameScenes`
 * before handing over to the menu, so every registered game is guaranteed to
 * be addable when the player picks it.
 */
import type Phaser from "phaser";
import { GAME_ENTRIES } from "./entries";
import { GAME_SCENE_LOADERS } from "./loaderManifest";

export { GAME_SCENE_LOADERS } from "./loaderManifest";

/**
 * Import and register game scene modules (dormant, `autoStart = false`).
 * By default all games are loaded for the legacy BootScene flow. The web
 * bootstrap passes `loadAll = false` so a play route loads only its own chunk
 * and system routes do not download game code at all. Individual failures are
 * logged and skipped — the rest of the arcade stays playable.
 */
export async function loadGameScenes(
  game: Phaser.Game,
  requiredSceneKey?: string,
  loadAll = requiredSceneKey === undefined,
): Promise<void> {
  // SceneManager may queue additions while a scene is being processed. Track
  // successful requests ourselves instead of treating a queued add as a failure.
  const loadedSceneKeys = new Set<string>();
  const entries = loadAll
    ? GAME_ENTRIES
    : requiredSceneKey
      ? GAME_ENTRIES.filter((entry) => entry.sceneKey === requiredSceneKey)
      : [];
  await Promise.all(
    entries.map(async (entry) => {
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
