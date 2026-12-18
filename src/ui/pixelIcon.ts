/**
 * Renders 8×8 pixel patterns (games/icons.ts) into cached textures.
 * One texture per icon name, shared across scene restarts.
 */
import Phaser from "phaser";
import type { PixelPattern } from "../games/icons";

export interface IconColors {
  primary: number;
  secondary: number;
}

/** Create (or reuse) a scaled pixel-icon image positioned at (x, y). */
export function createPixelIcon(
  scene: Phaser.Scene,
  name: string,
  pattern: PixelPattern,
  colors: IconColors,
  scale = 2,
): Phaser.GameObjects.Image {
  const key = `pixel-icon-${name}`;
  if (!scene.textures.exists(key)) {
    const width = pattern[0].length * scale;
    const height = pattern.length * scale;
    const graphics = scene.make.graphics();
    for (let y = 0; y < pattern.length; y++) {
      for (let x = 0; x < pattern[y].length; x++) {
        const ch = pattern[y][x];
        if (ch === "#") graphics.fillStyle(colors.primary);
        else if (ch === "+") graphics.fillStyle(colors.secondary);
        else continue;
        graphics.fillRect(x * scale, y * scale, scale, scale);
      }
    }
    graphics.generateTexture(key, width, height);
    graphics.destroy();
  }
  return scene.add.image(0, 0, key).setOrigin(0);
}
