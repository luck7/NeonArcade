import type Phaser from "phaser";
import { BASE_HEIGHT, BASE_WIDTH } from "./core/display";

/**
 * Build the Phaser config only after Phaser has been lazy-loaded.
 *
 * Scene classes deliberately do not appear in this module: the web bootstrap
 * registers its shared scenes after `import("phaser")`, and game scenes are
 * loaded independently by src/games/scenes.ts.
 */
export function createGameConfig(
  phaser: typeof Phaser,
): Phaser.Types.Core.GameConfig {
  return {
    type: phaser.AUTO,
    parent: "game-container",
    backgroundColor: "#101018",
    pixelArt: true,
    scale: {
      // NONE: the canvas backing store stays at the native base resolution;
      // services/display.ts sizes its CSS box uniformly.
      mode: phaser.Scale.NONE,
      width: BASE_WIDTH,
      height: BASE_HEIGHT,
    },
    input: {
      // Touch D-pad needs two pointers for diagonals (two thumbs) plus a
      // spare — Phaser's default of 1 silently drops the second touch.
      activePointers: 3,
    },
    // The DOM bootstrap adds shared scenes and loadGameScenes adds games.
    scene: [],
  };
}
