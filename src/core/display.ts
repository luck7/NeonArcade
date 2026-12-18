/**
 * Design-time base resolution and integer scaling math (DESIGN.md §7).
 * Pure TypeScript: no Phaser / DOM imports allowed (enforced by ESLint).
 */

/** Native game resolution — every scene authors against this size. */
export const BASE_WIDTH = 320;
export const BASE_HEIGHT = 180;

/**
 * Largest integer zoom factor that fits the game into the viewport.
 * Guarantees uniform, crisp pixels (no fractional scaling artefacts).
 * Never smaller than 1 — very small viewports letterbox instead of shrinking.
 */
export function computeIntegerScale(
  viewportWidth: number,
  viewportHeight: number,
  baseWidth: number = BASE_WIDTH,
  baseHeight: number = BASE_HEIGHT,
): number {
  if (
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    viewportWidth <= 0 ||
    viewportHeight <= 0 ||
    baseWidth <= 0 ||
    baseHeight <= 0
  ) {
    return 1;
  }
  const raw = Math.min(viewportWidth / baseWidth, viewportHeight / baseHeight);
  return Math.max(1, Math.floor(raw));
}
