/**
 * 8×8 pixel-art icons for menu items — pure data (no Phaser).
 * Characters: "." transparent, "#" primary colour, "+" secondary colour.
 * Rendered into textures by ui/pixelIcon.ts.
 */

export type PixelPattern = readonly string[]; // 8 rows × 8 chars

export const ICON_SIZE = 8;

export const ICONS = {
  snake: [
    "..####..",
    ".##..##.",
    ".##.....",
    ".##.....",
    ".######.",
    ".....##.",
    ".##..##.",
    "..####..",
  ],
  brick: [
    "########",
    "#.#.#.#.",
    "########",
    ".#.#.#.#",
    "########",
    "#.#.#.#.",
    "########",
    "........",
  ],
  dodge: [
    "+......+",
    ".+....+.",
    "..####..",
    "...##...",
    "..####..",
    ".######.",
    ".##..##.",
    "........",
  ],
  trophy: [
    ".######.",
    "##....##",
    "##....##",
    ".######.",
    "..####..",
    "...##...",
    "..####..",
    ".######.",
  ],
  gear: [
    "..#..#..",
    "########",
    ".#.##.#.",
    "#.####.#",
    "#.####.#",
    ".#.##.#.",
    "########",
    "..#..#..",
  ],
} as const satisfies Record<string, PixelPattern>;

export type IconName = keyof typeof ICONS;

/** Resolve untrusted/legacy registry values without breaking menu creation. */
export function resolveIcon(name: string | undefined): IconName {
  return name && Object.hasOwn(ICONS, name) ? (name as IconName) : "trophy";
}
