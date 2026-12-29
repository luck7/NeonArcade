import type Phaser from "phaser";

/** sceneKey → dynamic import of its scene class (keys mirror GAME_ENTRIES). */
export const GAME_SCENE_LOADERS: Readonly<
  Record<string, () => Promise<Phaser.Types.Scenes.SceneType>>
> = {
  snake: async () => (await import("./snake/SnakeScene")).SnakeScene,
  brick: async () => (await import("./brick/BrickScene")).BrickScene,
  dodge: async () => (await import("./dodge/DodgeScene")).DodgeScene,
};
